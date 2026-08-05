/* ============================================================
   项目内需求漏斗池（pages_funnel.jsx）· 路由 `p-funnel`
   ------------------------------------------------------------
   文件定位：
     **项目内**的需求池页面（母项目规划工作台 / 子项目工作台各一份）。
     管理工作台不再有需求池 —— 需求是提给具体项目的，由该项目专属 AI 处理。

   主视图为什么按优先级而不是按阶段：
     一个项目一次只有十几条需求，该问的不是「卡在哪一段」而是**「先做哪个」**。
     所以主视图是优先级降序列表，阶段降级为顶部一条筛选带。

   数据来源：pages_funnel_data.jsx（RF_* 枚举 + rf* 选择器），必须先加载。

   页面契约：
     上游 · RequirementSubmit 投递（选到具体项目则直接进本池）；BCS 刷新。
     下游 · 点某条 → RfDrawer 判定档案（四条边界判据 / 承接影响单 / 子项目联动 / 留痕）；
           抽屉内可跳目标树、执行事务池；定性对话由 RfClarifyDrawer 承接（从消息「去回答」点进来）。
     不在本页的：**定性中**的意图（还没归到任何项目）—— 它只在提出人的「我的需求」里，
           系统里没有等人来看的「待落点」队列。
     后端契约点 · 见数据层每处 ⚠后端契约。

   导出：ProjectFunnel（项目内需求池页）、RfClarifyDrawer（澄清抽屉）、RfDrawer
   ============================================================ */

/* 判定署名：边界判定始终由「项目专属 AI」做，与需求当前处在哪一段无关。 */
const RF_JUDGE_AI = RF_STAGES.inbox.ai;

/* ---------- 优先级徽标 ---------- */
function RfPri({ p }) {
  if (!p) return <span className="rf-pri" data-none="true">未定</span>;
  const m = RF_PRIORITY[p];
  return <span className="rf-pri" style={{ background: m.bg, color: m.c }}>
    <b className="mono">{p}</b>{m.label}</span>;
}

/* ---------- 阶段筛选带 ----------
   把各阶段存量摊开、点击即筛。终态（不做 / 已并入）默认收在最后一格里。 */
function RfStageBar({ counts, active, onPick, total }) {
  return (
    <div className="rf-sbar">
      <button className="rf-sbar-i" data-on={active === 'all'} onClick={() => onPick('all')}>
        全部<b className="mono">{total}</b>
      </button>
      {counts.filter((c) => RF_STAGES[c.stage].board).map((c) => {
        const m = RF_STAGES[c.stage];
        return (
          <button className="rf-sbar-i" key={c.stage} data-on={active === c.stage}
          onClick={() => onPick(active === c.stage ? 'all' : c.stage)} title={m.desc}>
            <span className="d" style={{ background: m.c }} />{m.label}<b className="mono">{c.n}</b>
          </button>);

      })}
      <span className="rf-sbar-sep" />
      {['declined', 'merged'].map((s) => {
        const c = counts.find((x) => x.stage === s) || { n: 0 };
        return (
          <button className="rf-sbar-i" key={s} data-on={active === s} data-muted="true"
          onClick={() => onPick(active === s ? 'all' : s)} title={RF_STAGES[s].desc}>
            {RF_STAGES[s].label}<b className="mono">{c.n}</b>
          </button>);

      })}
    </div>);

}

/* ---------- 需求行（优先级列表的一行） ----------
   信息取舍：优先级 + 标题 + 摘要 + 阶段 + 判定结论 + 承接目标 + 联动/停工告警。
   「要停几条在跑事务」必须在列表层就可见 —— 那是不可逆损失，不能藏在抽屉里。 */
function RfRow({ item, onOpen, idx }) {
  const st = RF_STAGES[item.stage];
  const v = item.judge && RF_VERDICT[item.judge.verdict];
  const stops = rfStopCount(item);
  const summary = rfPlain(item.content);
  return (
    <button className="rf-row" onClick={() => onOpen(item)} style={{ animationDelay: idx * 20 + 'ms' }}>
      <RfPri p={item.judge && item.judge.priority} />
      <span className="rf-row-main">
        <span className="rf-row-t">{item.title}</span>
        {summary && <span className="rf-row-d">{summary}</span>}
        <span className="rf-row-meta">
          <span className="rf-mini" style={{ background: st.bg, color: st.c }}>{st.label}</span>
          {v && <span className="rf-mini" style={{ background: STATUS[v.tone].bg, color: STATUS[v.tone].c }}>
            <Icon name={v.icon} size={10} />{v.label}</span>}
          {item.plan && <span className="rf-row-goal"><Icon name="target" size={11} />{item.plan.goalTitle}</span>}
          {/* 派发给哪个子项目执行：母项目规划的产物，列表层就该看见「这条最后落到谁手上」 */}
          {item.plan && item.plan.execChild &&
          <span className="rf-row-goal"><Icon name="box" size={11} />派发给 {item.plan.execChild.name}</span>}
          {/* 被人改判过的条目常驻标记：AI 的结论与人的结论不一致，读的人必须一眼看到 */}
          {rfIsOverridden(item) &&
          <span className="rf-flag" data-k="ov"><Icon name="gavel" size={10} />已人工改判</span>}
          {item.impact && <span className="rf-mini" style={{ background: RF_GOAL_OP[item.impact.goalOp].bg, color: RF_GOAL_OP[item.impact.goalOp].c }}>
            <Icon name={RF_GOAL_OP[item.impact.goalOp].icon} size={10} />{RF_GOAL_OP[item.impact.goalOp].label}</span>}
          {stops > 0 && <span className="rf-flag" data-k="stop"><Icon name="circle-stop" size={10} />停 {stops} 条在跑事务</span>}
          {rfIsStuck(item) && <span className="rf-flag" data-k="stuck"><Icon name="clock-alert" size={10} />滞留 {rfStuckDays(item)} 天</span>}
          {item.clarify && !item.clarify.answer && !item.clarify.unreachable &&
          <span className="rf-flag" data-k="ask"><Icon name="message-circle-question" size={10} />等提出人回话</span>}
          {/* 匿名投递没有人可回问：不能显示成「等回话」（永远等不到），要如实说明卡住了 */}
          {item.clarify && !item.clarify.answer && item.clarify.unreachable &&
          <span className="rf-flag" data-k="unreach"><Icon name="user-x" size={10} />无法回问提出人</span>}
        </span>
      </span>
      <span className="rf-row-right">
        <span className="rf-row-who">{rfName(item)}</span>
        <span className="rf-row-when">{rfRel(item.proposedAt)}</span>
      </span>
    </button>);

}

/* ---------- 四条边界判据 ----------
   项目 AI 判「该不该做」的依据，逐条 pass/fail + 引用了本项目的哪条信息。
   这是「围绕当前项目的信息边界范围」的具体化，不是一句「AI 认为该做」。 */
function RfBoundary({ checks }) {
  if (!checks || checks.length === 0) return null;
  return (
    <div className="rf-bnd">
      {checks.map((c) => {
        const m = RF_BOUNDARY[c.key] || { label: c.key };
        return (
          <div className="rf-bnd-i" key={c.key} data-pass={c.pass}>
            <Icon name={c.pass ? 'check' : 'x'} size={12} color={c.pass ? 'var(--success)' : 'var(--danger)'} />
            <span className="k">{m.label}</span>
            <span className="w">{c.why}</span>
          </div>);

      })}
    </div>);

}

/* ---------- 母项目承接影响单 + 子项目联动 ----------
   本轮评审的重点：母项目承接需求不只是新增目标，也可能**改已有目标的方向**，
   于是承接该目标的子项目要跟着动。每条联动给理由；「停掉已开始事务」单独高亮。 */
function RfImpact({ impact, onNavigate }) {
  if (!impact) return null;
  const op = RF_GOAL_OP[impact.goalOp];
  return (
    <>
      <div className="rf-imp">
        <div className="rf-imp-h">
          <span className="rf-mini" style={{ background: op.bg, color: op.c }}><Icon name={op.icon} size={10} />{op.label}</span>
          <span className="rf-mini" style={{ background: 'var(--success-bg)', color: 'var(--success)' }}
        title="AI 已直接落实，不设「拟改待批」；不同意可在本抽屉底部改判"><Icon name="check" size={10} />已生效</span>
          <button className="rf-imp-goal" onClick={() => onNavigate && onNavigate('p-tree', { nodeId: impact.goalId })}>
            {impact.goalTitle}<Icon name="arrow-up-right" size={12} color="var(--blue-primary)" />
          </button>
        </div>
        {impact.goalOp === 'modify' && <>
          {/* 「改前 / 已改为」而不是「拟改为」：AI 默认直接落实，不存在「拟改待批」的中间态。
              人不同意走事后改判（抽屉底部「改判」），不走事前审批。 */}
          <div className="rf-diff">
            <div className="rf-diff-i" data-k="before"><span className="k">改前</span><span className="v">{impact.before}</span></div>
            <div className="rf-diff-i" data-k="after"><span className="k">已改为</span>
              <span className="v" dangerouslySetInnerHTML={{ __html: rfSanitize(impact.after) }} /></div>
          </div>
        </>}
        <div className="rf-imp-why">{impact.why}</div>
      </div>

      {impact.cascade && impact.cascade.length > 0 &&
      <div className="rf-cas">
          <div className="rf-cas-h">
            <Icon name="git-branch" size={13} color="var(--warning)" />
            子项目联动 · {impact.cascade.length} 个子项目
            <HelpTip w={260} text="改了中短期目标的方向，承接该目标的子项目就要跟着动。已开始的事务被停是不可逆损失，会单独通知该事务的执行者。" />
          </div>
          {impact.cascade.map((c) =>
        <div className="rf-cas-g" key={c.childId}>
              <button className="rf-cas-child" onClick={() => onNavigate && onNavigate('p-task')}>
                <Icon name="box" size={12} color="var(--text-400)" />{c.childName}
                <span className="mono">{c.childId}</span>
                <Icon name="chevron-right" size={13} color="var(--text-400)" />
              </button>
              {c.taskOps.map((t) => {
            const m = RF_TASK_OP[t.op];
            const danger = t.op === 'stop' && t.started;
            return (
              <div className="rf-cas-t" key={t.taskId} data-danger={danger}>
                    <span className="rf-mini" style={{ background: m.bg, color: m.c }}><Icon name={m.icon} size={10} />{m.label}</span>
                    <span className="tt">{t.title}</span>
                    <span className="mono id">{t.taskId}</span>
                    {t.started && <span className="rf-flag" data-k={t.op === 'stop' ? 'stop' : 'run'}>
                      <Icon name={t.op === 'stop' ? 'circle-stop' : 'play'} size={10} />已开始</span>}
                    {t.exec && <span className="ex"><Icon name="bot" size={10} color="var(--text-400)" />{t.exec}</span>}
                    {/* 每条联动都能直接跳到事务本体溯源，不必先进子项目再找 */}
                    <button className="rf-cas-go" onClick={() => onNavigate && onNavigate('p-task', { taskId: t.taskId })}>
                      看事务<Icon name="arrow-up-right" size={11} />
                    </button>
                    <span className="rs">{t.reason}</span>
                    {/* 结构化明细：改了哪 / 停了什么 / 新增的做什么 —— 一句 reason 不够自解释 */}
                    {t.diff &&
              <span className="rf-cas-d">
                        <span className="rf-cas-d-k"><Icon name="pencil" size={10} />改动点 · {t.diff.field}</span>
                        <span className="rf-cas-d-row" data-k="before"><em>改前</em>{t.diff.before}</span>
                        <span className="rf-cas-d-row" data-k="after"><em>改后</em>{t.diff.after}</span>
                      </span>}
                    {t.stopped &&
              <span className="rf-cas-d">
                        <span className="rf-cas-d-row"><em>停在哪</em>{t.stopped.doneSoFar}</span>
                        <span className="rf-cas-d-row"><em>已产出</em>{t.stopped.keep}</span>
                      </span>}
                    {t.adds &&
              <span className="rf-cas-d">
                        <span className="rf-cas-d-row"><em>做什么</em>{t.adds.willDo}</span>
                        <span className="rf-cas-d-row"><em>怎么算做完</em>{t.adds.accept}</span>
                      </span>}
                  </div>);

          })}
            </div>
        )}
        </div>}
    </>);

}

/* ---------- 判定档案抽屉 ----------
   五段：① 需求原文 ② 该不该做（四条边界 + 结论 + 优先级依据）
        ③ 承接方式（母项目=影响单+联动；子项目=承接目标+事务）④ 流转留痕
   底部动作：「让 AI 推进」——推进主体是 AI，不是人工。终态与待澄清态无动作。 */
function RfDrawer({ item, all, onClose, onAdvance, onNavigate, onOverride, onUndoOverride }) {
  React.useEffect(() => {refreshIcons();});
  if (!item) return null;
  const st = RF_STAGES[item.stage];
  const j = item.judge;
  const v = j && RF_VERDICT[j.verdict];
  const src = RF_SOURCE[item.sourceType] || { label: item.sourceType, icon: 'file' };
  const href = rfSafeHref(item.sourceLink);
  const canon = rfCanonical(item, all);
  const next = rfNextStage(item.stage);
  const ovTargets = rfOverrideTargets(item);
  /* 推进闸门：待提出人回话 / 非「该做」的结论 / 终态，三种都不推进。 */
  const waiting = item.clarify && !item.clarify.answer;
  const unreach = waiting && item.clarify.unreachable;
  const blocked = unreach ? (item.clarify.blockedWhy || '没有可回问的提出人 —— 定性走不下去。') + ' 已就地判未受理并写明理由；同一件事再被提出时会重新定性。' :
  waiting ? 'AI 已直接问了提出人，等回话后自动接着判 —— 不需要谁来处理。' :
  /* 已被人改判：AI 原来的结论已被人的判断取代，不能再拿它当推进闸门 —— 否则改判等于白改。 */
  item.override ? null :
  j && j.verdict === 'dup' ? '已并入 canonical 需求，本条只留痕；进展看并入的那一条。' :
  j && j.verdict === 'reroute' ? `本项目不做。已告知提出人建议提给「${rfProjName(j.rerouteTo)}」。` :
  j && j.verdict === 'decline' ? '已判定不做，理由已回复提出人。' :
  j && j.verdict === 'ask' ? 'AI 判不动，等提出人补信息。' :
  null;

  return (
    <Drawer open={!!item} onClose={onClose} width={620}
    icon={{ name: st.icon, color: st.c }} title={item.title}
    sub={`${st.label} · ${src.label} · ${rfName(item)}`}
    headRight={<>
        <RfPri p={j && j.priority} />
        <span className="rf-mini" style={{ background: st.bg, color: st.c }}>{st.label}</span>
      </>}
    footer={
    <div className="rf-adv">
          <span className="rf-adv-hint">
            {blocked ? blocked :
        next ? `下一段由「${RF_STAGES[next].ai}」推进：${RF_STAGES[next].desc}` :
        '本条已闭环，不再流转。'}
          </span>
          {/* 改判：常驻的次要入口，任何阶段都能开（含终态）。
              它是**流程外的事后干预**，所以做成次要按钮、永不抢「让 AI 推进」的位置。 */}
          {ovTargets.length > 0 &&
      <Button variant="secondary" size="sm" icon="gavel" onClick={() => onOverride(item)}>改判</Button>}
          {next && !blocked &&
      <Button variant="primary" size="sm" icon="wand-2" onClick={() => onAdvance(item)}>
              让 AI 推进到「{RF_STAGES[next].label}」
            </Button>}
        </div>
    }>

      {/* ⓪ 人工改判横幅：AI 原判 vs 人的结论，摆在最前面 —— 后面所有 AI 判据都要在这个前提下读 */}
      {item.override &&
      <div className="rf-ov-bn">
          <span className="rf-ov-bn-h">
            <Icon name="gavel" size={13} color="var(--warning)" />
            <b>{item.override.by}</b> 把这条从「{(RF_STAGES[item.override.from] || {}).label}」改判为「{(RF_STAGES[item.override.to] || {}).label}」
            <span className="rf-ov-bn-at">{rfRel(item.override.at)}</span>
          </span>
          <p className="rf-ov-bn-why">{item.override.why}</p>
          {item.override.aiSummary &&
        <p className="rf-ov-bn-ai"><Icon name="sparkles" size={11} color="var(--text-400)" />
              AI 当时的判定：{(RF_VERDICT[item.override.aiVerdict] || {}).label || '—'} · {item.override.aiSummary}</p>}
          <button className="rf-ov-bn-undo" onClick={() => onUndoOverride(item)}>
            <Icon name="rotate-ccw" size={12} />撤回改判，回到 AI 的原判
          </button>
        </div>}

      {/* ① 需求原文 */}
      <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="quote" size={13} />需求原文</div>
        {rfPlain(item.content) ?
        <div className="rf-dw-body" dangerouslySetInnerHTML={{ __html: rfSanitize(item.content) }} /> :
        <div className="rf-dw-empty">提出人未填写详情</div>}
        {item.detail && (item.detail.scenario || item.detail.background || item.detail.expected) &&
        <dl className="rf-dt">
            {item.detail.scenario && <><dt>使用场景</dt><dd>{item.detail.scenario}</dd></>}
            {item.detail.background && <><dt>背景与目的</dt><dd>{item.detail.background}</dd></>}
            {item.detail.expected && <><dt>期望效果</dt><dd>{item.detail.expected}</dd></>}
          </dl>}
        {(item.attachments || []).length > 0 &&
        <div className="rf-dw-att">
            {item.attachments.map((a, i) => {
            const u = a.kind === 'link' ? rfSafeHref(a.url) : null;
            const body = <>
                <Icon name={a.kind === 'file' ? 'paperclip' : 'link'} size={12} color="var(--text-400)" />
                <span className="n">{a.name}</span>
                {a.size ? <span className="s mono">{rfSize(a.size)}</span> : null}
              </>;
            return u ?
            <a className="rf-att-i" key={i} href={u} target="_blank" rel="noopener noreferrer">{body}</a> :
            <span className="rf-att-i" key={i}>{body}</span>;
          })}
          </div>}
        <dl className="rf-kv" style={{ marginTop: 12 }}>
          <dt>源唯一 ID</dt><dd className="mono">{item.id}</dd>
          <dt>提出人</dt><dd>{rfName(item)}{item.proposerId ? <span className="mono" style={{ color: 'var(--text-400)' }}> · {item.proposerId}</span> : null}</dd>
          <dt>提交时间</dt><dd>{rfLocalTime(item.proposedAt)}</dd>
          <dt>来源</dt>
          <dd>{src.label}
            {item.hintTarget ?
            <span style={{ color: 'var(--text-400)' }}> · 提出人指定：{item.hintTarget.name}（{(RF_TARGET_LEVELS[item.hintTarget.level] || {}).label}）</span> :
            <span style={{ color: 'var(--text-400)' }}> · 未指定落点，由 AI 判</span>}</dd>
          <dt>来源链接</dt>
          <dd>{href ? <a href={href} target="_blank" rel="noopener noreferrer">打开来源记录</a> :
            <span style={{ color: 'var(--text-400)' }}>{item.sourceLink ? '链接协议不合法，已屏蔽' : '未提供'}</span>}</dd>
        </dl>
      </div>

      {/* ② 该不该做 */}
      <div className="rf-dw-sec">
        {/* 判定署名固定为「项目专属 AI」—— 边界判定始终由它做，不能用 st.ai（会随阶段漂移到目标拆解/事务派发 Agent）。 */}
        <div className="rf-dw-h"><Icon name="scale" size={13} />该不该做 · {RF_JUDGE_AI}
          <HelpTip w={250} text="判据是本项目自己的信息边界：理想化状态 / 目标用户 / 核心价值 / 立项书范围。四条都在范围内才判「该做」。" />
        </div>
        {!j ? <div className="rf-dw-empty">项目 AI 尚未判定。</div> :
        <div className="rf-q">
            <div className="rf-q-top">
              <span className="rf-mini" style={{ background: STATUS[v.tone].bg, color: STATUS[v.tone].c }}>
                <Icon name={v.icon} size={11} />{v.label}
              </span>
              {j.priority && <RfPri p={j.priority} />}
              <span className="rf-conf">置信度
                <span className="rf-conf-bar"><i style={{ width: j.conf * 100 + '%', background: j.conf < RF_CONF_GATE ? 'var(--warning)' : 'var(--success)' }} /></span>
                <span className="mono">{j.conf.toFixed(2)}</span>
              </span>
            </div>
            <div className="rf-q-why">{j.summary}</div>
            <RfBoundary checks={j.checks} />
            {j.priWhy && <div className="rf-priwhy"><Icon name="list-ordered" size={12} color="var(--text-400)" />
              <span><b>优先级 {j.priority} 的理由：</b>{j.priWhy}</span></div>}
            {j.verdict === 'reroute' &&
          <div className="rf-ask" data-k="reroute">
                <strong>建议提给「{rfProjName(j.rerouteTo)}」：</strong>{j.rerouteWhy}
              </div>}
            {canon &&
          <div className="rf-carry-row" style={{ cursor: 'default' }}>
                <span><span className="rf-carry-t">已并入：{canon.title}</span>
                  <span className="rf-carry-sub"><span className="mono">{canon.id}</span> · {RF_STAGES[canon.stage].label}</span></span>
                <Icon name="git-merge" size={15} color="var(--text-400)" />
              </div>}
          </div>
        }
      </div>

      {/* ③ 承接方式 */}
      {(item.impact || item.plan) &&
      <div className="rf-dw-sec">
          <div className="rf-dw-h"><Icon name="git-fork" size={13} />
            {item.impact ? '承接方式 · 影响单' : '承接方式 · 目标与事务'}</div>
          <RfImpact impact={item.impact} onNavigate={onNavigate} />
          {item.plan &&
        <div className="rf-plan">
              <button className="rf-plan-goal" onClick={() => onNavigate && onNavigate('p-tree', { nodeId: item.plan.goalId })}>
                <Icon name="target" size={13} color="var(--blue-primary)" />{item.plan.goalTitle}
                <Icon name="arrow-up-right" size={12} color="var(--blue-primary)" />
              </button>
              {/* 派发给哪个子项目：母项目规划的最后一步。子项目接的是这几条事务，不是需求本身。 */}
              {item.plan.execChild &&
          <div className="rf-plan-exec">
                  <Icon name="box" size={13} color="var(--text-500)" />
                  派发给子项目 <b>{item.plan.execChild.name}</b> 执行
                  <span className="rf-plan-exec-w">子项目接的是下面这几条事务，不再重新判一遍需求。</span>
                </div>}
              {item.plan.tasks.map((t) =>
          <button className="rf-plan-t" key={t.id} onClick={() => onNavigate && onNavigate('p-task')}>
                  <span className="mono id">{t.id}</span>
                  <span className="tt">{t.title}</span>
                  <span className="ex" data-h={t.exec === 'human'}>
                    <Icon name={t.exec === 'ai' ? 'bot' : 'user'} size={11} />{t.by}</span>
                  <Icon name="chevron-right" size={13} color="var(--text-400)" />
                </button>
          )}
            </div>}
        </div>}

      {/* ④ 流转留痕 */}
      <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="history" size={13} />流转留痕 · append-only</div>
        <div className="rf-tl">
          {[...item.history].reverse().map((h, i) => {
            const m = RF_STAGES[h.stage] || {};
            return (
              <div className="rf-tl-i" key={i}>
                <div className="rf-tl-rail"><span className="rf-tl-dot" style={{ background: m.c || 'var(--text-400)' }} /><span className="rf-tl-line" /></div>
                <div className="rf-tl-body">
                  <div className="rf-tl-top">
                    <span className="rf-tl-s">{m.label || h.stage}</span>
                    <span className="rf-tl-at">{rfLocalTime(h.at)}</span>
                    <span className="rf-tl-by"><Icon name="bot" size={11} />{h.by}</span>
                  </div>
                  {h.note && <div className="rf-tl-note">{h.note}</div>}
                </div>
              </div>);

          })}
        </div>
      </div>
    </Drawer>);

}

/* ============================================================
   定性流程条（RfQualifySteps）
   ------------------------------------------------------------
   把「意图 → 需求」那一段摊开：听懂 → 查重 → 找归属 → 出结论。
   为什么要显式画出来：提出人交的只是意图，项目不一定接。让他看见 AI 正在判什么、
   卡在哪一步、还差什么，反问才不像盘问，未受理也才有可复核的理由。
   props：cur = 当前步骤 key；done = 已走完的步数由 cur 位置推出；tone='closed' 时置灰。
   ============================================================ */
function RfQualifySteps({ cur, tone }) {
  React.useEffect(() => {refreshIcons();});
  const i = Math.max(0, RF_QUALIFY_STEPS.findIndex((s) => s.key === cur));
  return (
    <div className="rf-qs" data-tone={tone || ''}>
      {RF_QUALIFY_STEPS.map((st, k) => {
        const state = tone === 'closed' && k >= i ? 'off' : k < i ? 'done' : k === i ? 'cur' : 'off';
        return (
          <div className="rf-qs-i" key={st.key} data-s={state} title={st.desc}>
            <span className="rf-qs-d"><Icon name={state === 'done' ? 'check' : st.icon} size={12} /></span>
            <span className="rf-qs-t">{st.label}</span>
            <span className="rf-qs-w">{st.desc}</span>
          </div>);

      })}
    </div>);

}

/* ============================================================
   定性对话（RfDialog）· AI ⇄ 提出人
   ------------------------------------------------------------
   AI 判不动时**直接问提出人**，一次只问一个问题、尽量给选项。
   问答留档成对话，提出人能看到「我上次答了什么、AI 因此走到了哪一步」。
   ============================================================ */
function RfDialog({ turns }) {
  React.useEffect(() => {refreshIcons();});
  if (!turns || turns.length === 0) return null;
  return (
    <div className="rf-dlg">
      {turns.map((t, i) => {
        const st = t.step && RF_QSTEP_MAP[t.step];
        return (
          <div className="rf-dlg-t" key={i} data-r={t.role}>
            <span className="rf-dlg-av">
              <Icon name={t.role === 'ai' ? 'sparkles' : 'user-round'} size={13}
              color={t.role === 'ai' ? 'var(--ai)' : 'var(--text-500)'} />
            </span>
            <div className="rf-dlg-b">
              <span className="rf-dlg-m">
                {t.role === 'ai' ? RF_STAGES.qualifying.ai : '你'}
                {st && <em className="rf-dlg-step">在判「{st.label}」</em>}
                <span className="rf-dlg-at">{rfRel(t.at)}</span>
              </span>
              <p className="rf-dlg-x">{t.text}</p>
              {t.pick && (t.options || []).length === 0 && null}
            </div>
          </div>);

      })}
    </div>);

}

/* ============================================================
   定性对话抽屉（RfClarifyDrawer）
   ------------------------------------------------------------
   入口：AI 判不动 → 提出人的消息「AI 想跟你确认」→ 点「去回答」进来。
   **没有第三方入口** —— 这件事从头到尾只在 AI 和提出人之间发生。

   为什么要把整份提交内容摊出来：
     提出人可能是几天前提的，早忘了自己写过什么；只给一句问题 + 一段正文，
     他没法判断该补什么。所以按「定性走到哪 → 对话记录 → 你的回答 → 你当时提交的内容」
     四段呈现，并在回显里把 AI 卡住的那几项显式标出来（RF_CLARIFY[kind].gap）。

   设计原则：一次只问一个问题、尽量给选项、最多问 RF_QUALIFY_MAX_ROUNDS 轮，
   到顶 AI 必须自己收口 —— 不排队、不转人工。
   ============================================================ */
function RfClarifyDrawer({ item, onClose, onAnswer }) {
  const [pick, setPick] = React.useState(null);
  const [text, setText] = React.useState('');
  React.useEffect(() => {setPick(null);setText('');}, [item && item.id]);
  React.useEffect(() => {refreshIcons();});
  if (!item || !item.clarify) return null;
  const c = item.clarify;
  const m = RF_CLARIFY[c.kind] || {};
  const ok = m.pick ? !!pick : text.trim().length > 0;
  const gap = m.gap || [];
  const src = RF_SOURCE[item.sourceType] || { label: item.sourceType, icon: 'file' };
  const turns = rfTurns(item);
  const asked = turns.filter((t) => t.role === 'ai').pop();
  const left = Math.max(0, RF_QUALIFY_MAX_ROUNDS - (c.round || 1));

  return (
    <Drawer open={!!item} onClose={onClose} width={620}
    icon={{ name: 'messages-square', color: 'var(--ai)' }} title="AI 想跟你确认一件事"
    sub={`关于你提的「${item.title}」· ${rfRel(item.proposedAt)}提交`}
    footer={
    <div className="rf-adv">
          <span className="rf-adv-hint">
            回答后 AI 立刻接着判。
            {left > 0 ? `还有不清楚的它最多再问你 ${left} 次，之后会按现有信息自己给结论。` :
        '这是最后一问，之后 AI 会按现有信息自己给结论。'}
          </span>
          <Button variant="primary" size="sm" icon="send" disabled={!ok}
      onClick={() => onAnswer(item, m.pick ? pick : text.trim())}>回答</Button>
        </div>
    }>

      {/* ① 定性走到哪一步 */}
      <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="route" size={13} />这条需求正在定性</div>
        <RfQualifySteps cur={rfQualifyStep(item)} />
        <div className="rf-cl-hint"><Icon name="info" size={13} color="var(--ai)" />
          {m.hint || 'AI 在这一步判不下去，需要你补一句。'}
        </div>
      </div>

      {/* ② 对话记录（多轮：能看到上次答了什么、AI 因此走到哪） */}
      {turns.length > 0 &&
      <div className="rf-dw-sec">
          <div className="rf-dw-h"><Icon name="messages-square" size={13} />对话记录
            <span className="rf-dw-h-x">第 {c.round || 1} 问</span></div>
          <RfDialog turns={turns} />
        </div>}

      {/* ③ 你的回答 */}
      <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="message-square-reply" size={13} />你的回答</div>
        {m.pick && ((asked && asked.options) || c.options || []).length > 0 &&
        <div className="rf-cl-opts">
            {((asked && asked.options) || c.options).map((o) =>
          <button className="rf-cl-opt" key={o.id} data-on={pick === o.id} onClick={() => setPick(o.id)}>
                <span className="rf-cl-opt-main">
                  <span className="n">{o.label}</span>
                  <span className="w">{o.why}</span>
                </span>
                {pick === o.id && <Icon name="check" size={16} color="var(--blue-primary)" />}
              </button>
          )}
          </div>}
        {!m.pick &&
        <div className="rf-fld">
            <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="一句话说清就行" autoFocus />
          </div>}
      </div>

      {/* ④ 你当时提交的全部内容（AI 卡住的项标出来） */}
      <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="clipboard-list" size={13} />你当时提交的内容</div>
        <div className="rf-cl-form">
          {RF_FORM_FIELDS.map((fd) => {
            const v = fd.get(item);
            const isGap = gap.includes(fd.key);
            return (
              <div className="rf-cl-row" key={fd.key} data-gap={isGap} data-empty={!v}>
                <span className="k">{fd.label}
                  {isGap && <span className="tag">AI 卡在这</span>}</span>
                <span className="v">{v || '未填写'}</span>
              </div>);

          })}
          {/* 归属提示单列一行：pick_project 类问题问的就是这一项 */}
          <div className="rf-cl-row" data-gap={gap.includes('target')} data-empty={!item.hintTarget}>
            <span className="k">提给哪个项目
              {gap.includes('target') && <span className="tag">AI 卡在这</span>}</span>
            <span className="v">{item.hintTarget ?
              `${item.hintTarget.name}（${(RF_TARGET_LEVELS[item.hintTarget.level] || {}).label || item.hintTarget.level}）` :
              '当时选了「不确定，交给 AI 判」'}</span>
          </div>
          <div className="rf-cl-row">
            <span className="k">附件与链接</span>
            <span className="v">
              {(item.attachments || []).length === 0 ? '未上传' :
              <span className="rf-dw-att">
                  {item.attachments.map((att, i) => {
                  const u = att.kind === 'link' ? rfSafeHref(att.url) : null;
                  const body = <>
                      <Icon name={att.kind === 'file' ? 'paperclip' : 'link'} size={12} color="var(--text-400)" />
                      <span className="n">{att.name}</span>
                      {att.size ? <span className="s mono">{rfSize ? rfSize(att.size) : att.size}</span> : null}
                    </>;
                  return u ?
                  <a className="rf-att-i" key={i} href={u} target="_blank" rel="noopener noreferrer">{body}</a> :
                  <span className="rf-att-i" key={i}>{body}</span>;
                })}
                </span>}
            </span>
          </div>
          <div className="rf-cl-row">
            <span className="k">提交信息</span>
            <span className="v">{rfName(item)} · {rfLocalTime(item.proposedAt)} · 来自{src.label}</span>
          </div>
        </div>
      </div>
    </Drawer>);

}

/* ============================================================
   人工改判抽屉（RfOverrideDrawer）· 异步干预 AI 结论
   ------------------------------------------------------------
   这是本系统里人去改 AI 的**唯一形态**，也是一套全局模式：
     · 默认不看 —— AI 自己跑完全程，没有任何等人的闸门；改判入口平时不占位。
     · 随时可改 —— 进来看到 AI 判错了，当场把它挪到对的状态，含终态（不做 / 未受理 / 已并入）。
     · 必写依据 —— 理由不是审批意见，是回灌给 AI 的上下文，所以必填。
     · 不接管 —— 改完仍由 AI 从新状态接着推进，人只改一个点。

   为什么把 AI 原判摆在最上面：改判的前提是看懂 AI 为什么这么判。
   直接给一排按钮而不展示原判，改判就变成了拍脑袋。
   ============================================================ */
function RfOverrideDrawer({ item, onClose, onConfirm }) {
  const [to, setTo] = React.useState(null);
  const [why, setWhy] = React.useState('');
  React.useEffect(() => {setTo(null);setWhy('');}, [item && item.id]);
  React.useEffect(() => {refreshIcons();});
  if (!item) return null;
  const st = RF_STAGES[item.stage];
  const j = item.judge;
  const v = j && RF_VERDICT[j.verdict];
  const targets = rfOverrideTargets(item);
  const ok = !!to && why.trim().length > 0;

  return (
    <Drawer open={!!item} onClose={onClose} width={560}
    icon={{ name: 'gavel', color: 'var(--warning)' }} title="改判"
    sub={item.title}
    footer={
    <div className="rf-adv">
          <span className="rf-adv-hint">
            改完仍由 AI 从新状态接着推进；你写的理由会成为它后续判定的依据。随时可撤回。
          </span>
          <Button variant="primary" size="sm" icon="check" disabled={!ok}
      onClick={() => onConfirm(item, to, why.trim())}>确认改判</Button>
        </div>
    }>

      {/* ① AI 现在的结论与依据 */}
      <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="sparkles" size={13} />AI 现在的结论</div>
        <div className="rf-ov-cur">
          <span className="rf-mini" style={{ background: st.bg, color: st.c }}>{st.label}</span>
          {v && <span className="rf-mini" style={{ background: STATUS[v.tone].bg, color: STATUS[v.tone].c }}>
            <Icon name={v.icon} size={10} />{v.label}</span>}
          <RfPri p={j && j.priority} />
        </div>
        {j && j.summary && <p className="rf-ov-sum">{j.summary}</p>}
        <RfBoundary checks={j && j.checks} />
      </div>

      {/* ② 改到哪一步 */}
      <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="move-right" size={13} />改到哪一步</div>
        <div className="rf-cl-opts">
          {targets.map((t) =>
          <button className="rf-cl-opt" key={t.stage} data-on={to === t.stage} onClick={() => setTo(t.stage)}>
              <span className="rf-cl-opt-main">
                <span className="n"><Icon name={t.icon} size={13} color={RF_STAGES[t.stage].c} />{t.label}</span>
                <span className="w">{t.why}</span>
              </span>
              {to === t.stage && <Icon name="check" size={16} color="var(--blue-primary)" />}
            </button>
          )}
        </div>
      </div>

      {/* ③ 为什么改（必填） */}
      <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="pen-line" size={13} />为什么改<span className="rf-dw-h-x">必填</span></div>
        <div className="rf-fld">
          <textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)}
          placeholder="写 AI 不知道的那个事实，而不是「同意 / 不同意」。例：供应商接口上个月已上线，它判定时依据的前提已经不成立。" />
        </div>
      </div>
    </Drawer>);

}

/* ============================================================
   主页面 · 项目内需求漏斗池
   ------------------------------------------------------------
   props：
     project    当前项目（取 id 做池的作用域；母项目会多出承接影响单）
     onNavigate 跳转
   状态机：loading → 就绪；refresh: idle → running → done；
          advance 按 RF_TRANSITIONS 走一跳（演示 AI 推进，真实由后端驱动）。
   ============================================================ */
function ProjectFunnel({ project, onNavigate }) {
  const pid = project && (project.id || project.pid) || 'P-0137';
  const isMother = rfIsMother(pid);
  const [loading, setLoading] = React.useState(true);
  const [stage, setStage] = React.useState('all');
  /* 视图：list 按优先级排序（推进用）｜ lanes 按阶段分列（看分布用）。
     记住上次选择——切页回来不该重置成默认视图。只读写本模块自己的 key。 */
  const [view, setView] = React.useState(() => {
    try {return localStorage.getItem('rf.view') === 'lanes' ? 'lanes' : 'list';} catch {return 'list';}
  });
  const pickView = (v) => {setView(v);try {localStorage.setItem('rf.view', v);} catch {}};
  const [source, setSource] = React.useState('all');
  const [q, setQ] = React.useState('');
  const [stuck, setStuck] = React.useState(false);
  const [active, setActive] = React.useState(null);
  const [clarifying, setClarifying] = React.useState(null);
  const [overriding, setOverriding] = React.useState(null);
  const [submitOpen, setSubmitOpen] = React.useState(false);
  const [toast, setToast] = React.useState(null);
  const [patches, setPatches] = React.useState({});
  const [rState, setRState] = React.useState('idle');
  const [rStep, setRStep] = React.useState(0);
  const [rEl, setREl] = React.useState(0);
  const [rRes, setRRes] = React.useState(null);
  const timers = React.useRef([]);

  React.useEffect(() => {const t = setTimeout(() => setLoading(false), 340);return () => clearTimeout(t);}, []);
  React.useEffect(() => {refreshIcons();});
  React.useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /* 本项目的池（唯一入口 rfForProject）+ 本会话推进补丁。 */
  const all = React.useMemo(
    () => rfForProject(rfAll(), pid).map((r) => patches[r.id] ? { ...r, ...patches[r.id] } : r),
    [pid, patches, submitOpen, rRes]);
  const list = rfByPriority(rfFilter(all, { stage, source, q, stuck }));
  const counts = rfStageCounts(all);
  /* 定性中的意图归提出人、不属于任何项目的池，本页不列 —— 只作为「消息里跳进来」时的查找源。
     「AI 想跟你确认」是提出人的个人消息，入口是顶栏用户头像 › 消息中心 / 我的需求。 */
  const askable = React.useMemo(
    () => [...rfQualifying(rfAll()), ...all].map((r) => patches[r.id] ? { ...r, ...patches[r.id] } : r),
    [all, patches]);

  /* 注册全局钩子：消息中心的「去处理」带 clarifyId 跳到本页后，由 app.jsx 的 __msgNav 调这里
     直接打开对应澄清抽屉。挂 window 是本项目既有做法（同 __crumbNav / __msgNav），
     免去把 setter 层层透传到顶栏。 */
  React.useEffect(() => {
    window.__rfOpenClarify = (id) => {
      const t = askable.find((r) => r.id === id);
      if (t && t.clarify && !t.clarify.answer) setClarifying(t);
    };
    return () => {delete window.__rfOpenClarify;};
  }, [askable]);

  const advance = (item) => {
    const next = rfNextStage(item.stage);
    if (!next) return;
    setPatches((p) => ({ ...p, [item.id]: { stage: next,
        history: [...item.history, { stage: next, at: new Date().toISOString(), by: RF_STAGES[next].ai, note: 'AI 推进（演示）' }] } }));
    setActive(null);
    setToast({ msg: `已交给「${RF_STAGES[next].ai}」推进到「${RF_STAGES[next].label}」` });
  };

  const startRefresh = () => {
    if (rState === 'running') return;
    setRState('running');setRStep(0);setREl(0);setRRes(null);
    timers.current.forEach(clearTimeout);timers.current = [];
    const tick = setInterval(() => setREl((e) => e + 1), 1000);
    RF_REFRESH_STEPS.forEach((_, i) => {if (i) timers.current.push(setTimeout(() => setRStep(i), i * 1400));});
    timers.current.push(setTimeout(() => {
      clearInterval(tick);setRState('done');setRRes({ fetched: 12, created: 3, updated: 9 });
      setStage('all');setQ('');
    }, RF_REFRESH_STEPS.length * 1400 + 600));
  };

  const answerClarify = (item, answer) => {
    const next = rfAnswerClarify(item, answer);
    setPatches((p) => ({ ...p, [item.id]: next }));
    setClarifying(null);
    setToast({ msg: item.clarify.kind === 'pick_project' ?
      `已落点到「${rfProjName(answer)}」，交由该项目 AI 判定` :
      '已补充，AI 正在重跑判定' });
  };

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: project && project.name || rfProjName(pid) }, { label: '需求漏斗池' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="filter" size={22} color="var(--blue-primary)" /></span>
          <div><h1 className="t-h1">需求漏斗池</h1></div>
        </div>
        <div className="page-head-right" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* 视图切换放页头：它决定整页怎么排（列表 / 泳道），层级高于下方的筛选条，
              所以不能夹在筛选控件之间。复用全站 .seg 分段控件，不自造样式。
              不劫持物理 Tab 键——那会破坏页面焦点导航。 */}
          <div className="seg rf-seg" role="tablist" aria-label="视图">
            <button className="seg-btn" role="tab" aria-selected={view === 'list'} data-on={view === 'list'} onClick={() => pickView('list')}>
              <Icon name="list" size={13} />列表
            </button>
            <button className="seg-btn" role="tab" aria-selected={view === 'lanes'} data-on={view === 'lanes'} onClick={() => pickView('lanes')}>
              <Icon name="columns-3" size={13} />泳道
            </button>
          </div>
          <span className="rf-head-div" />
          <Button variant="secondary" size="sm" icon="plus" onClick={() => setSubmitOpen(true)}>提交需求</Button>
          <Button variant="secondary" size="sm" icon={RF_REFRESH_STATES[rState].icon}
          disabled={rState === 'running'} onClick={startRefresh}>
            {rState === 'running' ? '正在刷新…' : '从 BCS 刷新'}
          </Button>
        </div>
      </div>

      {loading ?
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Skel h={40} r={8} />{[0, 1, 2, 3, 4].map((i) => <Skel key={i} h={72} r={10} />)}
        </div> :

      <>
          <RfRefreshBar state={rState} step={rStep} elapsed={rEl} result={rRes} onDismiss={() => setRState('idle')} />


          {view === 'list' &&
        <RfStageBar counts={counts} active={stage} onPick={setStage} total={all.length} />}

          <div className="rf-bar">
            <div className="rf-search">
              <span className="ic"><Icon name="search" size={14} color="var(--text-400)" /></span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜标题 / 详情 / 提出人 / 源 ID" />
            </div>
            <select className="rf-sel" value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="all">全部来源</option>
              {Object.entries(RF_SOURCE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <button className="rf-chip" data-on={stuck} onClick={() => setStuck((s) => !s)}>
              <Icon name="clock-alert" size={12} />只看滞留（≥ {RF_STUCK_DAYS} 天）
            </button>
            <span className="rf-bar-note">
              <Icon name="info" size={12} color="var(--text-400)" />
              {view === 'list' ? '按优先级排序 · 仅筛选已加载的 ' + all.length + ' 条' : '按阶段分列 · AI 推进，不可拖动'}
            </span>
          </div>

          {list.length === 0 ?
        <EmptyState glyph="inbox" title="本项目暂无需求"
        desc="需求从两个地方进来：官网 / 站内的「提交需求」入口，以及从 BCS 执行池刷新同步。"
        action={<div style={{ display: 'flex', gap: 8 }}>
                <Button variant="primary" size="sm" icon="plus" onClick={() => setSubmitOpen(true)}>提交需求</Button>
                <Button variant="secondary" size="sm" icon="refresh-cw" onClick={startRefresh}>从 BCS 刷新</Button>
              </div>} /> :

        view === 'lanes' ?
        <RfLanes list={list} onOpen={setActive} /> :
        <div className="rf-list">
              {list.map((r, i) => <RfRow key={r.id} item={r} idx={i} onOpen={setActive} />)}
            </div>
        }
        </>
      }

      <RfDrawer item={active} all={all} onClose={() => setActive(null)} onAdvance={advance} onNavigate={onNavigate}
      onOverride={(x) => {setActive(null);setOverriding(x);}}
      onUndoOverride={(x) => {
        const next = rfUndoOverride(x, window.currentUser && window.currentUser().name);
        setPatches((p) => ({ ...p, [x.id]: next }));
        setActive(next);
        setToast({ msg: `已撤回改判，回到 AI 的原判「${RF_STAGES[next.stage].label}」` });
      }} />
      <RfOverrideDrawer item={overriding} onClose={() => setOverriding(null)}
      onConfirm={(x, to, why) => {
        const next = rfOverride(x, to, why, (window.currentUser && window.currentUser().name) || '你');
        setPatches((p) => ({ ...p, [x.id]: next }));
        setOverriding(null);
        setToast({ msg: `已改判为「${RF_STAGES[to].label}」，AI 从这里接着跑` });
      }} />
      <RfClarifyDrawer item={clarifying} onClose={() => setClarifying(null)} onAnswer={answerClarify} />
      {submitOpen && window.RequirementSubmit &&
      <RequirementSubmit onClose={() => setSubmitOpen(false)}
      onDone={(it) => setToast({ msg: it.projectId ? `已进入本项目需求池：${it.title}` : `已提交，AI 开始定性：${it.title}` })} />}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>);

}

/* ---------- 泳道视图（RfLanes）----------
   为什么两种视图并存：
     · 列表 = 按优先级排序，回答「接下来该干哪条」——项目内推进用。
     · 泳道 = 按阶段分列，回答「每个状态各积压多少、卡在哪一段」——看全局分布用。
   都是同一份数据的读视图，切换只影响排布，不影响筛选条件。

   泳道**不可拖拽**：阶段推进由 AI 执行（见 RF_TRANSITIONS + RF_STAGES[].ai），
   人拖动会伪装成「人在推进」，与产品口径相反。所以卡片只可点开详情。

   列的取法：五个流转态恒常显示（哪怕为空，空态本身是信息）；
   两个终态（不做 / 已并入）只在有条目时追加，避免常年两列空白。
   跨项目态 routing 不在项目池里，不出现在这里。 */
function RfLanes({ list, onOpen }) {
  const grouped = React.useMemo(() => {
    const g = {};
    list.forEach((r) => {(g[r.stage] || (g[r.stage] = [])).push(r);});
    return g;
  }, [list]);
  /* 恒常列 = 非跨项目的流转态；终态列按需追加。 */
  const flow = RF_ALL_STAGES.filter((s) => !RF_STAGES[s].crossProject && RF_STAGES[s].board);
  const term = RF_ALL_STAGES.filter((s) => !RF_STAGES[s].crossProject && !RF_STAGES[s].board && (grouped[s] || []).length > 0);
  const cols = [...flow, ...term];
  return (
    <div className="rf-lanes">
      {cols.map((s) => {
        const m = RF_STAGES[s],items = rfByPriority(grouped[s] || []);
        return (
          <section className="rf-lane" key={s} data-term={!m.board}>
            <header className="rf-lane-h">
              <span className="rf-lane-dot" style={{ background: m.c }} />
              <span className="rf-lane-t">{m.label}</span>
              <span className="rf-lane-n mono">{items.length}</span>
            </header>
            {/* 这一段由谁推进 —— 泳道不可拖，得说清是谁在动 */}
            <div className="rf-lane-ai"><Icon name="bot" size={11} color="var(--ai)" />{m.ai}</div>
            <div className="rf-lane-body">
              {items.length === 0 ?
              <div className="rf-lane-empty">本段为空</div> :
              items.map((r, i) => <RfLaneCard key={r.id} item={r} idx={i} onOpen={onOpen} />)}
            </div>
          </section>);

      })}
    </div>);

}

/* 泳道卡：比列表行更窄，所以只留「判断下一步」必需的信息——
   优先级、标题、判定结论、承接目标、异常旗标、提出人。详情仍走抽屉。 */
function RfLaneCard({ item, idx, onOpen }) {
  const v = item.judge && RF_VERDICT[item.judge.verdict];
  const stops = item.impact ? (item.impact.tasks || []).filter((t) => t.op === 'stop').length : 0;
  return (
    <button className="rf-lane-card" onClick={() => onOpen(item)} style={{ animationDelay: idx * 22 + 'ms' }}>
      <span className="rf-lane-card-top">
        <RfPri p={item.judge && item.judge.priority} />
        {/* 包一层：被 clamp 的元素不能直接当 flex item，否则 -webkit-box 被 blockify、line-clamp 失效 */}
        <span className="rf-lane-card-tw"><span className="rf-lane-card-t">{item.title}</span></span>
      </span>
      <span className="rf-lane-card-meta">
        {v && <span className="rf-mini" style={{ background: STATUS[v.tone].bg, color: STATUS[v.tone].c }}>
          <Icon name={v.icon} size={10} />{v.label}</span>}
        {item.impact && <span className="rf-mini" style={{ background: RF_GOAL_OP[item.impact.goalOp].bg, color: RF_GOAL_OP[item.impact.goalOp].c }}>
          <Icon name={RF_GOAL_OP[item.impact.goalOp].icon} size={10} />{RF_GOAL_OP[item.impact.goalOp].label}</span>}
        {stops > 0 && <span className="rf-flag" data-k="stop"><Icon name="circle-stop" size={10} />停 {stops} 条</span>}
        {rfIsStuck(item) && <span className="rf-flag" data-k="stuck"><Icon name="clock-alert" size={10} />滞留 {rfStuckDays(item)} 天</span>}
        {rfIsOverridden(item) && <span className="rf-flag" data-k="ov"><Icon name="gavel" size={10} />已改判</span>}
        {item.clarify && !item.clarify.answer && !item.clarify.unreachable &&
        <span className="rf-flag" data-k="ask"><Icon name="message-circle-question" size={10} />等回话</span>}
        {item.clarify && !item.clarify.answer && item.clarify.unreachable &&
        <span className="rf-flag" data-k="unreach"><Icon name="user-x" size={10} />无法回问</span>}
      </span>
      {item.plan && <span className="rf-lane-card-goal"><Icon name="target" size={11} />{item.plan.goalTitle}</span>}
      {item.plan && item.plan.execChild &&
      <span className="rf-lane-card-goal"><Icon name="box" size={11} />派发给 {item.plan.execChild.name}</span>}
      <span className="rf-lane-card-foot">{rfName(item)} · {rfRel(item.proposedAt)}</span>
    </button>);

}

/* ---------- 刷新长任务条 ----------
   交接文档明确：刷新会遍历 BCS 所有分页、可能持续数分钟、需防重复点击，
   且浏览器取消等待不代表服务端事务取消。 */
function RfRefreshBar({ state, step, elapsed, result, onDismiss }) {
  if (state === 'idle') return null;
  const tone = state === 'done' ? 'done' : state === 'failed' ? 'failed' : 'running';
  return (
    <div className="rf-refresh" data-tone={tone}>
      {state === 'running' ? <span className="sp" /> :
      <Icon name={state === 'done' ? 'check-circle-2' : 'alert-triangle'} size={17}
      color={state === 'done' ? 'var(--success)' : 'var(--danger)'} />}
      <div className="rf-refresh-body">
        <div className="rf-refresh-step">
          {state === 'running' ? RF_REFRESH_STEPS[step] : state === 'done' ? '刷新完成' : '刷新失败'}
        </div>
        <div className="rf-refresh-sub">
          {state === 'running' && '这一步会遍历 BCS 全部分页，可能持续数分钟。关闭页面不会取消服务端事务。'}
          {state === 'done' && result &&
          <>本次拉取 <b className="mono">{result.fetched}</b> 条 · 新建 <b className="mono">{result.created}</b> 条 · 更新 <b className="mono">{result.updated}</b> 条；按来源 ID 合并，未删除本地缺失项。</>}
        </div>
      </div>
      {state === 'running' && <span className="rf-refresh-el">{elapsed}s</span>}
      {state !== 'running' && <Button variant="ghost" size="sm" icon="x" onClick={onDismiss} />}
    </div>);

}

Object.assign(window, { RF_JUDGE_AI, ProjectFunnel, RfDrawer, RfClarifyDrawer, RfOverrideDrawer, RfQualifySteps, RfDialog, RfRow, RfImpact, RfBoundary, RfPri, RfRefreshBar });