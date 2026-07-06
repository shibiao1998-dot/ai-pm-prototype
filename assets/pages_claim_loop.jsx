/* ============================================================
   接单闭环（pages_claim_loop.jsx）
   ------------------------------------------------------------
   定位：执行事务池「我接单」后的接单闭环抽屉（TpHumanLoopDrawer），
     三段（按 status 切换，无阶段 Tab——状态机不上 UI，抽屉头部只挂状态徽章）：
       · open     接单单据：完整事务说明书（13 字段）+ 分工说明 + 接单前协商（可 argue 改单）
       · doing    执行：AI 底稿 + 人工待办 checklist + 向 AI 提问逐轮留痕 + 完成情况反馈
                  （三模式：回传产出 / 申请延期 / 无法继续，自然语言 + 附件链接 → AI 结构化预览 → 提交）
       · checking/done/failed  验收与收口：按验收标准逐条核验 → 通过即收口；failed = 失败收口
   流程口径（#419 评审修正）：
     · 单据优先：接单人先看到「这件事是什么」（说明书），AI 预处理信息降级为分工说明；
     · 协商前置：对拆解 / 工作量 / 截止 / 验收口径有异议，在【确认接单之前】与 AI 商定，
       采纳的变更就地改单（aiNegotiateSlip，公司口径校正），协商全文随接单写入留痕；
     · 验收不是独立大阶段：提交产出后事务仍属「进行中」（状态徽章 = 进行中 · 验收），
       核验通过才收口（done）；
     · 完成情况反馈三模式（#413 回填逻辑的优化版，内嵌接单闭环）：回传产出 / 申请延期 /
       无法继续均在同一处发起；写一段自然语言 + 附件/链接（AI 逐个解析出证据摘要）→
       AI 整理为结构化报告（只分句归档不改写，完成率由 AI 评估不由人填）→ 预览确认提交；
       延期不改变进行中状态（ext 记录新截止+理由，卡面挂延期标签）；无法继续 = 失败收口。
   上游：ClaimDeskInner（pages_claim.jsx）持有 taskPatch 状态并传入 onPatch；
   数据：task.six（事务说明书，TP_BRIEF_GROUPS 分组渲染）；task.claimPlan（AI 预处理分工，
        无则由 tpBuildClaimPlan 从 six 兜底生成）；aiNegotiateSlip / aiStructureCompletion /
        CLAIM_ATT_PRESETS / ClaimReportView（pages_claim_data.jsx · pages_claim_flow.jsx）。
   ⚠后端契约：
     · 接单前协商 POST /api/exec-tasks/{id}/negotiate { text, draft } → 变更预览（同 claim-tasks 通道）
     · 确认接单  POST /api/exec-tasks/{id}/claim → { assignee, todos, negoTranscript }
     · 协作提问  POST /api/exec-tasks/{id}/interactions（逐轮留痕，与 R2 同通道）
     · 产出回传  POST /api/exec-tasks/{id}/report { mode:'done', raw, atts } → 结构化报告，提交即 status=checking
     · 申请延期  POST /api/exec-tasks/{id}/report { mode:'delay', raw, to } → ext 记录，状态仍 doing；延期写入风险监控
     · 无法继续  POST /api/exec-tasks/{id}/report { mode:'fail', raw } → status=failed 失败收口，上报项目负责人
     · 验收核验  服务端异步按 accept 逐条核验，SSE 回推 verdict{ pass, grade, checks[] }
   ============================================================ */

/* 无 claimPlan 的事务：从事务说明书（six）兜底生成协作计划（保证任何 open 事务点接单都有内容） */
function tpBuildClaimPlan(task) {
  const six = task.six || {};
  return {
    aiDone: [
    '已解析事务说明书，生成执行要点与底稿骨架',
    six.resources ? `已就绪可用资源：${six.resources}` : '已核对前置输入均就绪'],

    aiWill: ['人工部分完成后自动整理格式并做事实核对', '提交验收并按完成定义通知下游'],
    humanTodo: [
    { id: 'h1', t: `完成核心交付：${six.deliver || task.title}`, why: '该部分需人工判断，AI 不自动定稿' },
    { id: 'h2', t: '对照硬性约束自查一遍', why: six.constraints || '规范与口径需人工把关' }],

    draft: null
  };
}

/* ---------- 事务说明书（单据主体） ----------
   与事务详情抽屉（TpTaskDrawer）同一渲染口径：TP_BRIEF_GROUPS 四组 13 字段，
   缺失字段跳过；验收标准按「；」拆成可逐条核验清单。接单人凭这份单据判断接不接。 */
function TpLoopBrief({ six }) {
  return (
    <div className="cls-six">
      {(window.TP_BRIEF_GROUPS || []).map((g) => {
        const rows = g.rows.filter((r) => six[r[0]]);
        if (!rows.length) return null;
        return (
          <React.Fragment key={g.id}>
            <div className="cls-six-sub">{g.label}</div>
            {rows.map(([key, label, icon]) =>
            <div className="cls-six-row" key={key}>
                <span className="cls-six-k"><Icon name={icon} size={13} color="var(--text-400)" />{label}</span>
                {key === 'accept' ?
              <span className="cls-six-v">
                    {String(six.accept).split(/；|;/).filter(Boolean).map((item, i) =>
                <span className="cls-six-check" key={i}><Icon name="check" size={12} color="var(--success)" />{item.trim()}</span>
                )}
                  </span> :

              <span className="cls-six-v">{six[key]}</span>
              }
              </div>
            )}
          </React.Fragment>);

      })}
    </div>);

}

/* ---------- 接单前协商（共创商定，前置于确认接单） ----------
   接单人对工作量 / 截止 / 验收口径 / 交付物有异议（或掌握 AI 不知道的前置信息）时，
   在确认接单【之前】用自然语言提出 → aiNegotiateSlip 按公司口径评估（超基准会校正）
   → 给出「要素变更预览」→ 人只能采纳 / 不采纳 / 继续商量（不支持手工改单，产品约束）。
   采纳即通过 onPatch 就地改单（six / dl / est），协商记录挂 task._nego，随接单写入留痕。 */
function TpLoopNego({ task, onPatch }) {
  const six = task.six || {};
  const nego = task._nego || { log: [], prop: null };
  const [open, setOpen] = React.useState(nego.log.length > 0); // 已有协商记录则默认展开
  const [text, setText] = React.useState('');
  // 当前要素草稿（含已采纳历轮变更）：goal 沿用说明书「目标」字段
  const draft = { goal: six.what || task.title, deliver: six.deliver, accept: six.accept, est: six.est || task.est || '', dl: six.dl || task.dl };

  // 发起一轮协商：AI 评估 → 评注 + 变更预览（仅保留最新一轮预览待处置）。
  // ⚠截止口径：事务池任务的截止是阶段窗口口径（本事务当前 dl），不是逐环审核页的周收口常量（NEGO_WEEK_END）；
  //   故对 aiNegotiateSlip 的 dl 分支做后处理：上限 = 本事务当前截止（协商不能后延，更晚走延期流程），
  //   采纳后保持完整年月日时刻格式。⚠后端契约：服务端协商接口需以任务级截止为校正上限。
  const send = () => {
    const t = text.trim();
    if (!t) return;
    const r = window.aiNegotiateSlip ? aiNegotiateSlip(t, draft) : { fields: [], note: '协商服务未就绪。' };
    let fields = r.fields,note = r.note;
    const mDate = t.match(/(\d{1,2})\s*[月\-\/]\s*(\d{1,2})/);
    const curFull = String(draft.dl || ''); // 当前截止完整串（含时刻）
    const curMd = (curFull.match(/\d{4}-(\d{2}-\d{2})/) || [])[1] || ''; // 当前截止 MM-DD
    if (mDate && curMd) {
      const md = `${String(mDate[1]).padStart(2, '0')}-${String(mDate[2]).padStart(2, '0')}`;
      fields = fields.filter((f) => f.key !== 'dl'); // 丢弃周收口口径的 dl 校正，按本事务口径重算
      if (md > curMd) {
        note = `截止不能在接单协商中后延：你提出 2026-${md}，晚于本事务截止 ${curFull}，维持原截止；确需更晚，请接单后走延期流程。${fields.length ? '其余变更见预览。' : ''}`;
      } else if (md !== curMd) {
        fields = [...fields, { key: 'dl', label: '截止', from: curFull, to: `2026-${md} 18:00`, why: '在本事务截止之内，按你确认的交付节奏更新', adj: false }];
      }
    }
    onPatch({ _nego: { log: [...nego.log, { from: 'human', who: '我', text: t }, { from: 'ai', who: '项目负责人 AI', text: note }], prop: fields.length ? fields : null } });
    setText('');
  };
  // 采纳变更：按字段就地改单（说明书字段进 six；截止 / 预估同步到任务级展示字段）
  const adopt = () => {
    const patch = { six: { ...six } };
    (nego.prop || []).forEach((f) => {
      if (f.key === 'est') {
        // 预估工作量属于说明书字段（six.est，说明书与 meta 均从此读）；按 1 人日 = 8 工时换算保持口径一致
        const n = parseFloat(f.to);
        patch.six.est = isNaN(n) ? f.to : `${n} 人日 · ${Math.round(n * 8 * 10) / 10} 工时`;
      } else
      if (f.key === 'dl') {patch.six.dl = f.to;patch.dl = f.to;} else
      if (f.key === 'goal') patch.six.what = f.to;else
      patch.six[f.key] = f.to;
    });
    onPatch({ ...patch, _nego: { log: [...nego.log, { from: 'ai', who: '系统', text: `变更已采纳并改单：${nego.prop.map((f) => f.label).join('、')}。以本次商定为准。` }], prop: null } });
  };
  // 不采纳：保留记录，单据不动
  const dismiss = () => onPatch({ _nego: { log: [...nego.log, { from: 'ai', who: '系统', text: '本轮变更未采纳，单据维持原样；可继续补充理由再商。' }], prop: null } });

  if (!open) {
    // 收起态：醒目的协商入口卡片（图标 + 标题 + 说明 + 明确按钮），整卡可点
    return (
      <div className="tlp-nego-cta" onClick={() => setOpen(true)} role="button">
        <span className="tlp-nego-cta-ico"><Icon name="messages-square" size={16} color="var(--blue-primary)" /></span>
        <span className="tlp-nego-cta-txt">
          <b>对这单有异议？先协商，再决定接不接</b>
          <span>拆解、预估工作量、截止、验收口径都可以谈；商定结果直接改单并留痕</span>
        </span>
        <Button variant="secondary" size="sm" icon="messages-square">发起协商</Button>
      </div>);

  }
  return (
    <div className="tlp-nego">
      <div className="tlp-nego-head"><Icon name="messages-square" size={13} color="var(--blue-primary)" />接单前协商 · 商定结果直接改单</div>
      {nego.log.length > 0 &&
      <div className="tlp-log">
          {nego.log.map((e, i) =>
        <div className="tlp-log-row" data-from={e.from} key={i}>
              <span className="tlp-log-ava" data-from={e.from}><Icon name={e.from === 'human' ? 'user-round' : 'bot'} size={11} color="#fff" /></span>
              <span className="tlp-log-text"><b>{e.who}</b>{e.text}</span>
            </div>
        )}
        </div>
      }
      {/* 要素变更预览：采纳 / 不采纳（不支持手工改单）；adj = 超公司口径被校正 */}
      {nego.prop &&
      <div className="tlp-nego-prop">
          {nego.prop.map((f) =>
        <div className="tlp-nego-field" key={f.key}>
              <span className="k">{f.label}</span>
              {f.from && <span className="from">{f.from}</span>}
              <span className="to">{f.to}</span>
              {f.adj && <span className="tlp-nego-adj"><Icon name="shield-check" size={10} color="var(--warning)" />已按公司口径校正</span>}
              <span className="why">{f.why}</span>
            </div>
        )}
          <div className="tlp-nego-acts">
            <Button variant="primary" size="sm" icon="check" onClick={adopt}>采纳 · 改单</Button>
            <Button variant="secondary" size="sm" onClick={dismiss}>不采纳</Button>
          </div>
        </div>
      }
      <div className="tlp-ask">
        <input className="tlp-ask-input" value={text} placeholder="例：这项实际要 2 人日，且退货口径上周已变更…" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} />
        <Button variant="secondary" size="sm" icon="send" onClick={send}>发送</Button>
      </div>
    </div>);

}

/* ---------- ① 接单单据视图（open） ----------
   信息优先级：事务说明书（这件事是什么）→ 分工说明（接了之后谁干什么）→ 协商 → 接 / 不接。 */
function TpLoopConfirm({ task, plan, onConfirm, onClose, onPatch }) {
  const six = task.six || {};
  return (
    <>
      {/* 单据主体：完整事务说明书 */}
      <div className="cls-group-label">事务说明书<HelpTip text="这张单据的全部信息：为什么做、做什么、怎么做、怎么算完成。接不接单、怎么干，都以它为准。" /></div>
      <TpLoopBrief six={six} />

      {/* 分工说明（次要信息）：接单后你要做什么、AI 承担什么 */}
      <div className="cls-group-label">接单后的分工<HelpTip text="接单后 AI 自动干它承担的部分；列在这里的人工部分才需要你动手，接单后会变成待办清单。" /></div>
      <div className="tlp-list is-human">
        {plan.humanTodo.map((h) =>
        <div className="tlp-li" key={h.id}>
            <Icon name="user-round" size={13} color="var(--blue-primary)" />
            <span><b>{h.t}</b><span className="tlp-li-why">为什么需要人：{h.why}</span></span>
          </div>
        )}
      </div>
      <div className="tlp-list tlp-list-muted">
        {plan.aiWill.map((x, i) => <div className="tlp-li" key={`w${i}`}><Icon name="bot" size={13} color="var(--ai)" />AI 承担：{x}</div>)}
        {plan.aiDone.map((x, i) => <div className="tlp-li" key={`d${i}`}><Icon name="check-circle-2" size={13} color="var(--success)" />已备好：{x}</div>)}
      </div>

      {/* 协商前置：确认接单之前 argue，商定结果就地改单 */}
      <TpLoopNego task={task} onPatch={onPatch} />

      <div className="tlp-acts">
        <Button variant="primary" icon="hand" onClick={onConfirm}>确认接单</Button>
        <Button variant="secondary" onClick={onClose}>暂不接单</Button>
      </div>
    </>);

}

/* ---------- ② 执行视图（doing） ----------
   AI 底稿可查看；人工待办逐项勾选（进度随勾选推进）；可向 AI 提问（逐轮留痕）。
   全部勾完 → 出现「产出回传」表单；提交后进入验收核验（仍属进行中），通过即收口。 */
function TpLoopCollab({ task, onPatch }) {
  // 兜底：种子数据里的存量进行中事务没有 _loop（非本会话接单），首次打开时用协作计划初始化待办；
  // 首次交互（勾待办 / 提问 / 反馈）时随 onPatch 写回 task._loop 持久化
  const plan = task.claimPlan || tpBuildClaimPlan(task);
  const loop = task._loop || { todos: plan.humanTodo.map((h) => ({ ...h, done: false })), log: [] };
  const [q, setQ] = React.useState('');
  const allDone = loop.todos.every((t) => t.done);

  const toggle = (id) => {
    const todos = loop.todos.map((t) => t.id === id ? { ...t, done: !t.done } : t);
    const doneN = todos.filter((t) => t.done).length;
    onPatch({ progress: 10 + Math.round(80 * doneN / todos.length), _loop: { ...loop, todos } });
  };
  // 向 AI 提问：写入逐轮留痕（R2 同通道），AI 即时应答（mock：按事务说明书生成回复）
  const ask = () => {
    if (!q.trim()) return;
    const log = [...(loop.log || []),
    { at: '刚刚', from: 'human', who: '我', text: q.trim() },
    { at: '刚刚', from: 'ai', who: '执行协作 AI', text: `已按事务说明书核对：${task.six && task.six.constraints || '相关约束'}。底稿对应位置已更新，你可以直接在此基础上定稿。` }];
    onPatch({ _loop: { ...loop, log } });
    setQ('');
  };

  return (
    <>
      {plan_draft(task)}
      <div className="cls-group-label">你的待办<HelpTip text="AI 承担不了的部分列成了待办清单：做完一项点一项打勾，进度随之推进；全部勾完后即可在下方回传产出。" /></div>
      <div className="tlp-list is-human">
        {loop.todos.map((t) =>
        <button className={`tlp-todo${t.done ? ' done' : ''}`} key={t.id} onClick={() => toggle(t.id)}>
            <span className="tlp-todo-box">{t.done && <Icon name="check" size={11} color="#fff" />}</span>
            <span>{t.t}</span>
          </button>
        )}
      </div>

      {/* 向 AI 提问（逐轮留痕，解释收进 HelpTip） */}
      <div className="cls-group-label">与 AI 协作<HelpTip text="在这里向 AI 提问、要材料，或让它调整底稿；你只管提问，每轮问答会自动记录在案，验收与复盘时可回查，无需额外做记录。" /></div>
      {(loop.log || []).length > 0 &&
      <div className="tlp-log">
          {loop.log.map((e, i) =>
        <div className="tlp-log-row" data-from={e.from} key={i}>
              <span className="tlp-log-ava" data-from={e.from}><Icon name={e.from === 'human' ? 'user-round' : 'bot'} size={11} color="#fff" /></span>
              <span className="tlp-log-text"><b>{e.who}</b>{e.text}</span>
            </div>
        )}
        </div>
      }
      <div className="tlp-ask">
        <input className="tlp-ask-input" value={q} placeholder="向 AI 提问 / 让 AI 调整底稿…" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask()} />
        <Button variant="secondary" size="sm" icon="send" onClick={ask}>发送</Button>
      </div>

      {/* 完成情况反馈（三模式）：回传产出 / 申请延期 / 无法继续 */}
      <div className="cls-group-label">完成情况反馈<HelpTip text="三选一：做完了选「回传产出」交验收；来不及选「申请延期」；客观做不下去选「无法继续」。都是写一段话 + 附材料，AI 负责整理成报告。" /></div>
      <TpLoopReport task={task} loop={loop} allDone={allDone} onPatch={onPatch} />
    </>);

}

/* ---------- 完成情况反馈（三模式，#413 回填逻辑的内嵌优化版） ----------
   接单人在同一处处理三种结局，不用离开事务单据：
     · done  回传产出（主路径，待办全勾后解锁）→ 提交即转验收核验（仍属进行中）
     · delay 申请延期（随时可用）→ ext 记录新截止+理由，事务仍进行中，卡面挂延期标签
     · fail  无法继续（随时可用）→ 失败收口，上报项目负责人
   交互链路（三模式同构）：写一段自然语言 + 附件/链接（AI 逐个解析出证据摘要）→
   AI 整理为结构化报告（aiStructureCompletion：只分句归档不改写；完成率由 AI 评估，
   不由人填）→ 预览核对 → 提交。原话存 report.raw 可回查。 */
const TLP_REPORT_META = {
  done:  { label: '回传产出', icon: 'upload', hint: '用一段话说清楚：做了什么、产出是什么、关键数据有哪些；产出文件和链接直接附上，AI 会逐个解析并入报告。提交后按验收标准逐条核验，通过即收口。', btn: '提交产出 · 交验收' },
  delay: { label: '申请延期', icon: 'alarm-clock', hint: '说清楚：已完成了什么、为什么需要延期、延期后怎么安排。完成率由 AI 根据叙述评估；延期后事务仍在进行中，延期记录同步项目风险监控。', btn: '提交延期申请' },
  fail:  { label: '无法继续', icon: 'x-circle', hint: '说清楚：因什么客观原因无法继续、尝试过哪些方案、已完成到什么程度。提交后事务失败收口并上报项目负责人，已完成部分会存档复用。', btn: '确认失败收口' }
};
function TpLoopReport({ task, loop, allDone, onPatch }) {
  const six = task.six || {};
  const [mode, setMode] = React.useState(null);          // null = 未选模式（只显三入口）
  const [text, setText] = React.useState('');
  const [to, setTo] = React.useState('');                // delay：新截止
  const [atts, setAtts] = React.useState([]);            // 附件/链接（AI 解析态）
  const [link, setLink] = React.useState('');
  const [report, setReport] = React.useState(null);      // AI 结构化预览
  const [busy, setBusy] = React.useState(false);
  const presetIdx = React.useRef(0);
  const timers = React.useRef([]);
  React.useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const meta = mode ? TLP_REPORT_META[mode] : null;
  const parsing = atts.some((a) => a.state === 'parsing');
  const canAi = text.trim().length >= 10 && (mode !== 'delay' || to) && !parsing;
  // 下一步引导：「AI 整理」按钮不可点时，明确告诉用户还缺什么（不让人对着灰按钮猜）
  const aiNeed = text.trim().length < 10 ? '先在上方写几句情况说明（至少 10 个字）' :
  mode === 'delay' && !to ? '先选择延期到哪天' :
  parsing ? '等附件解析完成' : null;
  const pick = (m) => { setMode(m); setReport(null); };
  // 附件（mock 轮询预置文件）/ 链接：入列即「解析中」，解析完回写证据摘要（真实实现 = 在线插件）
  const addFile = () => {
    const p = CLAIM_ATT_PRESETS[presetIdx.current % CLAIM_ATT_PRESETS.length]; presetIdx.current++;
    const att = { ...p, state: 'parsing' };
    setAtts((a) => [...a, att]); setReport(null);
    timers.current.push(setTimeout(() => setAtts((a) => a.map((x) => x === att ? { ...x, state: 'ok' } : x)), 1200));
  };
  const addLink = () => {
    const url = link.trim(); if (!url) return;
    const att = { kind: 'link', name: url.replace(/^https?:\/\//, ''), meta: '外部链接', ai: '', state: 'parsing' };
    setAtts((a) => [...a, att]); setLink(''); setReport(null);
    timers.current.push(setTimeout(() => setAtts((a) => a.map((x) => x === att ? { ...x, state: 'ok', ai: '已抓取页面内容并提炼为完成证据，关键结论与叙述一致' } : x)), 1200));
  };
  const rmAtt = (i) => { setAtts((a) => a.filter((_, j) => j !== i)); setReport(null); };
  // AI 整理：纯函数 mock（真实实现为服务端 LLM）；预览后才能提交
  const runAi = () => {
    setBusy(true);
    timers.current.push(setTimeout(() => { setReport(aiStructureCompletion(text.trim(), mode, { to, atts })); setBusy(false); }, 700));
  };
  // 提交：按模式分流——done 转验收核验；delay 仍进行中 + ext 记录；fail 失败收口
  const submit = () => {
    if (!report) return;
    const base = { report, _loop: { ...loop, fill: report.raw, submittedAt: '刚刚' } };
    if (mode === 'done') {
      onPatch({ ...base, status: 'checking', progress: 100,
        trace: [...(task.trace || []), { kind: 'record', at: '刚刚', who: '我', text: '产出已提交，进入验收核验（进行中的最后一环），通过即收口。' }] });
    } else if (mode === 'delay') {
      const reason = (report.sections.find((s) => s.t === '延期原因') || { items: [] }).items.join('；') || report.raw;
      onPatch({ ...base, progress: report.progress, ext: { to, reason },
        trace: [...(task.trace || []), { kind: 'record', at: '刚刚', who: '我', text: `已申请延期至 ${to}，AI 评估当前完成 ${report.progress}%；延期记录已同步风险监控。` }] });
      setMode(null); setText(''); setTo(''); setAtts([]); setReport(null);   // 延期后留在执行视图，清空表单
    } else {
      onPatch({ ...base, status: 'failed', progress: report.progress,
        trace: [...(task.trace || []), { kind: 'record', at: '刚刚', who: '我', text: '无法继续，失败收口；已完成部分存档，已上报项目负责人。' }] });
    }
  };

  return (
    <div className="tlp-report">
      {/* 截止上下文：依据它判断走哪条路；已延期则显示最新截止 */}
      <div className="tlp-ddl mono">
        <Icon name="flag" size={11} color="var(--text-400)" />截止 {task.ext ? <b>已延期至 {task.ext.to}</b> : (six.dl || task.dl || '—')}
        {six.est && <span className="tlp-ddl-est"><Icon name="timer" size={11} color="var(--text-400)" />预估 {six.est}</span>}
      </div>
      {/* 三模式入口：回传产出需待办全勾；延期 / 无法继续随时可用（卡住了不应被锁死） */}
      <div className="tlp-modes">
        <button className={`tlp-mode${mode === 'done' ? ' on' : ''}`} disabled={!allDone} title={allDone ? '' : '完成上方全部待办后可回传'} onClick={() => pick('done')}>
          <Icon name="upload" size={13} color="currentColor" />回传产出{!allDone && <Icon name="lock" size={11} color="currentColor" />}
        </button>
        <button className={`tlp-mode${mode === 'delay' ? ' on' : ''}`} onClick={() => pick('delay')}>
          <Icon name="alarm-clock" size={13} color="currentColor" />申请延期
        </button>
        <button className={`tlp-mode is-danger${mode === 'fail' ? ' on' : ''}`} onClick={() => pick('fail')}>
          <Icon name="x-circle" size={13} color="currentColor" />无法继续
        </button>
      </div>

      {mode && <>
        <div className="clf-hint"><Icon name="info" size={13} color="var(--text-400)" />{meta.hint}</div>
        {mode === 'delay' &&
        <div className="clf-row2">
            <label className="clf-field">
              <span className="clf-field-l">延期到</span>
              <input type="date" className="clf-date" value={to} onChange={(e) => setTo(e.target.value)} min="2026-07-04" />
            </label>
            <span className="clf-ai-prog"><Icon name="sparkles" size={13} color="var(--ai)" />完成率由 AI 根据你的叙述自动评估</span>
          </div>
        }
        <textarea className="clf-text" value={text} onChange={(e) => { setText(e.target.value); setReport(null); }}
        placeholder={mode === 'done' ? `用自然语言描述你完成的内容（交付物：${six.deliver || '见说明书'}），无需排版——AI 负责结构化。` : '用自然语言写一段即可，无需排版——AI 负责结构化。'} />
        {/* 附件/链接：AI 逐个解析出证据摘要，验收 AI 据此核验 */}
        <div className="clfa">
          <div className="clfa-head"><Icon name="paperclip" size={13} color="var(--text-500)" />附件与链接（选填）<span className="clfa-head-s">AI 会读取解析，结果并入报告</span></div>
          {atts.length > 0 &&
          <div className="clfa-list">
              {atts.map((a, i) =>
            <div className="clfa-item" key={i}>
                  <Icon name={a.kind === 'link' ? 'link-2' : 'paperclip'} size={13} color="var(--text-500)" />
                  <span className="clfa-name">{a.name}</span>
                  <span className="clfa-meta mono">{a.meta}</span>
                  {a.state === 'parsing' ?
              <span className="clfa-ai parsing"><Icon name="loader-2" size={11} color="var(--ai)" className="spin" />AI 解析中…</span> :
              <span className="clfa-ai"><Icon name="sparkles" size={11} color="var(--ai)" />{a.ai}</span>}
                  <button className="clfa-rm" title="移除" onClick={() => rmAtt(i)}><Icon name="x" size={12} color="var(--text-400)" /></button>
                </div>
            )}
            </div>
          }
          <div className="clfa-add">
            <Button variant="secondary" size="sm" icon="file-up" onClick={addFile}>上传附件</Button>
            <input className="clfa-link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="粘贴外部链接（文档 / 看板 / 原型…）"
            onKeyDown={(e) => { if (e.key === 'Enter') addLink(); }} />
            <Button variant="secondary" size="sm" icon="link-2" disabled={!link.trim()} onClick={addLink}>添加链接</Button>
          </div>
        </div>
        <div className="clf-ai-act">
          <Button variant="secondary" size="sm" icon={busy ? 'loader-2' : 'sparkles'} disabled={!canAi || busy} onClick={runAi}>
            {busy ? 'AI 整理中…' : report ? '重新整理' : 'AI 整理为结构化报告'}
          </Button>
          {aiNeed ?
          <span className="clf-ai-note is-need"><Icon name="corner-left-up" size={11} color="var(--warning)" />下一步：{aiNeed}</span> :
          <span className="clf-ai-note">AI 只做结构化整理与附件解析 · 不改变你写的事实</span>}
        </div>
        {report && <>
          <div className="cls-group-label">整理结果预览<HelpTip text="AI 按原话分句归档，不改写事实；提交前请核对与实际情况一致，不对就改叙述后点重新整理。" /></div>
          <ClaimReportView report={report} />
        </>}
        {/* 提交按钮常驻：未生成报告前置灰并提示下一步，避免「没有下一步可点」的断路感 */}
        <div className="tlp-acts">
          <Button variant="primary" icon={meta.icon} disabled={!report} onClick={submit}>{meta.btn}</Button>
          {!report && <span className="tlp-next-note">生成并核对上方结构化报告后提交</span>}
        </div>
      </>}
    </div>);

}

/* AI 底稿产出物（协作期可查看，人在其上定稿）；无底稿则不渲染 */
function plan_draft(task) {
  const d = task.claimPlan && task.claimPlan.draft;
  if (!d) return null;
  return (
    <>
      <div className="cls-group-label">AI 底稿（在此基础上定稿）</div>
      <details className="tlp-draft">
        <summary><Icon name="file-text" size={13} color="var(--blue-primary)" />{d.name}<span className="mono">{d.format}</span></summary>
        <pre className="tlp-draft-body">{d.body}</pre>
      </details>
    </>);

}

/* ---------- ③ 验收与收口视图（checking / done / failed） ----------
   验收 = 进行中的最后一环（不是独立大阶段）：checking 按验收标准逐条核验（进行中）；
   done = 核验通过、事务收口；failed = 无法继续的失败收口（已完成部分存档）。 */
function TpLoopVerify({ task }) {
  const checks = String(task.six && task.six.accept || '').split(/；|;/).filter(Boolean);
  const isDone = task.status === 'done';
  const isFail = task.status === 'failed';
  return (
    <>
      <div className="tlp-hint" data-tone={isDone ? 'ok' : isFail ? 'warn' : 'ai'}>
        {isDone ?
        <><Icon name="badge-check" size={13} color="var(--success)" /><span><b>验收通过 · 事务收口。</b>产出已按完成定义归档，下游事务已解锁。</span></> :
        isFail ?
        <><Icon name="x-circle" size={13} color="var(--danger)" /><span><b>无法继续 · 失败收口。</b>已完成部分存档可复用，已上报项目负责人重新规划。</span></> :
        <><Icon name="loader-2" size={13} color="var(--ai)" className="spin" /><span>产出已提交，正按验收标准逐条核验——<b>事务仍在进行中</b>，核验通过即收口，无需人工确认。</span></>}
      </div>
      {!isFail && <>
        <div className="cls-group-label">验收标准逐条核验</div>
        <div className="tlp-list">
          {checks.map((c, i) =>
          <div className="tlp-li" key={i}>
              {isDone ?
            <Icon name="check-circle-2" size={13} color="var(--success)" /> :
            <Icon name="loader-2" size={13} color="var(--ai)" className="spin" />}
              {c.trim()}
            </div>
          )}
        </div>
      </>}
      {task.report ?
      <>
          <div className="cls-group-label">结构化完成报告（存档）</div>
          <ClaimReportView report={task.report} />
        </> :
      task._loop && task._loop.fill &&
      <>
          <div className="cls-group-label">你的回传内容（存档）</div>
          <div className="tlp-fill-view">{task._loop.fill}</div>
        </>
      }
      {isDone &&
      <div className="tlp-verdict">
          <span className="tlp-grade mono">A</span>
          <span>验收评级已写入阶段汇聚；完成定义已执行：{task.six && task.six.doneDef || '产出归档并通知下游'}。</span>
        </div>
      }
    </>);

}

/* ---------- 闭环抽屉外壳：按 status 切视图；头部挂状态徽章（无阶段 Tab） ---------- */
function TpHumanLoopDrawer({ task, onClose, onPatch }) {
  if (!task) return null;
  const plan = task.claimPlan || tpBuildClaimPlan(task);
  const stage = task.status === 'open' ? 'confirm' :
  task.status === 'doing' ? 'collab' : 'verify';   // checking / done / failed 均进验收与收口视图
  const st = (window.TP_STATUS_META || {})[task.status] || {};

  // 确认接单：open → doing（承接人 = 我），初始化 _loop（待办 + 协作留痕），协商记录一并写 trace
  const confirm = () => onPatch({
    status: 'doing', exec: 'human', byName: '我（苏婧）', bySub: '共创 · 主动接单', progress: 10,
    claimPlan: plan,
    _loop: { todos: plan.humanTodo.map((h) => ({ ...h, done: false })), log: [] },
    trace: [...(task.trace || []),
    ...(task._nego && task._nego.log.length ? [{ kind: 'record', at: '刚刚', who: '系统', text: '接单前协商记录已写入留痕，商定变更以改单后的说明书为准。' }] : []),
    { kind: 'record', at: '刚刚', who: '系统', text: '接单成立：AI 承担部分自动执行，人工待办清单已下发。' }]
  });

  return (
    <Drawer open={!!task} onClose={onClose} width={560}
    icon={{ name: 'hand' }} title={task.title} sub={`${task.id} · 事务单据`}
    headRight={st.label && <span className="tp-drw-status" style={{ color: st.c, background: st.bg }}>
        <Icon name={st.icon} size={12} color={st.c} className={st.spin ? 'spin' : ''} />{st.label}
      </span>}>
      {stage === 'confirm' && <TpLoopConfirm task={task} plan={plan} onConfirm={confirm} onClose={onClose} onPatch={onPatch} />}
      {stage === 'collab' && <TpLoopCollab task={task} onPatch={onPatch} />}
      {stage === 'verify' && <TpLoopVerify task={task} />}
    </Drawer>);

}

Object.assign(window, { TpHumanLoopDrawer, tpBuildClaimPlan });