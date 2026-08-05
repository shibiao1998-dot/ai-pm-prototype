/* ============================================================
   我的需求（pages_funnel_mine.jsx）· 顶栏头像 › 我的需求
   ------------------------------------------------------------
   文件定位：
     **提出人视角**的需求抽屉。这是「定性中」的意图在系统里唯一的落脚处，
     也是所有「AI 想跟提出人确认一件事」的唯一去处。

   为什么是一个抽屉、而不是某个工作台里的页面：
     需求只是提出人的一个意图，项目不一定接。在被某个项目受理之前，它**归提出人**，
     不归任何管理者 —— 所以系统里没有「待落点需求」这类等人来看的队列，
     也没有任何「人工指定落点」的按钮。它跟消息中心一样挂在头像下，
     不占任何工作台的一格，在哪个页面都能打开、答完就关。

   AI 判不动时怎么办（这是本文件的核心逻辑）：
     ① 有提出人 → AI 直接反问他，一次一个问题、尽量给选项，最多问 RF_QUALIFY_MAX_ROUNDS 轮；
     ② 问不到人（匿名投递）→ 不发问、不假装在等，当场收口判未受理并写清理由；
     ③ 问了没人回（超过 RF_QUALIFY_TIMEOUT_DAYS 天）→ 同样收口，提出人补一句即可重开。
     三条路都不产生「待人处理」的堆积。

   两级视图：
     list —— 我提过的需求，按「现在轮到谁」分组（AI 在等你 / AI 在跑 / 已进项目 / 未受理）。
     talk —— 某一条的定性对话：走到哪一步、AI 问了什么、你答过什么、现在该答什么。

   数据来源：pages_funnel_data.jsx（rfMine / rfQualifyStep / rfTurns / rfAnswerClarify / rfReopen）。
   依赖加载顺序：pages_funnel_data.jsx → pages_funnel.jsx（RfQualifySteps / RfDialog 在那里定义）
     → 本文件。

   页面契约：
     上游 · 顶栏头像菜单「我的需求」；消息「AI 想跟你确认」的「去回答」（带 clarifyId，
           经 app.jsx 的 __msgNav → window.__openMyReqs 打开并直接进 talk 视图）。
     下游 · 回答 → rfAnswerClarify（定性继续 / 收束进项目池）；已进项目的跳该项目 `p-funnel`。
     后端契约点 · GET /api/requirements?proposer_id={uid}（当前只有项目作用域接口，⚠待补）。
   ============================================================ */

/* 分组口径：按「现在轮到谁」分，而不是按阶段枚举分 ——
   提出人只关心「要不要我出手」，其余都是 AI 在跑。 */
const MY_GROUPS = [
  { key: 'ask',    title: 'AI 在等你回一句', icon: 'message-circle-question', c: 'var(--ai)',
    why: '一次只问一个问题，答完 AI 立刻接着判。' },
  { key: 'run',    title: 'AI 正在定性',     icon: 'loader', c: 'var(--text-500)',
    why: '听懂 → 查重 → 找归属 → 出结论，判不动会直接来问你。' },
  { key: 'direct', title: '直通执行',        icon: 'zap', c: 'var(--warning)',
    why: '原文打包直进执行事务池，产出直接返回；不定性、不动目标。' },
  { key: 'live',   title: '已进入项目',      icon: 'badge-check', c: 'var(--success)',
    why: '定性完成，进展看该项目的需求池。' },
  { key: 'closed', title: '未受理',          icon: 'archive', c: 'var(--text-400)',
    why: '定性没走完就结束了，理由写在下面。补一句就能重开。' },
];

/* 一条需求归到哪一组。
   「有未答的问题」优先于阶段 —— 已进项目的需求，项目 AI 一样可能回头问提出人，
   那种情况也该出现在「AI 在等你回一句」里，提出人不必进项目工作台去答。 */
function myGroupOf(r) {
  /* 直通执行自成一组：它没有定性、不进任何漏斗，进度只看「打包 → 派发 → 产出返回」 */
  if (r.mode === 'direct') return 'direct';
  if (r.clarify && !r.clarify.answer && !r.clarify.unreachable && r.stage !== 'closed') return 'ask';
  if (r.stage === 'closed') return 'closed';
  if (r.stage === 'qualifying') return 'run';
  return 'live';
}

/* ---------- 直通进度条 ----------
   复用定性流程条的 rf-qs 视觉，但走 RF_DIRECT_STEPS 三步：打包 → 派发 → 产出返回。
   不复用 RfQualifySteps 组件本体 —— 它绑死 RF_QUALIFY_STEPS，语义也不同。 */
function RfDirectSteps({ status }) {
  React.useEffect(() => {refreshIcons();});
  const i = Math.max(0, RF_DIRECT_STEPS.findIndex((s) => s.key === status));
  return (
    <div className="rf-qs rf-qs-3">
      {RF_DIRECT_STEPS.map((st, k) => {
        const state = k < i ? 'done' : k === i ? (status === 'returned' ? 'done' : 'cur') : 'off';
        return (
          <div className="rf-qs-i" key={st.key} data-s={state} title={st.desc}>
            <span className="rf-qs-d"><Icon name={state === 'done' ? 'check' : st.icon} size={12} /></span>
            <span className="rf-qs-t">{st.label}</span>
            <span className="rf-qs-w">{st.desc}</span>
          </div>);

      })}
    </div>);

}

/* ---------- 单条卡片 ----------
   信息取舍随分组变：
     ask    → AI 最新一问（原话）+ 定性走到哪 + 「去回答」
     run    → 定性走到哪 + AI 在判什么
     live   → 落到哪个项目 + 项目 AI 的结论（含「建议转给谁」）
     closed → 为什么没受理 + 「补充后重开」
   不显示优先级：那是项目受理之后的事，提出人这一侧看了只会误解成排队号。 */
function MyReqCard({ item, group, onOpen, onReopen, onGoProject }) {
  React.useEffect(() => {refreshIcons();});
  const src = RF_SOURCE[item.sourceType] || { label: item.sourceType };
  const lastAsk = rfTurns(item).filter((t) => t.role === 'ai').pop();
  const j = item.judge;
  const v = j && RF_VERDICT[j.verdict];
  const st = RF_STAGES[item.stage];
  const inQualify = item.stage === 'qualifying' || item.stage === 'closed';

  return (
    <div className="rf-my-c" data-k={group}>
      <div className="rf-my-top">
        <span className="rf-my-t">{item.title}</span>
        <span className="rf-mini" style={{ background: st.bg, color: st.c }}>{st.label}</span>
      </div>
      <div className="rf-my-meta" style={{ marginBottom: 10 }}>
        <span>{rfLocalTime(item.proposedAt)} 提交</span>
        <span>来自{src.label}</span>
      </div>

      {inQualify && <RfQualifySteps cur={rfQualifyStep(item)} tone={group === 'closed' ? 'closed' : ''} />}

      {group === 'direct' && <RfDirectSteps status={item.direct.status} />}
      {/* 产出已返回：AI 员工平台的最终产出直接摆在卡片上 —— 这是直通通道的交付物 */}
      {group === 'direct' && item.direct.status === 'returned' &&
      <div className="rf-my-say">
          <Icon name="inbox" size={14} color="var(--success)" />
          <span><b>产出已返回：</b>{item.direct.output}</span>
        </div>}
      {group === 'direct' && item.direct.status !== 'returned' &&
      <div className="rf-my-say" data-tone="quiet">
          <Icon name="zap" size={14} color="var(--warning)" />
          <span>已打包为独立事务 <b className="mono">{item.direct.taskId}</b> 无交互派发 AI 员工平台，中途不会问你任何问题；产出返回后通知你。</span>
        </div>}

      {/* AI 的最新一问：用原话，不转述成「需要补充信息」 */}
      {group === 'ask' && lastAsk &&
      <div className="rf-my-say">
          <Icon name="sparkles" size={14} color="var(--ai)" />
          <span>{lastAsk.text}</span>
        </div>}

      {group === 'run' &&
      <div className="rf-my-say" data-tone="quiet">
          <Icon name="loader" size={14} color="var(--text-500)" />
          <span>{(RF_QSTEP_MAP[rfQualifyStep(item)] || {}).desc || 'AI 正在定性'}。判不动它会直接来问你。</span>
        </div>}

      {group === 'closed' &&
      <div className="rf-my-say" data-tone="quiet">
          <Icon name="info" size={14} color="var(--text-500)" />
          <span>{item.clarify && item.clarify.blockedWhy || j && j.summary || '定性没走完就结束了。'}</span>
        </div>}

      {group === 'live' &&
      <div className="rf-my-say" data-tone="quiet">
          <Icon name={v ? v.icon : 'inbox'} size={14} color="var(--text-500)" />
          <span>
            {v ? v.label + '：' + j.summary : '已进入需求池，项目 AI 正在判该不该做。'}
            {v && j.verdict === 'reroute' && j.rerouteTo &&
          <> 建议改提给「{rfProjName(j.rerouteTo)}」：{j.rerouteWhy}</>}
          </span>
        </div>}

      <div className="rf-my-act">
        {group === 'ask' &&
        <Button variant="primary" size="sm" icon="message-square-reply" onClick={() => onOpen(item)}>去回答</Button>}
        {group === 'closed' &&
        <Button variant="secondary" size="sm" icon="rotate-ccw" onClick={() => onReopen(item)}>补充后重开</Button>}
        {group === 'run' &&
        <Button variant="ghost" size="sm" icon="messages-square" onClick={() => onOpen(item)}>看定性过程</Button>}
        {group === 'direct' && item.projectId && <>
          <span className="rf-my-where">
              <Icon name="square-check-big" size={13} color="var(--text-400)" />事务 <b className="mono">{item.direct.taskId}</b> · {rfProjName(item.projectId)} 执行事务池
            </span>
          <Button variant="ghost" size="sm" icon="arrow-right"
        onClick={() => {window.__msgNav && window.__msgNav({ route: 'p-task', pid: item.projectId, pname: rfProjName(item.projectId) });}}>看事务</Button>
        </>}
        {group === 'live' && item.projectId && <>
          <span className="rf-my-where">
              <Icon name="folder" size={13} color="var(--text-400)" />落在 <b>{rfProjName(item.projectId)}</b>
            </span>
          <Button variant="ghost" size="sm" icon="arrow-right" onClick={() => onGoProject(item)}>看进展</Button>
        </>}
        {group === 'run' && <span className="rf-my-act-w">不需要你做什么，有结论会通知你。</span>}
        {group === 'closed' && <span className="rf-my-act-w">同一件事再被提出时会重新定性。</span>}
      </div>
    </div>);

}

/* ---------- talk 视图：某一条的定性对话 ----------
   四段：定性走到哪 → 对话记录 → 你的回答 → 你当时提交的内容。
   为什么要回显整份提交：提出人可能是几天前提的，早忘了自己写过什么，
   只给一句问题他没法判断该补什么；AI 卡住的那几项还要显式标出来。 */
function MyReqTalk({ item, pick, setPick, text, setText }) {
  React.useEffect(() => {refreshIcons();});
  const c = item.clarify || {};
  const m = RF_CLARIFY[c.kind] || {};
  const turns = rfTurns(item);
  const asked = turns.filter((t) => t.role === 'ai').pop();
  const opts = asked && asked.options || c.options || [];
  const gap = m.gap || [];
  const src = RF_SOURCE[item.sourceType] || { label: item.sourceType };
  const waiting = c.kind && !c.answer && item.stage !== 'closed';

  return <>
    <div className="rf-dw-sec">
      <div className="rf-dw-h"><Icon name="route" size={13} />定性走到哪一步</div>
      <RfQualifySteps cur={rfQualifyStep(item)} tone={item.stage === 'closed' ? 'closed' : ''} />
      {item.stage === 'closed' &&
      <div className="rf-cl-hint" data-tone="quiet"><Icon name="archive" size={13} color="var(--text-500)" />
          {c.blockedWhy || '定性没走完就结束了。'}补一句就能重开，不需要谁审批。
        </div>}
      {waiting && m.hint &&
      <div className="rf-cl-hint"><Icon name="info" size={13} color="var(--ai)" />{m.hint}</div>}
    </div>

    {turns.length > 0 &&
    <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="messages-square" size={13} />对话记录
          <span className="rf-dw-h-x">第 {c.round || 1} 问</span></div>
        <RfDialog turns={turns} />
      </div>}

    {waiting &&
    <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="message-square-reply" size={13} />你的回答</div>
        {m.pick && opts.length > 0 &&
      <div className="rf-cl-opts">
            {opts.map((o) =>
        <button className="rf-cl-opt" key={o.id} data-on={pick === o.id} onClick={() => setPick(o.id)}>
                <span className="rf-cl-opt-main"><span className="n">{o.label}</span><span className="w">{o.why}</span></span>
                {pick === o.id && <Icon name="check" size={16} color="var(--blue-primary)" />}
              </button>
        )}
          </div>}
        {!m.pick &&
      <div className="rf-fld">
            <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)}
        placeholder="一句话说清就行" autoFocus />
          </div>}
      </div>}

    <div className="rf-dw-sec">
      <div className="rf-dw-h"><Icon name="clipboard-list" size={13} />你当时提交的内容</div>
      <div className="rf-cl-form">
        {RF_FORM_FIELDS.map((fd) => {
          const v = fd.get(item);
          const isGap = waiting && gap.includes(fd.key);
          return (
            <div className="rf-cl-row" key={fd.key} data-gap={isGap} data-empty={!v}>
              <span className="k">{fd.label}{isGap && <span className="tag">AI 卡在这</span>}</span>
              <span className="v">{v || '未填写'}</span>
            </div>);

        })}
        <div className="rf-cl-row" data-gap={waiting && gap.includes('target')} data-empty={!item.hintTarget}>
          <span className="k">提给哪个项目
            {waiting && gap.includes('target') && <span className="tag">AI 卡在这</span>}</span>
          <span className="v">{item.hintTarget ?
            `${item.hintTarget.name}（${(RF_TARGET_LEVELS[item.hintTarget.level] || {}).label || item.hintTarget.level}）` :
            '当时选了「不确定，交给 AI 判」'}</span>
        </div>
        <div className="rf-cl-row">
          <span className="k">提交信息</span>
          <span className="v">{rfName(item)} · {rfLocalTime(item.proposedAt)} · 来自{src.label}</span>
        </div>
      </div>
    </div>
  </>;
}

/* ============================================================
   主组件 · 我的需求抽屉
   ------------------------------------------------------------
   状态：view（list/talk）、sel（当前查看的需求 id）、patches（会话内本地改写）。
   对外：window.__openMyReqs(id?) —— 头像菜单与消息跳转都走它。
   ============================================================ */
function MyRequirements({ open, onClose, openId }) {
  const [patches, setPatches] = React.useState({});
  const [sel, setSel] = React.useState(null);
  const [pick, setPick] = React.useState(null);
  const [text, setText] = React.useState('');
  const [submitOpen, setSubmitOpen] = React.useState(false);
  const [toast, setToast] = React.useState(null);
  React.useEffect(() => {refreshIcons();});
  React.useEffect(() => {setPick(null);setText('');}, [sel]);
  /* 消息「去回答」带 clarifyId 进来：直接落到那条的对话，不让人在列表里再找一次。 */
  React.useEffect(() => {if (open) setSel(openId || null);}, [open, openId]);

  /* 每次打开抽屉重算一次列表：rfPush / rfPushDirect 只写 window.__RF_INBOX，
     没有订阅机制（原型 mock），若不把 open 挂进依赖，Host 常驻挂载后
     从官网 / 需求池提交的新条目永远进不来。frontend 版用 rfSubscribe 订阅，无此问题。 */
  const mine = React.useMemo(
    () => rfMine(rfAll()).map((r) => patches[r.id] ? { ...r, ...patches[r.id] } : r).
    sort((a, b) => new Date(b.proposedAt || 0) - new Date(a.proposedAt || 0)),
    [patches, submitOpen, open]);
  const cur = sel && mine.find((r) => r.id === sel) || null;
  const askN = mine.filter((r) => myGroupOf(r) === 'ask').length;

  const answer = () => {
    const c = cur.clarify || {};
    const m = RF_CLARIFY[c.kind] || {};
    const ans = m.pick ? pick : text.trim();
    const next = rfAnswerClarify(cur, ans);
    setPatches((p) => ({ ...p, [cur.id]: next }));
    setPick(null); setText('');
    const stillAsking = next.clarify && !next.clarify.answer;
    if (!stillAsking) setSel(null);
    setToast({ msg: next.stage === 'inbox' ?
      `定性完成，已进入「${rfProjName(next.projectId)}」的需求池` :
      stillAsking ? 'AI 接着问了下一个问题' : '已回答，AI 正在接着判' });
  };
  const reopen = (item) => {
    setPatches((p) => ({ ...p, [item.id]: rfReopen(item, '提出人主动重开，定性继续') }));
    setToast({ msg: '已重开，AI 会接着把没问完的问清楚' });
  };
  const goProject = (item) => {
    onClose && onClose();
    if (window.__msgNav) window.__msgNav({ route: 'p-funnel', pid: item.projectId, pname: rfProjName(item.projectId) });
  };

  const groups = MY_GROUPS.map((g) => ({ ...g, items: mine.filter((r) => myGroupOf(r) === g.key) })).
  filter((g) => g.items.length > 0);

  /* 回答按钮的可用性：选择题要选中，问答题要写了字。 */
  const cm = cur && RF_CLARIFY[(cur.clarify || {}).kind] || {};
  const canAnswer = cur && cur.clarify && !cur.clarify.answer && cur.stage !== 'closed' &&
  (cm.pick ? !!pick : text.trim().length > 0);
  const left = cur && cur.clarify ? Math.max(0, RF_QUALIFY_MAX_ROUNDS - (cur.clarify.round || 1)) : 0;

  return <>
    <Drawer open={open} onClose={onClose} width={640}
    icon={{ name: cur ? 'messages-square' : 'lightbulb', color: cur ? 'var(--ai)' : 'var(--blue-primary)' }}
    title={cur ? cur.title : '我的需求'}
    sub={cur ? `${RF_STAGES[cur.stage].label} · ${rfRel(cur.proposedAt)}提交` :
    `共 ${mine.length} 条${askN ? ` · ${askN} 条在等你回话` : ''}`}
    headRight={cur ?
    <Button variant="ghost" size="sm" icon="arrow-left" onClick={() => setSel(null)}>返回</Button> :
    <Button variant="secondary" size="sm" icon="plus" onClick={() => setSubmitOpen(true)}>提需求</Button>}
    footer={cur && cur.clarify && !cur.clarify.answer && cur.stage !== 'closed' ?
    <div className="rf-adv">
          <span className="rf-adv-hint">
            回答后 AI 立刻接着判。
            {left > 0 ? `还有不清楚的它最多再问你 ${left} 次，之后按现有信息自己给结论。` :
      '这是最后一问，之后 AI 会按现有信息自己给结论。'}
          </span>
          <Button variant="primary" size="sm" icon="send" disabled={!canAnswer} onClick={answer}>回答</Button>
        </div> :
    cur && cur.stage === 'closed' ?
    <div className="rf-adv">
          <span className="rf-adv-hint">补一句就能重开，不需要谁审批。</span>
          <Button variant="secondary" size="sm" icon="rotate-ccw" onClick={() => reopen(cur)}>补充后重开</Button>
        </div> :
    null}>

      {cur ?
      <MyReqTalk item={cur} pick={pick} setPick={setPick} text={text} setText={setText} /> :
      mine.length === 0 ?
      <EmptyState glyph="lightbulb" title="你还没提过需求"
      desc="提交后 AI 会先跟你把它定性成一条需求，再决定落到哪个项目。" /> :
      groups.map((g) =>
      <div className="rf-my-g" key={g.key}>
            <div className="rf-my-gh">
              <Icon name={g.icon} size={14} color={g.c} />
              <span className="rf-my-gt">{g.title}</span>
              <span className="rf-my-gn mono">{g.items.length}</span>
              <span className="rf-my-gw">{g.why}</span>
            </div>
            <div className="rf-my-list">
              {g.items.map((r) =>
          <MyReqCard key={r.id} item={r} group={g.key}
          onOpen={(x) => setSel(x.id)} onReopen={reopen} onGoProject={goProject} />
          )}
            </div>
          </div>
      )}
    </Drawer>
    {submitOpen && window.RequirementSubmit &&
    <RequirementSubmit onClose={() => setSubmitOpen(false)}
    onDone={(it) => setToast({ msg: it.projectId ?
      `已进入「${rfProjName(it.projectId)}」的需求池：${it.title}` :
      `已提交，AI 开始定性：${it.title}` })} />}
    <Toast toast={toast} onClose={() => setToast(null)} />
  </>;
}

/* MyReqsHost — 挂在 app 根部的常驻宿主，负责持有开关状态并暴露全局打开入口。
   为什么要一个宿主：抽屉要能从顶栏头像、也能从消息跳转打开，而这两处都拿不到 React 状态；
   沿用本项目既有做法（同 __crumbNav / __msgNav），把开关挂到 window。 */
function MyReqsHost() {
  const [open, setOpen] = React.useState(false);
  const [openId, setOpenId] = React.useState(null);
  React.useEffect(() => {
    window.__openMyReqs = (id) => {setOpenId(id || null);setOpen(true);};
    return () => {delete window.__openMyReqs;};
  }, []);
  return <MyRequirements open={open} openId={openId} onClose={() => setOpen(false)} />;
}

Object.assign(window, { MyRequirements, MyReqsHost, MyReqCard, MyReqTalk, RfDirectSteps, MY_GROUPS, myGroupOf });
