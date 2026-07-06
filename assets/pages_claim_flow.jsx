/* ============================================================
   共创接单 · 流程抽屉（pages_claim_flow.jsx）
   ------------------------------------------------------------
   定位：共创接单台（p-claim）的三个流程抽屉，只消费 pages_claim_data.jsx 的模型与纯函数。
     · ClaimSlipDrawer  事务单详情（事务说明书 + 完成报告 + AI 验收结论）—— 解决「看不懂单据」
       （待接单事务的详情入口在 ClaimNegotiateDrawer：要素 + 共创商定 + 接单）
     · ClaimFillDrawer  回填抽屉（完成 / 延期 / 无法继续三模式）：自然语言 + 附件链接
       → AI 解析附件 + 结构化 → 预览提交；提交后转 AI 自动验收（无人工确认）
     · ClaimWeekReportDrawer 当周验收报告（验收 AI 以结构化报告 + 验收结论为事实材料汇总）
   上游：ClaimDesk（pages_claim.jsx）持有任务状态并传入回调。
   ⚠后端契约：回填提交 = PATCH /api/claim-tasks/{id}（status + report + ext）；
     AI 整理 = POST /api/claim-tasks/{id}/report；附件上传与解析 / 自动验收见 data 文件。
   ============================================================ */

/* 结构化完成报告展示块（详情 / 回填预览 / 周报共用）。compact=周报内精简版。 */
function ClaimReportView({ report, compact }) {
  if (!report) return null;
  return (
    <div className={`clr${compact ? ' compact' : ''}`}>
      <div className="clr-head">
        <span className="clr-concl"><Icon name="file-check" size={13} color="var(--text-700)" />{report.conclusion}
          {report.progress != null && report.mode !== 'done' && <span className="clr-prog mono">AI 评估 {report.progress}%</span>}
        </span>
        <span className="clr-ainote"><Icon name="shield-check" size={11} color="var(--ai)" />{report.aiNote}</span>
      </div>
      {report.sections.map(s => (
        <div className="clr-sec" key={s.t}>
          <div className="clr-sec-t"><Icon name={s.icon} size={12} color="var(--text-500)" />{s.t}</div>
          <ul className="clr-sec-list">{s.items.map((it, i) => <li key={i}>{it}</li>)}</ul>
        </div>
      ))}
      {/* 附件 / 链接证据：AI 在线解析结果随报告呈现；fail = AI 读不了（验收会转卡点） */}
      {!compact && report.atts && report.atts.length > 0 && (
        <div className="clr-atts">
          {report.atts.map((a, i) => (
            <div className={`clr-att${a.state === 'fail' ? ' fail' : ''}`} key={i}>
              <Icon name={a.kind === 'link' ? 'link-2' : 'paperclip'} size={12} color={a.state === 'fail' ? 'var(--warning)' : 'var(--text-500)'} />
              <span className="clr-att-name">{a.name}</span>
              <span className="clr-att-meta mono">{a.meta}</span>
              <span className="clr-att-ai"><Icon name={a.state === 'fail' ? 'alert-triangle' : 'sparkles'} size={10} color={a.state === 'fail' ? 'var(--warning)' : 'var(--ai)'} />{a.ai}</span>
            </div>
          ))}
        </div>
      )}
      {!compact && (
        <details className="clr-raw">
          <summary>查看接单人原话（存档）</summary>
          <p>{report.raw}</p>
        </details>
      )}
    </div>
  );
}

/* ---------- 事务单详情抽屉 ----------
   完整呈现一张事务单：事务说明书 / 来源阶段目标 / 截止与延期 / 接单人 / 共创商定记录 /
   结构化完成报告 / AI 自动验收结论（含卡点上报）。 */
function ClaimSlipDrawer({ task, onClose }) {
  if (!task) return null;
  const st = CLAIM_STATUS[task.status];
  const by = task.by ? TEAM_MAP[task.by] : null;
  const six = task.six || {};
  /* 事务说明书四组（与事务池 TP_BRIEF_GROUPS 同口径；截止/预估在上方状态行）：
     背景（why/context）→ 任务定义（goal/scope/deliver）→ 执行要求（constraints/deps）→ 完成与验收（accept/doneDef/escalate） */
  const briefGroups = [
    { id: 'ctx', label: '背景 · 为什么做', rows: [['why', '背景与动机', 'help-circle'], ['context', '现状与已有工作', 'history']] },
    { id: 'what', label: '任务定义 · 要做什么', rows: [['goal', '目标', 'target'], ['scope', '范围边界', 'frame'], ['deliver', '交付物', 'package']] },
    { id: 'how', label: '执行要求 · 怎么做', rows: [['constraints', '硬性约束', 'shield-check'], ['deps', '可用资源 / 前置依赖', 'folder-open']] },
    { id: 'done', label: '完成与验收 · 怎么算完成', rows: [['accept', '验收标准', 'clipboard-check'], ['doneDef', '完成定义', 'circle-check'], ['escalate', '卡点与升级', 'alert-triangle']] },
  ];
  return (
    <Drawer open={!!task} onClose={onClose} width={520} icon="file-text"
      title={task.title} sub={`${task.id} · 来自目标拆解`}>
      {/* 状态行：状态 + 截止（延期则显示新截止）+ 预估 + 来源阶段目标 */}
      <div className="cls-meta">
        <span className="cl-card-status" style={{ color: st.c, background: st.bg }}><Icon name={st.icon} size={11} color={st.c} className={st.spin ? 'spin' : ''} />{st.label}</span>
        <span className="cls-meta-i"><Icon name="flag" size={12} color={task.ext ? 'var(--warning)' : 'var(--text-400)'} />
          {task.ext ? <>截止 <s>{task.dl}</s> → <b style={{ color: 'var(--warning)' }}>{task.ext.to}</b></> : <>截止 {task.dl}</>}</span>
        <span className="cls-meta-i"><Icon name="clock" size={12} color="var(--text-400)" />预估 {task.est}</span>
      </div>
      <div className="cls-src"><Icon name="git-branch" size={12} color="var(--blue-primary)" />来源：{task.src}</div>

      {/* 事务说明书（原「事务单要素」扩展）：缺失字段跳过不占行；验收标准按「；」拆成逐条可核清单 */}
      <div className="cls-group-label">事务说明书</div>
      <div className="cls-six">
        {briefGroups.map(g => {
          const rows = g.rows.filter(r => six[r[0]]);
          if (!rows.length) return null;
          return (
            <React.Fragment key={g.id}>
              <div className="cls-six-sub">{g.label}</div>
              {rows.map(([key, label, icon]) => (
                <div className="cls-six-row" key={key}>
                  <span className="cls-six-k"><Icon name={icon} size={12} color="var(--text-400)" />{label}</span>
                  {key === 'accept' ? (
                    <span className="cls-six-v">
                      {String(six.accept).split(/；|;/).filter(Boolean).map((item, i) => (
                        <span className="cls-six-check" key={i}><Icon name="check" size={12} color="var(--success)" />{item.trim()}</span>
                      ))}
                    </span>
                  ) : (
                    <span className="cls-six-v">{six[key]}</span>
                  )}
                </div>
              ))}
            </React.Fragment>
          );
        })}
      </div>

      {/* 所需能力 */}
      <div className="cls-caps">
        <span className="cls-six-k"><Icon name="puzzle" size={12} color="var(--text-400)" />所需能力</span>
        <span className="cls-caps-row">{task.reqCaps.map(k => <ClaimCap key={k} k={k} />)}</span>
      </div>

      {/* 接单人：人 / AI 员工两分支 */}
      {task.exec === 'ai' ? (
        <div className="cls-by">
          <span className="cl-ava is-ai"><Icon name="bot" size={14} color="var(--ai)" /></span>
          <span className="cls-by-name">{task.aiName}</span>
          <span className="cls-by-sub">AI 员工 · 自动承接 · 进度 {task.progress || 0}%</span>
        </div>
      ) : by && (
        <div className="cls-by">
          <span className="cl-ava">{by.name[0]}</span>
          <span className="cls-by-name">{by.name}</span>
          <span className="cls-by-sub">{task.assignBy === 'ai' ? 'AI 分配' : '主动接单'} · 进度 {task.progress || 0}%</span>
        </div>
      )}

      {/* 接单前共创商定记录：轮次 + 被覆盖要素；对话全文已沉淀项目记忆库 */}
      {task.nego && (
        <div className="cls-nego"><Icon name="messages-square" size={13} color="var(--ai)" />
          <span>接单前与 AI 共创商定 <b>{task.nego.rounds}</b> 轮{task.nego.changed.length > 0 && <>，覆盖了 <b>{task.nego.changed.join('、')}</b></>} · 对话已沉淀至项目记忆库</span></div>
      )}

      {/* AI 转人工记录 */}
      {task.esc && (
        <div className="cls-ext" style={{ background: 'var(--ai-soft)' }}><Icon name="corner-up-left" size={13} color="var(--ai)" />
          <span><b>{task.esc.from}</b> 转人工：{task.esc.reason}</span></div>
      )}

      {/* 延期记录 */}
      {task.ext && (
        <div className="cls-ext"><Icon name="alarm-clock" size={13} color="var(--warning)" />
          <span>延期至 <b>{task.ext.to}</b> · {task.ext.reason}</span></div>
      )}

      {/* 结构化完成报告 */}
      {task.report && (<>
        <div className="cls-group-label">完成情况（结构化报告 · {task.report.time}）</div>
        <ClaimReportView report={task.report} />
      </>)}
      {!task.report && task.note && (
        <div className="cl-note" style={{ marginTop: 12 }}><Icon name="message-square-text" size={12} color="var(--text-400)" /><span>{task.note}</span></div>
      )}

      {/* AI 自动验收结论：无需人工确认；blocked = 卡点已上报管理工作台 */}
      {task.vrf && (<>
        <div className="cls-group-label">AI 自动验收（按验收标准核验 · 无需人工确认）</div>
        <div className={`clv ${task.vrf.state}`}>
          <Icon name={task.vrf.state === 'blocked' ? 'alert-triangle' : task.vrf.state === 'checking' ? 'scan-search' : 'shield-check'} size={15}
            color={task.vrf.state === 'blocked' ? 'var(--warning)' : task.vrf.state === 'checking' ? 'var(--ai)' : 'var(--success)'} />
          <div className="clv-main">
            <b>{task.vrf.state === 'blocked' ? '验收卡点' : task.vrf.state === 'checking' ? '验收核验中' : '验收通过'}<span className="clv-time mono">{task.vrf.time}</span></b>
            <p>{task.vrf.note}</p>
            {task.vrf.action && <p className="clv-action"><Icon name="corner-up-right" size={11} color="var(--warning)" />{task.vrf.action}</p>}
          </div>
        </div>
      </>)}
    </Drawer>
  );
}

/* ---------- 回填抽屉（三模式） ----------
   mode：'done' 回填完成 | 'delay' 延期 | 'fail' 无法继续。
   流程：① 写一段自然语言，可附任意格式附件 / 外部链接（AI 调在线插件逐个解析出证据摘要）
   → ② AI 整理为结构化报告（附件解析结果并入；预览可重新整理）→ ③ 提交。
   提交后不再有人工「确认完成」：验收 AI 按验收标准自动验收（见 ClaimDesk.submitFill）。 */
const CLAIM_FILL_META = {
  done:  { title: '回填完成情况', icon: 'pencil-line', hint: '用一段话说清楚：做了什么、产出是什么、有哪些关键数据。产出文件和链接直接附上，AI 会逐个解析并入完成情况；提交后由验收 AI 按验收标准自动验收，无需任何人确认。', btn: '提交 · 转 AI 验收' },
  delay: { title: '申请延期', icon: 'alarm-clock', hint: '用一段话说清楚：已完成了什么、为什么需要延期、延期后怎么安排。AI 会整理为最新完成情况，并据叙述自动评估完成率。', btn: '提交延期' },
  fail:  { title: '无法继续 · 失败收口', icon: 'x-circle', hint: '用一段话说清楚：因什么客观原因无法继续、尝试过哪些方案、已完成到什么程度。AI 会整理为最终完成情况并评估完成率。', btn: '确认失败收口' },
};
function ClaimFillDrawer({ task, mode, onClose, onSubmit }) {
  const meta = CLAIM_FILL_META[mode] || CLAIM_FILL_META.done;
  const [text, setText] = React.useState('');
  const [to, setTo] = React.useState('');                  // delay：新截止
  const [atts, setAtts] = React.useState([]);              // 附件 / 链接（含解析状态）
  const [link, setLink] = React.useState('');              // 待添加的链接输入
  const [report, setReport] = React.useState(null);        // AI 整理结果（预览）
  const [busy, setBusy] = React.useState(false);
  const presetIdx = React.useRef(0);                       // 模拟上传：轮询预置文件
  const timers = React.useRef([]);
  React.useEffect(() => { setText(''); setTo(''); setAtts([]); setLink(''); setReport(null); setBusy(false); }, [task, mode]);
  React.useEffect(() => () => timers.current.forEach(clearTimeout), []);
  React.useEffect(() => { window.refreshIcons && refreshIcons(); });
  if (!task) return null;
  const parsing = atts.some(a => a.state === 'parsing');
  const canAi = text.trim().length >= 10 && (mode !== 'delay' || to) && !parsing;
  // 添加附件（mock：轮询预置文件）：入列即「解析中」，在线插件解析后回写证据摘要
  const addFile = () => {
    const p = CLAIM_ATT_PRESETS[presetIdx.current % CLAIM_ATT_PRESETS.length]; presetIdx.current++;
    const att = { ...p, state: 'parsing' };
    setAtts(a => [...a, att]); setReport(null);
    timers.current.push(setTimeout(() => setAtts(a => a.map(x => x === att ? { ...x, state: 'ok' } : x)), 1300));
  };
  // 添加链接：AI 抓取页面内容解析为证据摘要（mock 始终可读；读不了的样板见 TC-607）
  const addLink = () => {
    const url = link.trim(); if (!url) return;
    const att = { kind: 'link', name: url.replace(/^https?:\/\//, ''), meta: '外部链接', ai: '', state: 'parsing' };
    setAtts(a => [...a, att]); setLink(''); setReport(null);
    timers.current.push(setTimeout(() => setAtts(a => a.map(x => x === att ? { ...x, state: 'ok', ai: '已抓取页面内容并提炼为完成证据，关键结论与叙述一致' } : x)), 1300));
  };
  const rmAtt = (i) => { setAtts(a => a.filter((_, j) => j !== i)); setReport(null); };
  // AI 整理：调纯函数 mock（真实实现为服务端 LLM）；已解析附件随报告并入
  const runAi = () => {
    setBusy(true);
    timers.current.push(setTimeout(() => { setReport(aiStructureCompletion(text.trim(), mode, { to, atts })); setBusy(false); }, 800));
  };
  return (
    <Drawer open={!!task} onClose={onClose} width={520} icon={meta.icon}
      title={meta.title} sub={`${task.id} · ${task.title}`}
      footer={
        /* 底栏只保留右下角提交；取消/关闭走抽屉右上角 X */
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="primary" icon="send" disabled={!report}
            onClick={() => onSubmit(task, mode, report, { to })}>{meta.btn}</Button>
        </div>
      }>
      <div className="clf-hint"><Icon name="info" size={13} color="var(--text-400)" />{meta.hint}</div>

      {/* delay：只填新截止日期；完成率由 AI 从叙述评估，不提供人工进度输入 */}
      {mode === 'delay' && (
        <div className="clf-row2">
          <label className="clf-field">
            <span className="clf-field-l">延期到</span>
            <input type="date" className="clf-date" value={to} onChange={e => setTo(e.target.value)} min="2026-06-03" />
          </label>
          <span className="clf-ai-prog"><Icon name="sparkles" size={13} color="var(--ai)" />完成率由 AI 根据你的叙述自动评估</span>
        </div>
      )}

      <textarea className="clf-text" value={text} onChange={e => { setText(e.target.value); setReport(null); }}
        placeholder="用自然语言写一段即可，无需排版——AI 负责结构化。" />

      {/* 附件 / 链接：任意格式上传，AI 调在线插件逐个解析出证据摘要，随报告沉淀 */}
      <div className="clfa">
        <div className="clfa-head"><Icon name="paperclip" size={13} color="var(--text-500)" />附件与链接（选填）<span className="clfa-head-s">AI 会读取解析，结果并入完成情况</span></div>
        {atts.length > 0 && (
          <div className="clfa-list">
            {atts.map((a, i) => (
              <div className="clfa-item" key={i}>
                <Icon name={a.kind === 'link' ? 'link-2' : 'paperclip'} size={13} color="var(--text-500)" />
                <span className="clfa-name">{a.name}</span>
                <span className="clfa-meta mono">{a.meta}</span>
                {a.state === 'parsing'
                  ? <span className="clfa-ai parsing"><Icon name="loader-2" size={11} color="var(--ai)" className="spin" />AI 解析中…</span>
                  : <span className="clfa-ai"><Icon name="sparkles" size={11} color="var(--ai)" />{a.ai}</span>}
                <button className="clfa-rm" title="移除" onClick={() => rmAtt(i)}><Icon name="x" size={12} color="var(--text-400)" /></button>
              </div>
            ))}
          </div>
        )}
        <div className="clfa-add">
          <Button variant="secondary" size="sm" icon="file-up" onClick={addFile}>上传附件</Button>
          <input className="clfa-link" value={link} onChange={e => setLink(e.target.value)} placeholder="粘贴外部链接（文档 / 看板 / 原型…）"
            onKeyDown={e => { if (e.key === 'Enter') addLink(); }} />
          <Button variant="secondary" size="sm" icon="link-2" disabled={!link.trim()} onClick={addLink}>添加链接</Button>
        </div>
      </div>

      <div className="clf-ai-act">
        <Button variant="secondary" size="sm" icon={busy ? 'loader-2' : 'sparkles'} disabled={!canAi || busy} onClick={runAi}>
          {busy ? 'AI 整理中…' : (report ? '重新整理' : 'AI 整理为结构化报告')}
        </Button>
        <span className="clf-ai-note">AI 仅做结构化整理与附件解析 · 不改变你写的事实</span>
      </div>

      {report && (<>
        <div className="cls-group-label">整理结果预览（提交前请核对与事实一致）</div>
        <ClaimReportView report={report} />
      </>)}
    </Drawer>
  );
}

/* ---------- 当周验收报告抽屉 ----------
   验收 AI 以各事务结构化报告 + 自动验收结论为事实材料；全部收口（ready）后
   自动编写当周验收报告——全程无人工「确认完成」，卡点才上报管理工作台。 */
function ClaimWeekReportDrawer({ open, onClose, tasks, onNavigate }) {
  const rep = React.useMemo(() => buildClaimWeekReport(tasks), [tasks]);
  const c = rep.counts;
  const sums = [
    { k: '已完成', v: c.done, color: 'var(--success)' },
    { k: '失败收口', v: c.failed, color: 'var(--danger)' },
    { k: '进行中 · 验收', v: c.checking, color: 'var(--ai)' },
    { k: '验收卡点', v: c.blocked, color: 'var(--warning)' },
    { k: '进行中', v: c.doing, color: 'var(--ai)' },
    { k: '待接单', v: c.open, color: 'var(--blue-primary)' },
  ];
  const pendingN = c.open + c.doing + c.checking + c.blocked;
  return (
    <Drawer open={open} onClose={onClose} width={560} icon="clipboard-check"
      title="当周验收报告" sub="验收 AI 以结构化完成报告与自动验收结论为事实材料"
      footer={
        /* 底栏只保留右下角提交；关闭走抽屉右上角 X */
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="primary" icon="circle-check" disabled={!rep.ready}
            onClick={() => { onClose(); onNavigate && onNavigate('p-accept'); }}>提交阶段验收</Button>
        </div>
      }>
      <div className="wr-sum">
        {sums.map(s => (
          <div className="wr-sum-item" key={s.k}>
            <div className="wr-sum-v mono" style={{ color: s.color }}>{s.v}</div>
            <div className="wr-sum-k">{s.k}</div>
          </div>
        ))}
      </div>

      {/* 触发条件：全部收口 → 验收 AI 自动编写当周验收报告（无人工确认环节） */}
      <div className={`clw-ready${rep.ready ? ' on' : ''}`}>
        <Icon name={rep.ready ? 'sparkles' : 'hourglass'} size={14} color={rep.ready ? 'var(--ai)' : 'var(--text-400)'} />
        {rep.ready
          ? <span>本周事务已全部收口，验收 AI 已根据各事务的结构化报告与验收结论编写当周验收报告，可提交。</span>
          : <span>还有 <b className="mono">{pendingN}</b> 条事务未收口{c.blocked > 0 && <>（含 <b className="mono">{c.blocked}</b> 条验收卡点，已上报管理工作台）</>}；回填后由验收 AI 自动验收，全部收口后自动编写当周验收报告。</span>}
      </div>

      <div className="cls-group-label">逐条事实（来自结构化完成报告与 AI 验收结论）</div>
      <div className="wr-list">
        {rep.lines.map(t => {
          const st = CLAIM_STATUS[t.status];
          const by = t.by ? TEAM_MAP[t.by] : null;
          return (
            <div className="wr-row" key={t.id}>
              <span className="wr-row-id mono">{t.id}</span>
              <span className="wr-row-t" title={t.title}>{t.title}</span>
              {(by || t.exec === 'ai') && <span className="wr-row-exec"><Icon name={t.exec === 'ai' ? 'bot' : 'user-round'} size={12} color={t.exec === 'ai' ? 'var(--ai)' : 'var(--blue-primary)'} />{t.exec === 'ai' ? t.aiName : by.name}</span>}
              <span className="wr-concl" style={{ color: st.c, background: st.bg }}>
                <Icon name={st.icon} size={11} color={st.c} className={st.spin ? 'spin' : ''} />{t.report ? t.report.conclusion : st.label}
              </span>
            </div>
          );
        })}
      </div>
    </Drawer>
  );
}

Object.assign(window, { ClaimReportView, ClaimSlipDrawer, ClaimFillDrawer, ClaimWeekReportDrawer });
