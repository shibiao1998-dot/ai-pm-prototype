/* ============================================================
   接单前共创商定抽屉（pages_claim_negotiate.jsx）· ClaimNegotiateDrawer
   ------------------------------------------------------------
   定位：待接单事务的详情 + 接单入口——点开待接单事务单即进入本抽屉，
     左栏 = 事务单（要素 + 商定后的 diff），右栏 = 与 AI 的共创对话。
   产品原则（与用户确认的口径）：
     · 事务要素【不支持手工改单】——AI 代表公司层面的项目管理口径，
       执行层的所有变更诉求都必须经对话提给 AI，由 AI 判断是否合理：
       合理 → 生成变更预览；超出公司口径（工作量虚高 / 截止超出当周节奏）→ AI 校正后给出预览并说明理由；
       人只能「采纳 / 不采纳 / 继续商量」，采纳后变更覆盖到左栏事务单。
     · 商定到可接受 → 点「接单」；对话全文随接单沉淀项目记忆库（nego 记轮次与改动摘要）。
   输入输出：props { task 待接单事务, me 当前登录者, onClose, onClaim(task, draft, nego) }；
     draft = 商定后的要素终稿 { goal, deliver, accept, est, dl }。
   上游：ClaimDesk（pages_claim.jsx）在 open 状态卡点击 /「我接单」时打开本抽屉。
   依赖：aiNegotiateSlip（pages_claim_data.jsx，纯函数 mock，含公司口径校正规则）。
   ⚠后端契约：对话 POST /api/claim-tasks/{id}/negotiate；接单 POST /api/claim-tasks/{id}/claim
     { draft, transcript }——transcript 由服务端写入项目记忆库。
   ============================================================ */

/* 可商定要素行定义：key 对应 draft 字段（顺序即左栏展示顺序） */
const NEGO_ROWS = [
  { key: 'goal',    label: '目标 · 做到什么程度', icon: 'target' },
  { key: 'deliver', label: '交付物',             icon: 'package' },
  { key: 'accept',  label: '验收标准',           icon: 'badge-check' },
  { key: 'est',     label: '预估工作量',         icon: 'clock' },
  { key: 'dl',      label: '截止日',             icon: 'flag' },
];

/* 左栏要素行（只读）：商定覆盖后显示 diff——原值划线、新值高亮 + 「已商定」标记。
   没有任何编辑入口：变更只能由右栏 AI 提案被采纳后落到这里（公司口径约束）。 */
function NegoRow({ row, orig, val }) {
  const changed = val !== orig;
  return (
    <div className={`cls-six-row neg-row${changed ? ' is-changed' : ''}`}>
      <span className="cls-six-k"><Icon name={row.icon} size={12} color={changed ? 'var(--blue-primary)' : 'var(--text-400)'} />{row.label}</span>
      <span className="cls-six-v">
        {changed && <s className="neg-old">{orig}</s>}
        <span className={changed ? 'neg-new' : ''}>{val}</span>
        {changed && <span className="neg-chip"><Icon name="sparkles" size={9} color="var(--blue-primary)" />已商定</span>}
      </span>
    </div>
  );
}

/* AI 消息里的「要素变更预览」卡：逐项 原值→新值+理由；f.adj=true 表示 AI 按公司口径校正过。
   采纳 = 覆盖到左栏事务单；不采纳 = 忽略（可继续商量）。 */
function NegoProposal({ prop, handled, onApply, onDismiss }) {
  return (
    <div className="neg-prop">
      <div className="neg-prop-h"><Icon name="diff" size={12} color="var(--ai)" />要素变更预览（采纳后覆盖到事务单）</div>
      {prop.fields.map(f => (
        <div className="neg-prop-row" key={f.key}>
          <span className="neg-prop-k">{f.label}{f.adj && <span className="neg-adj"><Icon name="shield-check" size={9} color="var(--warning)" />已按公司口径校正</span>}</span>
          <span className="neg-prop-v"><s>{f.from}</s><Icon name="arrow-right" size={11} color="var(--text-400)" /><b>{f.to}</b></span>
          <span className="neg-prop-why">{f.why}</span>
        </div>
      ))}
      {!handled && (
        <div className="neg-prop-acts">
          <button className="neg-mini primary" onClick={onApply}><Icon name="check" size={12} color="#fff" />采纳 · 覆盖到事务单</button>
          <button className="neg-mini" onClick={onDismiss}>不采纳 · 继续商量</button>
        </div>
      )}
      {handled === 'applied' && <div className="neg-prop-done ok"><Icon name="circle-check" size={12} color="var(--success)" />已覆盖到事务单</div>}
      {handled === 'dismissed' && <div className="neg-prop-done"><Icon name="x" size={12} color="var(--text-400)" />未采纳</div>}
    </div>
  );
}

/* ---------- 共创商定抽屉主体（左单右聊双栏） ---------- */
function ClaimNegotiateDrawer({ task, me, onClose, onClaim }) {
  const [draft, setDraft] = React.useState(null);    // 要素终稿（仅 AI 提案被采纳时变化）
  const [msgs, setMsgs] = React.useState([]);        // 共创对话 [{role:'me'|'ai', text, prop?, handled?}]
  const [input, setInput] = React.useState('');
  const [busy, setBusy] = React.useState(false);     // AI 分析中
  const draftRef = React.useRef(null); draftRef.current = draft;
  const timers = React.useRef([]);
  const chatRef = React.useRef(null);

  // 换单时重置：草稿取自事务单原值；AI 开场说明商定规则（不支持手工改单）
  React.useEffect(() => {
    if (!task) return;
    const six = task.six || {};
    setDraft({ goal: six.goal || '—', deliver: six.deliver || '—', accept: six.accept || '—', est: task.est, dl: task.dl });
    setMsgs([{ role: 'ai', text: '接单前我们先把这张单商定清楚。用你自己的话告诉我：你打算怎么做、怎样才算完成、预计几个人日、什么时候交。我会对照公司执行口径和本周目标评估——合理的直接生成变更预览，超出口径的我会校正并说明理由。要素以商定结果为准，对话会随接单沉淀到项目记忆库。' }]);
    setInput(''); setBusy(false);
  }, [task]);
  React.useEffect(() => () => timers.current.forEach(clearTimeout), []);
  React.useEffect(() => { window.refreshIcons && refreshIcons(); });
  // 新消息滚到底（避免 scrollIntoView，直接设 scrollTop）
  React.useEffect(() => { const el = chatRef.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs, busy]);

  if (!task || !draft) return null;
  const orig = { goal: (task.six || {}).goal || '—', deliver: (task.six || {}).deliver || '—', accept: (task.six || {}).accept || '—', est: task.est, dl: task.dl };
  const changedRows = NEGO_ROWS.filter(r => draft[r.key] !== orig[r.key]);
  const rounds = msgs.filter(m => m.role === 'me').length;

  // 发送：人说想法 → AI 评估（mock 延时，含公司口径校正）→ 回复评注 + 变更预览
  const send = () => {
    const txt = input.trim();
    if (!txt || busy) return;
    setMsgs(m => [...m, { role: 'me', text: txt }]);
    setInput(''); setBusy(true);
    timers.current.push(setTimeout(() => {
      const r = aiNegotiateSlip(txt, draftRef.current);          // 基于当前草稿评估（含已采纳历轮）
      setMsgs(m => [...m, { role: 'ai', text: r.note, prop: r.fields.length ? r : null }]);
      setBusy(false);
    }, 900));
  };
  // 采纳第 i 条 AI 提案：逐字段覆盖草稿（唯一的要素变更通道）
  const applyProp = (i) => {
    setMsgs(m => m.map((msg, j) => j === i ? { ...msg, handled: 'applied' } : msg));
    const fields = msgs[i].prop.fields;
    setDraft(d => { const nd = { ...d }; fields.forEach(f => { nd[f.key] = f.to; }); return nd; });
  };
  const dismissProp = (i) => setMsgs(m => m.map((msg, j) => j === i ? { ...msg, handled: 'dismissed' } : msg));

  return (
    <Drawer open={!!task} onClose={onClose} width={920} icon="messages-square"
      title={task.title} sub={`${task.id} · 接单前与 AI 商定 · 要素以商定结果为准`}
      footer={
        /* 底栏只保留右下角「接单」；关闭走抽屉右上角 X */
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="primary" icon="hand" onClick={() => onClaim(task, draft, { rounds, changed: changedRows.map(r => r.label.split(' ·')[0]), time: '刚刚' })}>
            接单{changedRows.length ? ` · 已商定 ${changedRows.length} 处` : ''}
          </Button>
        </div>
      }>
      <div className="neg-cols">
        {/* 左栏 · 事务单：来源 / 背景 / 要素（含商定 diff），无任何编辑入口 */}
        <div className="neg-slip">
          <div className="cls-meta" style={{ marginBottom: 12 }}>
            <span className="cl-card-status" style={{ color: CLAIM_STATUS.open.c, background: CLAIM_STATUS.open.bg }}><Icon name="hand" size={11} color={CLAIM_STATUS.open.c} />待接单</span>
            <span className="cls-meta-i"><Icon name="clock" size={12} color="var(--text-400)" />预估 {draft.est}</span>
            <span className="cls-meta-i"><Icon name="flag" size={12} color="var(--text-400)" />截止 {draft.dl}</span>
          </div>
          <div className="cls-src"><Icon name="git-branch" size={12} color="var(--blue-primary)" />来源：{task.src}</div>
          {task.esc && <div className="cls-ext" style={{ background: 'var(--ai-soft)', marginTop: 0, marginBottom: 12 }}><Icon name="corner-up-left" size={13} color="var(--ai)" /><span><b>{task.esc.from}</b> 转人工：{task.esc.reason}</span></div>}

          <div className="cls-group-label" style={{ marginTop: 4 }}>背景 · 为什么做</div>
          <div className="neg-why">{(task.six || {}).why || '—'}</div>

          <div className="cls-group-label">事务单要素（以与 AI 商定的结果为准）</div>
          <div className="cls-six">
            {NEGO_ROWS.map(r => <NegoRow key={r.key} row={r} orig={orig[r.key]} val={draft[r.key]} />)}
          </div>

          <div className="cls-caps" style={{ marginTop: 12 }}>
            <span className="cls-six-k"><Icon name="puzzle" size={12} color="var(--text-400)" />所需能力</span>
            <span className="cls-caps-row">{task.reqCaps.map(k => <ClaimCap key={k} k={k} />)}</span>
          </div>
        </div>

        {/* 右栏 · 与 AI 共创商定：对话 + 输入，变更只能从这里发起 */}
        <div className="neg-side">
          <div className="neg-side-head">
            <Icon name="bot" size={15} color="var(--ai)" />
            <span className="neg-side-t">与 AI 商定</span>
            <span className="neg-side-s">变更经 AI 评估后生效 · 对话沉淀记忆库</span>
          </div>
          <div className="neg-chat" ref={chatRef}>
            {msgs.map((m, i) => (
              <div className={`neg-msg ${m.role}`} key={i}>
                <span className="neg-msg-ava">{m.role === 'ai' ? <Icon name="bot" size={13} color="var(--ai)" /> : (me ? me.name[0] : '我')}</span>
                <div className="neg-msg-body">
                  <p className="neg-msg-text">{m.text}</p>
                  {m.prop && <NegoProposal prop={m.prop} handled={m.handled} onApply={() => applyProp(i)} onDismiss={() => dismissProp(i)} />}
                </div>
              </div>
            ))}
            {busy && (
              <div className="neg-msg ai">
                <span className="neg-msg-ava"><Icon name="bot" size={13} color="var(--ai)" /></span>
                <div className="neg-msg-body"><p className="neg-msg-text neg-busy"><Icon name="loader-2" size={12} color="var(--ai)" className="spin" />AI 正在对照公司口径评估…</p></div>
              </div>
            )}
          </div>
          <div className="neg-input">
            <textarea className="neg-input-text" value={input} onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="例：我打算先核对聚类再补要点，抽检通过才算完成；大概要 2 个人日，6月6日能交。"></textarea>
            <button className="neg-send" disabled={!input.trim() || busy} onClick={send} title="发送"><Icon name="send" size={15} color="#fff" /></button>
          </div>
        </div>
      </div>
    </Drawer>
  );
}

Object.assign(window, { ClaimNegotiateDrawer });
