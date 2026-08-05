/* ============================================================
   个人工作台（pages_me.jsx）· mode 'personal' · 路由 me-home / me-reqs / me-claims / me-inbox
   ------------------------------------------------------------
   文件定位：
     每个系统用户（不分角色层级）都有一个**自己的**工作台：不必跑到各项目里逐个看，
     跟自己有关的东西自动流转到这里，统一跟踪、统一处理。

   定位（个人工作台在整个系统里承接什么）：
     项目工作台管「事」（某个项目的状态与推进），个人工作台管「你」——
     全系统所有「轮到你这个人」的东西的唯一收口。三个模块按你与系统的
     **三种关系**切分，边界互不重叠：
       me-reqs   你 = 提出人 —— 你**发起**的事。从 AI 定性、进入项目到产出返回全程跟踪；
                 AI 定性时的提问也在这里回答。唯一动作场：回答 / 重开 / 看结论。
       me-claims 你 = 承接人 —— 派到你头上的**活**。跨项目聚合你认领 / 被派的事务，
                 这里只做跟踪与直达，处理动作发生在项目现场（执行事务池）。
       me-inbox  你 = 收件人 —— 系统对你的**告知**。只读台账：已读、跳到现场两个动作，
                 不在这里处理任何事（要处理的事本体在前两个模块或项目现场）。
     me-home   我的总览 —— 不是第四类内容，是上面三类的**行动汇总**：
                 「现在轮到你的」清单只列要你动手的事本体（待回答的需求 + 在手单据），
                 不混入消息 —— 消息只是告知，它指向的事已经作为事本体列出，混列即重复。
     权限与角色定制**不是一个开关页**，而是数据口径：每个模块的选择器都按
     当前登录身份取数（rfMine 按 proposerId、meClaims 按承接人、getNotifs 按收件人）；
     身份不同（管理者 / 项目集负责人 / 主创 / 共创），流进来的单据与消息自然不同。
     me-home 的身份卡把「你持有哪些身份 → 因此会流进什么」摊开可见。

   数据来源：pages_funnel_data.jsx（rfMine/rfAll/rfTurns/rfAnswerClarify）
     + pages_claim_data.jsx（TP_TASKS/TP_STATUS_META）+ pages_opinion_data.jsx（getNotifs 系）。
   页面契约：
     上游 · 顶栏头像菜单「个人工作台」；消息「去回答」（nav.route='my-reqs'/'me-reqs'）。
     下游 · 需求回答 → rfAnswerClarify；单据处理 → 跳对应项目 p-task；消息「去处理」→ __msgNav。
     后端契约点 · GET /api/me/requirements｜/api/me/tasks｜/api/me/notifications（均待补：
       当前只有项目作用域接口，个人工作台需要按登录身份聚合的「我」作用域接口）。
   ============================================================ */

/* ---------- 数据选择器（全部按「当前登录身份」取数 —— 权限定制的落点） ---------- */
function meUser() { return window.currentUser && window.currentUser() || { name: '你', identities: [] }; }

/* 我承接的单据：跨项目聚合。
   mock 口径：执行事务池 TP_TASKS 里承接人 = 我的 + 补充一条其他项目的样本，
   演示「单据自动流转到个人工作台」的跨项目聚合。
   ⚠后端契约：GET /api/me/tasks —— 按登录身份跨项目聚合，返回带 project 归属。 */
const ME_EXTRA_CLAIMS = [
  { id: 'TC-8801', pid: 'P-0137', projName: '智能履约调度中台',
    title: '异常订单自动补偿规则人工评审', status: 'doing', progress: 40, dl: '08-08',
    desc: '评审 AI 起草的自动补偿规则边界，标注必须人工兜底的场景。' },
];
function meClaims() {
  const me = meUser();
  const fromPool = (window.TP_TASKS || []).filter((t) => t.exec === 'human' && t.byName === me.name).
  map((t) => ({ ...t, pid: 'P-0129', projName: '客服知识中枢重构', dl: t.six && t.six.dl || t.dl }));
  return [...ME_EXTRA_CLAIMS, ...fromPool];
}
/* 需要我动手的单据（在手 = 非终态） */
function meClaimsActive(list) { return list.filter((t) => !['done', 'failed', 'terminated'].includes(t.status)); }

/* 身份 → 会流进个人工作台的内容（数据驱动，不是口号：按真实持有的身份逐条列） */
function meIdentityFeeds(idn) {
  const pf = idn.pf && (window.RF_PF_MAP && RF_PF_MAP[idn.pf] || {}).name || idn.pf;
  if (idn.role === 'admin') return '全平台的卡点上报与介入提醒会进「通知与消息」';
  if (idn.role === 'owner') return `「${pf}」的卡点、介入与结项提醒会进「通知与消息」`;
  if (idn.role === 'lead') return '你主创项目里派给你的单据会进「我承接的单据」';
  if (idn.role === 'co') return '你认领 / 被派的事务会进「我承接的单据」';
  return '你提的需求与 AI 的回问会进「我提出的需求」';
}

/* ---------- 通用页头 ---------- */
function MeHead({ route, title, icon }) {
  return <>
    <Breadcrumb items={[{ label: '个人工作台' }, { label: title }]} />
    <div className="page-head">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="page-head-ico"><Icon name={icon} size={22} color="var(--blue-primary)" /></span>
        <div><h1 className="t-h1">{title}</h1></div>
      </div>
    </div>
  </>;
}

/* ============================================================
   me-home · 我的总览
   ------------------------------------------------------------
   两段式：①「现在轮到你的」—— 全工作台唯一的行动聚合（只列事本体，见文件头）；
          ② 三个模块入口卡 —— 每张卡写清该模块的边界（你是什么角色、进来做什么），
             计数挂在卡上。消息未读数只出现在这里，不进行动清单。
   ============================================================ */
function MeHome({ onNavigate }) {
  React.useEffect(() => {refreshIcons();});
  const me = meUser();
  const ROLE_META = window.ROLE_META || {};
  const mine = rfMine(rfAll());
  const asks = mine.filter((r) => meReqTrack(r).k === 'ask');
  const tracking = mine.filter((r) => !['done', 'closed', 'declined', 'merged'].includes(r.stage));
  const claims = meClaimsActive(meClaims());
  const unread = window.notifUnread ? notifUnread() : 0;

  /* 模块入口卡：名字 + 边界一句话（你是什么角色、进来做什么）+ 计数。
     这三句话就是模块边界的正式定义 —— 与文件头注释、后端契约同口径。 */
  const MODULES = [
  { id: 'me-reqs', icon: 'lightbulb', c: 'var(--blue-primary)',
    t: '我提出的需求', role: '你是提出人',
    w: '你发起的事：从 AI 定性、进入项目到产出返回，全程在这跟踪；AI 的提问也在这回答。',
    n: tracking.length, nt: '在跟踪', hot: asks.length, hott: '等你回话' },
  { id: 'me-claims', icon: 'square-check-big', c: 'var(--blue-primary)',
    t: '我承接的单据', role: '你是承接人',
    w: '派到你头上的活：跨项目汇总你认领 / 被派的事务；这里跟踪，处理去项目现场。',
    n: claims.length, nt: '在手', hot: 0, hott: '' },
  { id: 'me-inbox', icon: 'bell', c: 'var(--blue-primary)',
    t: '通知与消息', role: '你是收件人',
    w: '系统对你的告知：只读台账，每条都指向处理现场；动作不在这里发生。',
    n: unread, nt: '未读', hot: 0, hott: '' }];


  return (
    <div className="content-inner page-fade">
      <MeHead title="我的总览" icon="circle-user-round" />

      {/* 身份卡：你持有哪些身份 → 因此哪些东西会流进这个工作台（权限定制可见化） */}
      <div className="me-id-card">
        <span className="me-id-ava">{(me.name || '·')[0]}</span>
        <div className="me-id-main">
          <div className="me-id-name">{me.name}</div>
          <div className="me-id-roles">
            {(me.identities || []).map((idn, i) => {
              const rm = ROLE_META[idn.role] || { icon: 'id-card', c: 'var(--text-500)', label: idn.role };
              return <span className="me-id-role" key={i}><Icon name={rm.icon} size={12} color={rm.c} />{rm.label}{idn.pf && window.RF_PF_MAP && RF_PF_MAP[idn.pf] ? ' · ' + RF_PF_MAP[idn.pf].name : ''}</span>;
            })}
          </div>
        </div>
        <div className="me-id-feeds">
          {(me.identities || []).map((idn, i) =>
          <div className="me-id-feed" key={i}><Icon name="corner-down-right" size={11} color="var(--text-400)" />{meIdentityFeeds(idn)}</div>
          )}
          <div className="me-id-feed"><Icon name="corner-down-right" size={11} color="var(--text-400)" />{meIdentityFeeds({ role: 'member' })}</div>
        </div>
      </div>

      {/* ① 现在轮到你的：唯一的行动聚合。只列事本体（待回答的需求 + 在手单据），
          不混入消息 —— 消息是告知，它指向的事已在此列出，混列即重复。 */}
      <div className="me-sec-h"><Icon name="list-todo" size={14} color="var(--text-500)" />现在轮到你的
        <span className="me-sec-n mono">{asks.length + claims.length}</span></div>
      <div className="me-today">
        {asks.map((r) =>
        <button className="me-today-i" key={r.id} onClick={() => onNavigate('me-reqs', { clarifyId: r.id })}>
            <span className="me-today-k" style={{ background: 'var(--ai-soft)', color: 'var(--ai)' }}><Icon name="message-circle-question" size={11} />回一句</span>
            <span className="tt">{r.title}</span>
            <span className="ww">AI 在定性时卡住，等你回答一个问题</span>
            <Icon name="chevron-right" size={14} color="var(--text-400)" />
          </button>
        )}
        {claims.map((t) =>
        <button className="me-today-i" key={t.id} onClick={() => onNavigate('me-claims')}>
            <span className="me-today-k" style={{ background: 'var(--blue-tint)', color: 'var(--blue-primary)' }}><Icon name="square-check-big" size={11} />推进单据</span>
            <span className="tt">{t.title}</span>
            <span className="ww">{t.projName} · {(window.TP_STATUS_META && TP_STATUS_META[t.status] || {}).label || t.status}{typeof t.progress === 'number' ? ` · ${t.progress}%` : ''}</span>
            <Icon name="chevron-right" size={14} color="var(--text-400)" />
          </button>
        )}
        {asks.length + claims.length === 0 &&
        <EmptyState glyph="circle-check" title="现在没有轮到你的事" desc="要你回答的需求、派给你的单据一出现就会列在这里。" />}
      </div>

      {/* ② 三个模块：边界写在卡上（你是什么角色、进来做什么），计数挂卡 */}
      <div className="me-sec-h" style={{ marginTop: 24 }}><Icon name="layout-grid" size={14} color="var(--text-500)" />工作台模块</div>
      <div className="me-mods">
        {MODULES.map((mo) =>
        <button className="me-mod" key={mo.id} onClick={() => onNavigate(mo.id)}>
            <span className="me-mod-top">
              <Icon name={mo.icon} size={16} color={mo.c} />
              <span className="me-mod-t">{mo.t}</span>
              <span className="me-mod-role">{mo.role}</span>
            </span>
            <span className="me-mod-w">{mo.w}</span>
            <span className="me-mod-foot">
              <span className="me-mod-n"><b className="mono">{mo.n}</b>{mo.nt}</span>
              {mo.hot > 0 && <span className="me-mod-n" data-hot="true"><b className="mono">{mo.hot}</b>{mo.hott}</span>}
              <Icon name="arrow-right" size={14} color="var(--text-400)" />
            </span>
          </button>
        )}
      </div>
    </div>);

}

/* ============================================================
   me-reqs · 我提出的需求 —— 一张单据跟踪列表
   ------------------------------------------------------------
   设计口径（评审后重做）：提需求就是填一张表单，提出人最需要的是
   「我的单子到哪了」。所以本页就是一个**列表**：一行一条，
   状态一眼可读；点行进详情，动作（回答 / 重开）都在详情里。

   状态收敛成一套跟踪语言（meReqTrack），不暴露内部通道与阶段黑话：
     等你补充 —— AI 有一个问题在等你答（唯一需要你动手的状态）
     处理中   —— 从提交到落地之间的一切（AI 确认中 / 已进项目 / 排期 / 执行）
     已完成   —— 交付了（含产出已返回）
     未采纳   —— 项目判了不做 / 与已有需求重复 / 信息不足未受理（原因写明，可补充重开）
   「当前进展」列用一句人话说具体位置，通道差异（规划承接 / 直通执行）只体现在这句话里。
   ============================================================ */

/* meReqTrack — 把内部阶段 + 通道 + 定性对话折算成「状态 + 一句进展」。
   四个状态就是提出人视角的全部真相；内部细节留给详情页的时间线。 */
function meReqTrack(r) {
  const proj = r.projectId ? rfProjName(r.projectId) : null;
  if (r.clarify && !r.clarify.answer && !r.clarify.unreachable && r.stage !== 'closed') {
    const q = rfTurns(r).filter((t) => t.role === 'ai').pop();
    return { k: 'ask', label: '等你补充', note: (q && q.text) || 'AI 想跟你确认一件事', act: true };
  }
  if (r.mode === 'direct') {
    return r.direct && r.direct.status === 'returned' ?
    { k: 'done', label: '已完成', note: '产出已返回，点开查看' } :
    { k: 'run', label: '处理中', note: `已交给 AI 执行（${proj} · 事务 ${r.direct ? r.direct.taskId : ''}）` };
  }
  if (r.stage === 'closed') return { k: 'off', label: '未采纳', note: (r.clarify && r.clarify.blockedWhy) || '信息不足，未能受理；补充后可重新处理' };
  if (r.stage === 'declined') return { k: 'off', label: '未采纳', note: (r.judge && r.judge.summary) || '项目判定暂不做，原因点开可看' };
  if (r.stage === 'merged') return { k: 'off', label: '未采纳', note: '和已有需求是同一件事，已合并跟踪' };
  if (r.stage === 'done') return { k: 'done', label: '已完成', note: proj ? `已在「${proj}」交付` : '已交付' };
  if (r.stage === 'qualifying') return { k: 'run', label: '处理中', note: 'AI 正在确认这条需求该由哪个项目承接' };
  const say = { inbox: '等待项目评估', accepted: '已受理，正在排优先级', planned: '已排期', doing: '开发中' }[r.stage] || '推进中';
  return { k: 'run', label: '处理中', note: proj ? `已进入「${proj}」· ${say}` : say };
}

/* ---------- 详情抽屉：状态 + 进展时间线 + 待答问题 + 产出 + 原始提交 ----------
   一切动作入口都在这里：等你补充 → 去回答；未采纳 → 补充后重开。 */
function MeReqDetail({ item, onClose, onAskAnswer, onReopen }) {
  React.useEffect(() => {refreshIcons();});
  if (!item) return null;
  const t = meReqTrack(item);
  const TONE = { ask: ['var(--ai)', 'var(--ai-soft)'], run: ['var(--blue-primary)', 'var(--blue-tint)'], done: ['var(--success)', 'var(--success-bg)'], off: ['var(--text-500)', 'var(--neutral-bg)'] }[t.k];
  const hist = [...(item.history || [])].reverse();
  return (
    <Drawer open={!!item} onClose={onClose} width={560}
    icon={{ name: 'lightbulb', color: 'var(--blue-primary)' }} title={item.title}
    sub={`${rfLocalTime(item.proposedAt)} 提交 · 来自${(RF_SOURCE[item.sourceType] || {}).label || item.sourceType}`}
    footer={t.act ?
    <div className="rf-adv">
          <span className="rf-adv-hint">回答后 AI 立刻接着处理，不需要等谁审批。</span>
          <Button variant="primary" size="sm" icon="message-square-reply" onClick={() => onAskAnswer(item)}>去回答</Button>
        </div> :
    t.k === 'off' && item.stage === 'closed' ?
    <div className="rf-adv">
          <span className="rf-adv-hint">补一句就能重新处理，不需要谁审批。</span>
          <Button variant="secondary" size="sm" icon="rotate-ccw" onClick={() => onReopen(item)}>补充后重开</Button>
        </div> : null}>

      {/* ① 现在到哪了 */}
      <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="map-pin" size={13} />现在到哪了</div>
        <div className="me-rq-now">
          <span className="me-rq-pill" style={{ color: TONE[0], background: TONE[1] }}>{t.label}</span>
          <span className="me-rq-now-x">{t.note}</span>
        </div>
        {/* 直通产出：交付物本体直接展示 */}
        {item.mode === 'direct' && item.direct && item.direct.output &&
        <div className="rf-my-say" style={{ marginTop: 10 }}>
            <Icon name="inbox" size={14} color="var(--success)" />
            <span><b>产出：</b>{item.direct.output}</span>
          </div>}
      </div>

      {/* ② 待答问题（有且仅有一个动作时，把问题原话摆出来） */}
      {t.act &&
      <div className="rf-dw-sec">
          <div className="rf-dw-h"><Icon name="message-circle-question" size={13} />AI 在等你答</div>
          <div className="rf-my-say"><Icon name="sparkles" size={14} color="var(--ai)" /><span>{t.note}</span></div>
        </div>}

      {/* ③ 进展记录：系统留痕原样给，时间倒序 */}
      <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="history" size={13} />进展记录</div>
        <div className="me-rq-hist">
          {hist.map((h, i) =>
          <div className="me-rq-h" key={i} data-first={i === 0}>
              <span className="me-rq-h-d" />
              <span className="me-rq-h-note">{h.note || (RF_STAGES[h.stage] || {}).label}</span>
              <span className="me-rq-h-meta">{h.by} · {rfRel(h.at)}</span>
            </div>
          )}
        </div>
      </div>

      {/* ④ 我提交的内容：表单原样回显 */}
      <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="clipboard-list" size={13} />我提交的内容</div>
        <div className="rf-cl-form">
          {RF_FORM_FIELDS.map((fd) => {
            const v = fd.get(item);
            return (
              <div className="rf-cl-row" key={fd.key} data-empty={!v}>
                <span className="k">{fd.label}</span>
                <span className="v">{v || '未填写'}</span>
              </div>);
          })}
          <div className="rf-cl-row" data-empty={!item.hintTarget}>
            <span className="k">提给哪个项目</span>
            <span className="v">{item.hintTarget ? item.hintTarget.name : '当时选了「不确定，交给 AI 判」'}</span>
          </div>
        </div>
      </div>
    </Drawer>);

}

/* ---------- 主页面：一张跟踪列表 ---------- */
function MeReqs({ onNavigate, params }) {
  const [patches, setPatches] = React.useState({});
  const [detail, setDetail] = React.useState(null);      // 详情抽屉里的条目 id
  const [clarifying, setClarifying] = React.useState(null);
  const [submitOpen, setSubmitOpen] = React.useState(false);
  const [toast, setToast] = React.useState(null);
  React.useEffect(() => {refreshIcons();});

  const mine = React.useMemo(
    () => rfMine(rfAll()).map((r) => patches[r.id] ? { ...r, ...patches[r.id] } : r).
    sort((a, b) => {
      /* 等你补充的置顶（唯一要动手的），其余按提交时间倒序 */
      const aa = meReqTrack(a).k === 'ask' ? 1 : 0, bb = meReqTrack(b).k === 'ask' ? 1 : 0;
      return bb - aa || new Date(b.proposedAt || 0) - new Date(a.proposedAt || 0);
    }),
    [patches, submitOpen]);
  const cur = detail && mine.find((r) => r.id === detail) || null;

  /* 消息「去回答」带 clarifyId 落到本页：直接开那条的定性对话 */
  React.useEffect(() => {
    window.__meOpenClarify = (id) => {
      const t = mine.find((r) => r.id === id);
      if (t && t.clarify && !t.clarify.answer) setClarifying(t);
    };
    if (params && params.clarifyId) window.__meOpenClarify(params.clarifyId);
    return () => {delete window.__meOpenClarify;};
  }, [mine]);

  const answer = (item, ans) => {
    const next = rfAnswerClarify(item, ans);
    setPatches((p) => ({ ...p, [item.id]: next }));
    setClarifying(next.clarify && !next.clarify.answer ? next : null);
    setToast({ msg: next.stage === 'inbox' ? `已进入「${rfProjName(next.projectId)}」，等项目评估` :
      next.clarify && !next.clarify.answer ? 'AI 接着问了下一个问题' : '已回答，AI 正在接着处理' });
  };
  const reopen = (item) => {
    setPatches((p) => ({ ...p, [item.id]: rfReopen(item, '提出人补充后重开，继续处理') }));
    setToast({ msg: '已重开，AI 会接着处理' });
  };

  const askN = mine.filter((r) => meReqTrack(r).k === 'ask').length;

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: '个人工作台' }, { label: '我提出的需求' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="lightbulb" size={22} color="var(--blue-primary)" /></span>
          <div><h1 className="t-h1">我提出的需求</h1></div>
        </div>
        <div className="page-head-right">
          <Button variant="primary" size="sm" icon="plus" onClick={() => setSubmitOpen(true)}>提需求</Button>
        </div>
      </div>

      {mine.length === 0 ?
      <EmptyState glyph="lightbulb" title="你还没提过需求" desc="提交后在这里跟踪进度。" /> :
      <div className="me-rq-table">
          <div className="me-rq-row me-rq-head">
            <span>需求</span><span>当前进展</span><span>状态</span><span className="ta-r">提交时间</span>
          </div>
          {mine.map((r) => {
          const t = meReqTrack(r);
          const TONE = { ask: ['var(--ai)', 'var(--ai-soft)'], run: ['var(--blue-primary)', 'var(--blue-tint)'], done: ['var(--success)', 'var(--success-bg)'], off: ['var(--text-500)', 'var(--neutral-bg)'] }[t.k];
          return (
            <div className="me-rq-row" key={r.id} data-ask={t.k === 'ask'} role="button" tabIndex={0}
            onClick={() => setDetail(r.id)}
            onKeyDown={(e) => {if (e.key === 'Enter') setDetail(r.id);}}>
                <span className="me-rq-t">{r.title}</span>
                <span className="me-rq-note">{t.note}</span>
                <span><span className="me-rq-pill" style={{ color: TONE[0], background: TONE[1] }}>{t.label}</span></span>
                <span className="me-rq-when ta-r">{rfLocalTime(r.proposedAt)}
                  {t.act &&
                <Button variant="primary" size="sm" icon="message-square-reply"
                onClick={(e) => {e.stopPropagation();setClarifying(r);}}>去回答</Button>}
                </span>
              </div>);
        })}
          {askN > 0 && <div className="me-rq-foot">「等你补充」的已置顶 —— 回答后 AI 立刻接着处理。</div>}
        </div>}

      <MeReqDetail item={cur} onClose={() => setDetail(null)}
      onAskAnswer={(x) => {setDetail(null);setClarifying(x);}}
      onReopen={(x) => {reopen(x);setDetail(null);}} />
      <RfClarifyDrawer item={clarifying} onClose={() => setClarifying(null)} onAnswer={answer} />
      {submitOpen && window.RequirementSubmit &&
      <RequirementSubmit onClose={() => setSubmitOpen(false)}
      onDone={(it) => setToast({ msg: `已提交：${it.title}` })} />}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>);

}

/* ============================================================
   me-claims · 我承接的单据（跨项目聚合）
   ------------------------------------------------------------
   处理模式（评审后重做）：**就地处理，不跳走**。
   人执行事情不在平台上发生 —— 平台只是获取信息、补充信息、把产出交回来的地方。
   所以「去处理」打开的是个人事务池里的**处理抽屉**：项目事务池里的单据信息
   （六段说明书）原封不动拉过来 + 产出回传框，处理动作就在这里完成；
   「回项目现场」只作为抽屉里的次要入口，给需要看项目上下文的人。
   ⚠后端契约：产出回传 POST /api/me/tasks/{id}/deliver { note, attachments }
     —— 服务端写事务流转（doing → checking 验收）并通知项目侧。
   ============================================================ */

/* 六段说明书的行定义：与项目事务池同一份信息，原样呈现（缺项不显示） */
const ME_SIX_ROWS = [
  ['why', '为什么做'], ['what', '做什么'], ['context', '背景'], ['scope', '边界'],
  ['deliver', '交付物'], ['accept', '验收标准'], ['how', '建议路径'],
  ['resources', '可用资源'], ['est', '预估工作量'], ['dl', '截止']];


/* ---------- 处理抽屉：单据信息 + 产出回传 ---------- */
function MeClaimDrawer({ item, onClose, onDeliver }) {
  const [note, setNote] = React.useState('');
  React.useEffect(() => {setNote('');}, [item && item.id]);
  React.useEffect(() => {refreshIcons();});
  if (!item) return null;
  const SM = window.TP_STATUS_META || {};
  const st = SM[item.status] || { label: item.status, c: 'var(--text-500)', bg: 'var(--neutral-bg)', icon: 'circle' };
  const six = item.six || {};
  const rows = ME_SIX_ROWS.map(([k, label]) => [label, k === 'why' && !six.why ? item.desc : six[k]]).filter(([, v]) => v && v !== '—');
  const active = !['done', 'failed', 'terminated'].includes(item.status);

  return (
    <Drawer open={!!item} onClose={onClose} width={600}
    icon={{ name: 'square-check-big', color: 'var(--blue-primary)' }} title={item.title}
    sub={`${item.projName} · ${item.id}`}
    headRight={
    /* 次要入口：需要项目上下文（依赖、相邻事务、目标）时再过去 */
    <Button variant="ghost" size="sm" icon="arrow-up-right"
    onClick={() => {onClose();window.__msgNav && window.__msgNav({ route: 'p-task', pid: item.pid, pname: item.projName });}}>回项目现场</Button>
    }
    footer={active ?
    <div className="rf-adv">
          <span className="rf-adv-hint">产出回传后进入项目验收，结果会回到「通知与消息」。</span>
          <Button variant="primary" size="sm" icon="send" disabled={!note.trim()}
      onClick={() => onDeliver(item, note.trim())}>提交产出</Button>
        </div> : null}>

      {/* ① 单据现状 */}
      <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="map-pin" size={13} />单据现状</div>
        <div className="me-rq-now">
          <span className="me-rq-pill" style={{ color: st.c, background: st.bg }}>{st.label}</span>
          {typeof item.progress === 'number' &&
          <span className="me-claim-prog"><span className="bar"><span style={{ width: item.progress + '%' }} /></span><span className="mono">{item.progress}%</span></span>}
          {item.dl && item.dl !== '—' && <span className="me-claim-dl"><Icon name="flag" size={11} color="var(--text-400)" />截止 {item.dl}</span>}
        </div>
        {item.direct && <div className="rf-cl-hint" style={{ marginTop: 8 }}><Icon name="zap" size={13} color="var(--warning)" />直通需求：原文打包、未经定性，验收以提出人确认为准。</div>}
      </div>

      {/* ② 单据信息：项目事务池的六段说明书原封不动拉过来 */}
      <div className="rf-dw-sec">
        <div className="rf-dw-h"><Icon name="clipboard-list" size={13} />单据信息
          <span className="rf-dw-h-x">与项目事务池同一份，非摘要</span></div>
        <div className="rf-cl-form">
          {rows.map(([label, v]) =>
          <div className="rf-cl-row" key={label}>
              <span className="k">{label}</span>
              <span className="v">{v}</span>
            </div>
          )}
          {rows.length === 0 && <div className="rf-cl-row"><span className="k">说明</span><span className="v">{item.desc || '—'}</span></div>}
        </div>
      </div>

      {/* ③ 产出回传：处理动作就在这里完成，不用去项目页 */}
      {active &&
      <div className="rf-dw-sec">
          <div className="rf-dw-h"><Icon name="message-square-reply" size={13} />产出回传</div>
          <div className="rf-fld">
            <textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)}
          placeholder="写下你的产出或结论：做了什么、结果在哪（链接 / 文档名）、有什么需要项目侧注意的。" />
          </div>
          <div className="me-dlv-hint"><Icon name="paperclip" size={12} color="var(--text-400)" />附件拖到此处或粘贴链接（演示略）</div>
        </div>}
    </Drawer>);

}

function MeClaims({ onNavigate }) {
  const [f, setF] = React.useState('active'); // active | all
  const [patches, setPatches] = React.useState({});
  const [open, setOpen] = React.useState(null); // 处理抽屉里的单据 id
  const [toast, setToast] = React.useState(null);
  React.useEffect(() => {refreshIcons();});
  const all = meClaims().map((t) => patches[t.id] ? { ...t, ...patches[t.id] } : t);
  const list = f === 'active' ? meClaimsActive(all) : all;
  const cur = open && all.find((t) => t.id === open) || null;
  const SM = window.TP_STATUS_META || {};

  /* 产出回传：单据转入验收（checking），项目侧走验收流程；个人侧本单不再等你动手 */
  const deliver = (item, note) => {
    setPatches((p) => ({ ...p, [item.id]: { status: SM.checking ? 'checking' : 'done', progress: 100, myNote: note } }));
    setOpen(null);
    setToast({ msg: '产出已回传，进入项目验收；结果会回到「通知与消息」' });
  };

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: '个人工作台' }, { label: '我承接的单据' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="square-check-big" size={22} color="var(--blue-primary)" /></span>
          <div><h1 className="t-h1">我承接的单据</h1></div>
        </div>
        <div className="page-head-right">
          <div className="seg rf-seg">
            <button className={`seg-btn${f === 'active' ? ' on' : ''}`} onClick={() => setF('active')}>在手 {meClaimsActive(all).length}</button>
            <button className={`seg-btn${f === 'all' ? ' on' : ''}`} onClick={() => setF('all')}>全部 {all.length}</button>
          </div>
        </div>
      </div>

      {list.length === 0 ?
      <EmptyState glyph="square-check-big" title="没有在手单据" desc="你在任何项目认领 / 被派的事务会自动流到这里。" /> :
      <div className="me-claims">
          {list.map((t) => {
          const st = SM[t.status] || { label: t.status, c: 'var(--text-500)', bg: 'var(--neutral-bg)', icon: 'circle' };
          const active = !['done', 'failed', 'terminated'].includes(t.status);
          return (
            <div className="me-claim" key={t.id}>
                <div className="me-claim-top">
                  <span className="me-claim-proj"><Icon name="box" size={11} color="var(--text-400)" />{t.projName}</span>
                  <span className="mono me-claim-id">{t.id}</span>
                  {t.direct && <span className="rf-flag" data-k="ov" style={{ background: 'var(--warning-bg)', color: 'var(--warning)' }}><Icon name="zap" size={10} />直通需求</span>}
                  <span className="me-claim-st" style={{ color: st.c, background: st.bg }}><Icon name={st.icon} size={11} />{st.label}</span>
                </div>
                <div className="me-claim-t">{t.title}</div>
                {t.desc && <div className="me-claim-d">{t.desc}</div>}
                {t.myNote && <div className="me-claim-d" style={{ color: 'var(--success)' }}>已回传：{t.myNote}</div>}
                <div className="me-claim-foot">
                  {typeof t.progress === 'number' &&
                <span className="me-claim-prog"><span className="bar"><span style={{ width: t.progress + '%' }} /></span><span className="mono">{t.progress}%</span></span>}
                  {t.dl && t.dl !== '—' && <span className="me-claim-dl"><Icon name="flag" size={11} color="var(--text-400)" />{t.dl}</span>}
                  {/* 就地处理：打开处理抽屉（单据信息 + 产出回传），不跳项目页 */}
                  <Button variant={active ? 'primary' : 'secondary'} size="sm" icon={active ? 'square-pen' : 'eye'}
                onClick={() => setOpen(t.id)}>{active ? '去处理' : '查看'}</Button>
                </div>
              </div>);

        })}
        </div>}

      <MeClaimDrawer item={cur} onClose={() => setOpen(null)} onDeliver={deliver} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>);

}

/* ============================================================
   me-inbox · 通知与消息（与顶栏消息中心同一数据源，整页呈现）
   ============================================================ */
function MeInbox({ onNavigate }) {
  const [, setTick] = React.useState(0);
  const [type, setType] = React.useState('all');
  React.useEffect(() => {refreshIcons();});
  const NT = window.NOTIF_TYPE || {};
  const all = window.getNotifs ? getNotifs() : [];
  const types = [...new Set(all.map((n) => n.type))];
  const list = all.filter((n) => type === 'all' || n.type === type);

  const open = (n) => {
    if (!n.read && window.markNotifRead) {markNotifRead(n.id);setTick((t) => t + 1);}
    if (n.nav && window.__msgNav) window.__msgNav(n.nav);
  };

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: '个人工作台' }, { label: '通知与消息' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="bell" size={22} color="var(--blue-primary)" /></span>
          <div><h1 className="t-h1">通知与消息</h1></div>
        </div>
        <div className="page-head-right">
          {window.notifUnread && notifUnread() > 0 && window.markNotifsRead &&
          <Button variant="secondary" size="sm" icon="check-check" onClick={() => {markNotifsRead();setTick((t) => t + 1);}}>全部已读</Button>}
        </div>
      </div>

      {/* 类型筛选：按身份派发的消息类型不同，筛选项由实际收到的消息推出 */}
      <div className="rf-sbar" style={{ marginBottom: 14 }}>
        <button className="rf-sbar-i" data-on={type === 'all'} onClick={() => setType('all')}>全部<b className="mono">{all.length}</b></button>
        {types.map((t) =>
        <button className="rf-sbar-i" key={t} data-on={type === t} onClick={() => setType(type === t ? 'all' : t)}>
            <span className="d" style={{ background: (NT[t] || {}).c || 'var(--text-400)' }} />{(NT[t] || {}).label || t}
            <b className="mono">{all.filter((n) => n.type === t).length}</b>
          </button>
        )}
      </div>

      {list.length === 0 ?
      <EmptyState glyph="bell" title="没有消息" desc="AI 的回问、卡点提醒、验收通知都会派发到这里。" /> :
      <div className="me-inbox">
          {list.map((n) => {
          const nt = NT[n.type] || { label: n.type, icon: 'bell', c: 'var(--text-500)', bg: 'var(--neutral-bg)' };
          return (
            <button className="me-msg" key={n.id} data-unread={!n.read} onClick={() => open(n)}>
                <span className="me-msg-ico" style={{ background: nt.bg }}><Icon name={nt.icon || 'bell'} size={13} color={nt.c} /></span>
                <span className="me-msg-main">
                  <span className="me-msg-h">{nt.label}<em> · {n.module}</em>{!n.read && <span className="me-msg-dot" />}</span>
                  <span className="me-msg-x">{n.text}</span>
                  <span className="me-msg-meta">{n.when} · 致 {n.to}</span>
                </span>
                {n.nav && <span className="me-msg-go"><Icon name="arrow-right" size={13} color="var(--blue-primary)" />{n.nav.label || '去处理'}</span>}
              </button>);

        })}
        </div>}
    </div>);

}

Object.assign(window, { MeHome, MeReqs, MeClaims, MeInbox, meClaims, meUser });
