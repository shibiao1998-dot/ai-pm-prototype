/* ============================================================
   页面 4.2 · 卡点处置（DS-05 · 项目专属 · 路由 p-kapian）
   ------------------------------------------------------------
   作用：逐环对抗审核连续到第 3 轮仍未通过 → 经 awaiting-human(gate_kind='review_kapian')
         暂停升级，由管理者人工拍板的「唯一处置面板」。本页只做处置；审核往返的编辑在
         p-review（DS-04），本页仅复用其往返样式做只读历史回溯。

   【页面契约】
   ① 上游入口与 payload：
      · DS-03 介入工作台 awaiting 队列点入（gate_kind='review_kapian'）→ onNavigate('p-kapian', { nodeId, gate_id })
      · DS-04 逐环审核第 3 轮卡点升级信号点入 → onNavigate('p-kapian', { nodeId })
      被处置对象 = 规划级要素（理想化/中短期/阶段/周）；事务不审、不入本页。
   ② 下游跳转与 payload：
      · confirm 拍板 → 经 resume 通道回传（POST /resume），图以同 thread 续跑，要素回正常流转重新提交逐环审核。
      · 关联链路点回 p-review 对应节点；成本依赖类关联仅只读、本系统不设大额成本闸门。
   ③ 页内数据流主链路：
      nodeId → NODE_MAP 取节点 → buildReview(node) 取 canon ReviewElement（doc/rounds/issues 三件套）
             + buildRecord(node).kapian 取卡点摘要（AI 尝试/统计/关联/AI 建议）
      → 处置三态机 kpDisposeReduce：paused →(arm 动作) armed →(confirm 经 resume) resuming →(acked) resolved
      → resolved 写 append-only 留痕 + 经 awaiting-human 通道回传续跑。
   ④ 后端契约点清单：
      ⚠ BE-04a：SSE awaiting-human payload={gate_id,node,gate_kind:'review_kapian',prompt_payload}（收态·入队暂停）
      ⚠ BE-04b：POST /api/pipeline-runs/{run_id}/resume body={gate_id,decision,payload?}（回传·同 thread 续跑）
      ⚠ BE-16 ：GET /api/review/{node_id}/rounds → ReviewRound[]（往返历史，复用 DS-04）
      ⚠ BE-17 ：append-only 留痕写入（任一处置都落痕，项目负责人与 AI 可见）
   ------------------------------------------------------------
   不变量：仅第 3 轮触发卡点；AI 不直接落地、须经管理者 interrupt 拍板；审核两态 pass/fail；
           被审 = 规划级要素（事务不审）。
   依赖：复用 pages_b4.jsx 的 SEV / buildReview / buildRecord；pages_bx_awaiting.jsx 的
         RUN_TRANSITIONS / runReduce（回传底座）；NODE_MAP / NODE_LEVEL。
   ============================================================ */

/* ============================================================
   ★ canon · 数据模型（DS-05；ReviewRound / ReviewIssue 复用 DS-04 枚举，照用勿改）
   ------------------------------------------------------------
   @typedef {Object} GoalNode         被卡的规划级要素（目标树节点）
     @property {string} id            节点 id
     @property {string} title         要素标题
     @property {('ideal'|'mid'|'phase')} level  层级（事务 task 不入本页；周计划层已移除）
     @property {string} version_label 版本上下文标签（如「中短期 V1.0」）
     @property {string} ai            起草方 AI 专才名

   @typedef {Object} ReviewIssue      审核问题三件套（复用 DS-04）
     @property {('blocker'|'major'|'minor')} severity 严重度（阻断/主要/次要）
     @property {string} location      锚文档行（指向被审稿件 DocLine.anchor）
     @property {string} fix_direction 修订方向（审核方只给方向、不改稿）

   @typedef {Object} ReviewRound      单轮审核往返（复用 DS-04；最多 3 轮）
     @property {number} round_no            轮次 1..3
     @property {('pass'|'fail')} verdict    审核判决（两态）
     @property {boolean} kapian_triggered   仅 round_no=3 且 fail 时 true
     @property {string} reviewed_at         裁决时间
     @property {ReviewIssue[]} issues       本轮 issue 三件套
     @property {{by:string,at:string,note:string}} [revision] 起草方修订回应

   @typedef {('direction'|'pass'|'reject')} DisposeAction 处置动作
     direction 给出修改方向(需理由) / pass 放行 / reject 驳回返工(需理由)

   @typedef {('paused'|'armed'|'resuming'|'resolved')} DisposeState 处置三态机（+ 回传过渡态）
     paused 暂停待处置 / armed 已选动作待确认 / resuming 经 resume 回传中 / resolved 已拍板回传
   ============================================================ */

const KP_SEV = window.SEV;
const KP_MAP = window.NODE_MAP;
const KP_NL = window.NODE_LEVEL;

/* GoalNode.version_label —— 版本上下文（canon mock；真实由目标树父链派生）。⚠后端契约: GET /api/goal/{node_id} → {version_label} */
const KP_VERSION_LABEL = {
  'phase-a1': '中短期 V1.0',
};
const versionLabelOf = (node) => KP_VERSION_LABEL[node.id] || '中短期 V1.0';

/* ---------- 处置三态机（显式 transition map + 纯函数 reducer） ----------
   paused --arm(动作)--> armed --confirm--> resuming --acked--> resolved
   armed --cancel--> paused
   resuming/resolved 阶段复用 awaiting 回传底座（RUN_TRANSITIONS: awaiting→resuming→running）。 */
const KP_DISPOSE_TRANSITIONS = {
  paused:   { arm: 'armed' },
  armed:    { confirm: 'resuming', cancel: 'paused' },
  resuming: { acked: 'resolved' },
  resolved: {},
};
function kpDisposeReduce(state, action) {
  return (KP_DISPOSE_TRANSITIONS[state] || {})[action] || state;
}

/* 处置动作枚举（canon 固定）。needReason=true 的动作进入 armed 后须填理由方可 confirm。 */
const KP_ACTIONS = [
  { k: 'direction', label: '给出修改方向', variant: 'primary',   icon: 'compass', needReason: true,
    desc: '退回起草方按方向修订', tone: 'var(--blue-primary)', toneBg: 'var(--blue-tint)',
    reasonLabel: '修改方向 / 处置意见',
    reasonHint: '例如：放行主用路况源采购，并要求补充高峰时段连续 3 日压测后，按同 thread 重新提交逐环审核…',
    done: '已给出修改方向 · 卡点退回起草方按方向修订' },
  { k: 'pass', label: '放行', variant: 'secondary', icon: 'check', needReason: false,
    desc: '解除卡点 · 要素回正常流转', tone: 'var(--success)', toneBg: 'var(--success-bg)',
    done: '已放行 · 卡点解除，要素回到正常流转' },
  { k: 'reject', label: '驳回返工', variant: 'danger', icon: 'undo-2', needReason: true,
    desc: '退回编写阶段重做', tone: 'var(--danger)', toneBg: 'var(--danger-bg)',
    reasonLabel: '驳回理由',
    reasonHint: '请说明驳回返工的具体理由，将随处置写入留痕…',
    done: '已驳回返工 · 要素退回编写阶段重做' },
];

/* ============================================================
   KpRoundItem —— 审核往返历史单项（只读回溯，复用 DS-04 往返样式 + canon issue 三件套）。
   verdict 两态 pass/fail；末轮（第 3 轮）若 kapian_triggered，卡片下挂升级信号块。
   ============================================================ */
function KpRoundItem({ round, idx, total, docMap, defaultOpen, onGoReview }) {
  const [open, setOpen] = React.useState(defaultOpen);
  const v = round.verdict;                              // canon 两态：pass | fail
  const vTxt = v === 'pass' ? '通过' : '未通过';
  const vIco = v === 'pass' ? 'check' : 'x';
  const isLast = idx === total - 1;
  return (
    <div className="lr-round">
      <span className="lr-round-dot" data-r={v} />
      <div className="lr-round-card" style={isLast && round.kapian_triggered ? { borderColor: '#F2DDB6' } : null}>
        <button className="lr-round-bar" onClick={() => setOpen(o => !o)}>
          <span className="lr-round-no">第 {round.round_no} / 3 轮</span>
          <span className="lr-round-verdict" data-r={v}><Icon name={vIco} size={12} color="currentColor" />{vTxt}</span>
          {round.issues && round.issues.length > 0 && <span className="t-micro" style={{ color: 'var(--text-500)' }}>{round.issues.length} 项 issue</span>}
          <span className="lr-round-meta"><span className="mono">{round.reviewed_at}</span><Icon name="chevron-right" size={15} color="var(--text-400)" className="lr-round-chev" data-open={open} /></span>
        </button>
        {open && (
          <div className="lr-round-body">
            <div className="lr-round-side"><span className="av aud">审</span>{round.reviewer_role_id} · 审核意见（只判决不改稿）</div>
            <ul className="rv-issues">
              {round.issues.map((is, k) => {
                const sv = KP_SEV[is.severity];
                return (
                  <li className="rv-issue" key={k}>
                    <span className="rv-issue-sev" style={{ color: sv.c, background: sv.bg }}>{sv.label}</span>
                    <div className="rv-issue-main">
                      <div className="rv-issue-fix">{is.fix_direction}</div>
                      <div className="rv-issue-foot">
                        <span className="rv-issue-loc" style={{ background: 'var(--neutral-bg)', color: 'var(--text-500)', cursor: 'default' }}>
                          <Icon name="map-pin" size={11} color="var(--text-400)" />定位稿件 <span className="mono">{is.location}</span>
                        </span>
                        {docMap[is.location] && <span className="rv-issue-dim">{docMap[is.location]}</span>}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            {round.revision && (
              <>
                <div className="lr-round-side" style={{ marginTop: 14 }}><span className="av wri">起</span>{round.revision.by} · 修订回应</div>
                <div className="lr-revision" style={{ marginLeft: 0 }}>
                  <div className="lr-revision-note">{round.revision.note}</div>
                  <div className="lr-revision-meta">已修订并重新提交 · <span className="mono">{round.revision.at}</span></div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* 第 3 轮触发卡点 —— 升级信号块（仅信号，往返编辑在 p-review） */}
      {isLast && round.kapian_triggered && (
        <div className="rv-kapian" style={{ marginLeft: 0, marginTop: 12 }}>
          <div className="rv-kapian-top">
            <span className="rv-kapian-ico"><Icon name="alert-triangle" size={18} color="var(--warning)" /></span>
            <div className="rv-kapian-main">
              <div className="rv-kapian-h">第 3 轮未通过 · 往返已耗尽 <span className="rv-kapian-tag mono">kapian_triggered</span></div>
              <div className="rv-kapian-b">连续 3 轮逐环对抗审核仍未通过，AI 在现有条件下无法自行解决 —— 经 awaiting-human（gate_kind=review_kapian）暂停升级，等待管理者在右侧面板拍板处置。</div>
            </div>
          </div>
          <Button variant="text" size="sm" icon="arrow-up-right" onClick={onGoReview}>回看逐环审核往返（p-review）</Button>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   KapianDisposal —— 卡点处置页主体（DS-05 canon）
   ------------------------------------------------------------
   demo  : filled 有卡点 | empty 无卡点空态（演示切换）
   stage : 处置三态机 paused → armed → resuming → resolved
   action: 当前选中的处置动作（armed 后驱动按钮/理由区）
   reason: 理由文本（needReason 动作必填）
   live  : 加载约 2s 后滑入「新卡点」实时脉冲条
   ============================================================ */
function KapianDisposal({ nodeId, onNavigate }) {
  const [demo, setDemo] = React.useState('filled');
  const [stage, setStage] = React.useState('paused');
  const [action, setAction] = React.useState(null);   // 当前选中动作 k
  const [reason, setReason] = React.useState('');
  const [live, setLive] = React.useState(false);       // 实时新卡点条
  const [toast, setToast] = React.useState(null);

  // 仅当传入节点确为规划级（非事务）卡点要素时尊重；否则回落到 canon 演示卡点 phase-a1。
  const incoming = nodeId && KP_MAP[nodeId];
  const id = (incoming && incoming.status === 'kapian' && incoming.level !== 'task') ? nodeId : 'phase-a1';
  const node = KP_MAP[id] || KP_MAP['phase-a1'];
  const lvl = KP_NL[node.level] || { label: '关键要素', icon: 'file-text' };
  const p = window.PROJECT_META || { name: '智能履约调度中台', pid: 'PRJ-2026-0137' };

  /* canon 数据：往返历史（含 issue 三件套）取自 DS-04 buildReview；卡点摘要取自 buildRecord.kapian。 */
  const review = React.useMemo(() => window.buildReview(node), [node.id]);
  // ⚠后端契约: GET /api/review/{node_id}/rounds → ReviewRound[]
  const rec = React.useMemo(() => window.buildRecord(node), [node.id]);
  const kp = rec.kapian;
  const docMap = React.useMemo(() => {
    const m = {};
    (review.doc || []).forEach(l => { m[l.anchor] = l.text; });
    return m;
  }, [review]);

  /* 往返历史（最多 3 轮）：末轮在卡点语境下即「第 3 轮未通过」，coerce verdict=fail + kapian_triggered=true。 */
  const rounds = React.useMemo(() => {
    const rs = (review.rounds || []).slice(0, 3);
    return rs.map((r, i) => {
      const isLast = i === rs.length - 1;
      return isLast
        ? { ...r, verdict: 'fail', kapian_triggered: true, reviewer_role_id: r.reviewer_role_id || 'AI · 独立审核' }
        : { ...r, verdict: r.verdict || 'fail', reviewer_role_id: r.reviewer_role_id || 'AI · 独立审核' };
    });
  }, [review]);
  const lastRound = rounds[rounds.length - 1] || { issues: [] };

  /* 切换演示 / 切换节点：复位三态机与实时脉冲。 */
  React.useEffect(() => { setStage('paused'); setAction(null); setReason(''); }, [nodeId, demo]);
  React.useEffect(() => {
    setLive(false);
    if (demo !== 'filled') return;
    const t = setTimeout(() => setLive(true), 2000);   // 实时脉冲：~2s 后滑入新卡点
    return () => clearTimeout(t);
  }, [demo, nodeId]);

  const cur = KP_ACTIONS.find(a => a.k === action);
  const canConfirm = cur && (!cur.needReason || reason.trim());

  /* arm —— 选中某动作进入 armed（二步确认第一步）。 */
  const arm = (k) => { setAction(k); setStage(kpDisposeReduce('paused', 'arm')); };
  /* cancel —— 退回 paused。 */
  const cancelArm = () => { setStage(kpDisposeReduce('armed', 'cancel')); setAction(null); setReason(''); };
  /* confirm —— 确认处置：经 resume 回传（resuming），回灌 ack 后 resolved + 写留痕。 */
  const confirm = () => {
    if (!canConfirm) return;
    setStage(kpDisposeReduce('armed', 'confirm'));     // → resuming
    // ⚠后端契约: POST /api/pipeline-runs/{run_id}/resume body={gate_id, decision:action, payload:{reason}}
    setTimeout(() => {
      setStage(prev => kpDisposeReduce('resuming', 'acked'));   // → resolved
      setToast({ msg: '已写入留痕', action: '查看留痕', onAction: () => { setToast(null); onNavigate && onNavigate('trace'); } });
    }, 1300);
  };

  const StateToggle = (
    <div className="seg">
      {[['filled', '有卡点'], ['empty', '无卡点']].map(([v, l]) => (
        <button key={v} className="seg-btn" data-on={demo === v} onClick={() => setDemo(v)}>{l}</button>
      ))}
    </div>
  );

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[
        { label: '智能物流项目集' },
        { label: '履约调度母项目' },
        { label: p.name },
        { label: '目标树', route: 'p-tree' },
        { label: '卡点处置' },
      ]} />

      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico" style={{ background: 'var(--warning-bg)' }}><Icon name="alert-triangle" size={22} color="var(--warning)" /></span>
          <div><h1 className="t-h1">卡点处置</h1></div>
        </div>
        <div className="page-head-right">
          <span className="t-micro" style={{ color: 'var(--text-400)' }}>演示状态</span>
          {StateToggle}
          <FeedbackEntry context={{ scene: '卡点处置', did: `「${node.title}」连续 3 轮审核未通过、已升级管理者处置`, ask: '卡点根因判断、处置动作或回传续跑逻辑' }} onClick={() => {}} />
        </div>
      </div>

      {demo === 'empty' ? (
        <Card className="kp-empty">
          <EmptyState
            glyph="shield-check"
            title="该项目当前无卡点"
            desc="所有关键要素的「编写 → 审核 → 展示」均在正常流转，逐环对抗审核均在 AI 可解决范围内（≤2 轮收敛），无需管理者介入。"
            action={<span className="pill" style={{ background: 'var(--success-bg)', color: 'var(--success)' }}><span className="dot" style={{ background: 'var(--success)' }} />逐环把关 · 运行顺畅</span>}
          />
        </Card>
      ) : (
        <>
          {/* 等待管理者拍板 · awaiting-human 暂停态状态条 */}
          <div className="kp-await">
            <span className="kp-await-dot" />
            <div className="kp-await-main">
              <div className="kp-await-t">等待管理者拍板<span className="kp-await-tag">awaiting-human</span></div>
              <div className="kp-await-s">该卡点已暂停在审核闸门，等待你的处置后续跑。处置经 resume 通道回传后，图将以同 thread 续跑。</div>
            </div>
            <span className="kp-await-gate"><Icon name="pause" size={13} color="var(--warning)" />gate_kind <span className="mono">review_kapian</span></span>
          </div>

          {/* 实时脉冲：~2s 后滑入的新卡点提示 */}
          {live && (
            <div className="kp-livebar">
              <span className="kp-livebar-ico"><Icon name="bell-ring" size={17} color="var(--ai)" /></span>
              <div className="kp-livebar-main">
                <div className="kp-livebar-t">实时 · 新增 1 个待处置卡点</div>
                <div className="kp-livebar-s">「算力成本优化」第 3 轮审核未通过，已升级人审。可在介入工作台查看全部队列。</div>
              </div>
              <Button variant="text" size="sm" icon="arrow-up-right" onClick={() => onNavigate && onNavigate('awaiting')}>去队列</Button>
              <button className="kp-livebar-close" onClick={() => setLive(false)} aria-label="关闭"><Icon name="x" size={15} color="var(--text-400)" /></button>
            </div>
          )}

          <div className="kp-layout">
            {/* 左主栏 */}
            <div className="kp-main">
              {/* ① 卡点详情卡 */}
              <div className="kp-detail">
                <div className="kp-detail-top">
                  <span className="kp-detail-ico"><Icon name="alert-triangle" size={24} color="var(--warning)" /></span>
                  <div className="kp-detail-main">
                    <span className="kp-detail-eyebrow"><Icon name="alert-triangle" size={12} color="var(--warning)" />卡点 · 第 3 轮审核未通过 · 待管理者处置</span>
                    <div className="kp-detail-title">{node.title}</div>
                    <div className="kp-detail-tags">
                      <span className="kp-chip"><Icon name={lvl.icon} size={13} color="var(--text-500)" />{versionLabelOf(node)}</span>
                      <span className="kp-chip warn"><Icon name="shield-x" size={13} color="var(--warning)" />卡在审核环</span>
                      <span className="kp-chip"><Icon name="repeat" size={13} color="var(--text-500)" />已往返 <span className="mono">{kp.rounds}</span> 轮</span>
                      <span className="kp-chip"><Icon name="bot" size={13} color="var(--ai)" />起草 {node.ai}</span>
                    </div>
                  </div>
                </div>

                <div className="kp-detail-divider" />

                <div className="kp-sec-label"><Icon name="list-x" size={14} color="var(--text-400)" />无法解决的具体问题（第 3 轮 issue）</div>
                <ul className="kp-problems rv-issues">
                  {lastRound.issues.map((is, i) => {
                    const sv = KP_SEV[is.severity];
                    return (
                      <li className="rv-issue" key={i}>
                        <span className="rv-issue-sev" style={{ color: sv.c, background: sv.bg }}>{sv.label}</span>
                        <div className="rv-issue-main">
                          <div className="rv-issue-fix">{is.fix_direction}</div>
                          <div className="rv-issue-foot">
                            <span className="rv-issue-loc"><Icon name="map-pin" size={11} color="var(--text-400)" />定位稿件 <span className="mono">{is.location}</span></span>
                            {docMap[is.location] && <span className="rv-issue-dim">{docMap[is.location]}</span>}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="kp-sec-label" style={{ marginTop: 22 }}><Icon name="sparkles" size={14} color="var(--ai)" />AI 尝试摘要</div>
                <div className="kp-attempt">
                  <div className="kp-attempt-head"><Icon name="bot" size={15} color="var(--ai)" />独立审核与起草方已往返 {kp.rounds} 轮</div>
                  <div className="kp-attempt-body">{kp.attempt}</div>
                  <div className="kp-attempt-stats">
                    {kp.stats.map((s, i) => (
                      <div className="kp-attempt-stat" key={i}>
                        <div className="kp-attempt-stat-v">{s.v}</div>
                        <div className="kp-attempt-stat-k">{s.k}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* ② 审核往返历史时间线（复用 DS-04 往返样式 · 只读回溯） */}
              <div className="kp-history">
                <div className="kp-history-head">
                  <Icon name="history" size={17} color="var(--text-500)" />
                  <span className="t">审核往返历史</span>
                  <span className="cnt">连续未通过 · <span className="mono">{rounds.length}</span> 轮</span>
                </div>
                <div className="lr-rounds">
                  {rounds.map((rd, i) => (
                    <KpRoundItem key={i} round={rd} idx={i} total={rounds.length} docMap={docMap}
                      defaultOpen={i === rounds.length - 1}
                      onGoReview={() => onNavigate && onNavigate('p-review', { nodeId: node.id })} />
                  ))}
                </div>
              </div>

              {/* ③ 关联链路 */}
              <div className="kp-history">
                <div className="kp-history-head">
                  <Icon name="link" size={17} color="var(--text-500)" />
                  <span className="t">关联链路</span>
                  <span className="cnt">关联成本依赖仅只读 · 节点可点跳回审核</span>
                </div>
                <div className="kp-links">
                  {kp.links.map((l, i) => {
                    // 仅命中目标树「规划级」节点的关联可跳回 p-review；成本依赖等事务级（如 task-1）只读，本系统不设大额成本闸门、事务不审。
                    const node = KP_MAP[l.id];
                    const jumpable = !!node && node.level !== 'task';
                    // 去掉源数据（pages_b4.jsx）里「待大额成本审批」这类暗示可拍板的文案。
                    const text = (l.v || '').replace(/（待大额成本审批）/g, '').replace(/（已触发成本审批）/g, '');
                    if (!jumpable) {
                      return (
                        <div className="kp-link is-static" key={i}>
                          <span className="kp-link-ico" style={{ background: 'var(--blue-tint)' }}><Icon name={l.icon} size={16} color="var(--blue-primary)" /></span>
                          <span className="kp-link-main">
                            <span className="kp-link-k">{l.k}</span>
                            <span className="kp-link-v">{text}</span>
                          </span>
                          <span className="kp-link-ro"><Icon name="lock" size={12} color="var(--text-400)" />只读</span>
                        </div>
                      );
                    }
                    return (
                      <button className="kp-link" key={i} onClick={() => onNavigate && onNavigate('p-review', { nodeId: l.id })}>
                        <span className="kp-link-ico" style={{ background: 'var(--blue-tint)' }}><Icon name={l.icon} size={16} color="var(--blue-primary)" /></span>
                        <span className="kp-link-main">
                          <span className="kp-link-k">{l.k}</span>
                          <span className="kp-link-v">{text}</span>
                        </span>
                        <Icon name="arrow-up-right" size={16} color="var(--text-400)" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 右辅栏 · 管理者处置面板（sticky · 三态机） */}
            <aside className={`kp-dispose${stage === 'armed' ? ' is-armed' : ''}`}>
              <div className="kp-dispose-head">
                <Icon name="gavel" size={17} color="var(--blue-primary)" />
                <span className="t">{stage === 'resolved' ? '处置完成' : stage === 'resuming' ? '回传中' : '管理者处置'}</span>
                {stage === 'paused' && <span className="badge" data-s="paused">暂停待处置</span>}
                {stage === 'armed' && <span className="badge" data-s="armed">待确认</span>}
              </div>

              {/* —— 已拍板回传态 —— */}
              {stage === 'resolved' ? (
                <div className="kp-resolved">
                  <span className="kp-resolved-ico"><Icon name="circle-check" size={28} color="var(--success)" /></span>
                  <div className="kp-resolved-t">卡点已解除 · 处置已回传</div>
                  <div className="kp-resolved-s">处置已写入留痕并经 awaiting-human 通道回传，图将以同 thread 续跑、要素回到正常流转重新提交逐环审核。</div>
                  <div className="kp-resolved-flow">awaiting <Icon name="chevron-right" size={11} color="var(--border-300)" /> resuming <Icon name="chevron-right" size={11} color="var(--border-300)" /> <b>running</b></div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                    <Button variant="secondary" size="sm" icon="git-fork" onClick={() => onNavigate && onNavigate('p-tree')}>返回目标树</Button>
                    <Button variant="text" size="sm" onClick={() => { setStage('paused'); setAction(null); setReason(''); }}>撤销演示</Button>
                  </div>
                </div>

              /* —— 回传中（resuming） —— */
              ) : stage === 'resuming' ? (
                <div className="kp-resuming">
                  <span className="kp-resuming-ico"><span className="kp-resuming-spin" /></span>
                  <div className="kp-resuming-t">正在经 resume 通道回传…</div>
                  <div className="kp-resuming-s">处置正写入留痕并回灌图（POST /resume），完成后以同 thread 续跑。</div>
                  <div className="kp-resuming-flow">awaiting <Icon name="chevron-right" size={11} color="var(--border-300)" /> <b>resuming</b> <Icon name="chevron-right" size={11} color="var(--border-300)" /> running</div>
                </div>

              /* —— 暂停待处置 / armed —— */
              ) : (
                <div className="kp-dispose-body">
                  <div className="kp-ai">
                    <div className="kp-ai-head"><Icon name="sparkles" size={14} color="var(--ai)" />AI 建议</div>
                    <div className="kp-ai-body">{kp.ai}</div>
                  </div>

                  {stage === 'paused' && (
                    <>
                      <div className="kp-action-label">选择处置动作</div>
                      <div style={{ display: 'flex', flexDirection: 'column', marginBottom: 14 }}>
                        {KP_ACTIONS.map(a => (
                          <button className="kp-actionrow" key={a.k} onClick={() => arm(a.k)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left', width: '100%' }}>
                            <span className="kp-actionrow-ico" style={{ background: a.toneBg }}><Icon name={a.icon} size={15} color={a.tone} /></span>
                            <span className="kp-actionrow-main">
                              <span className="kp-actionrow-t">{a.label}</span>
                              <span className="kp-actionrow-s">{a.desc}</span>
                            </span>
                            {a.needReason && <span className="kp-actionrow-need">需理由</span>}
                            <Icon name="chevron-right" size={15} color="var(--text-400)" />
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  {stage === 'armed' && cur && (
                    <>
                      <div className="kp-action-label">确认处置动作</div>
                      <div className="kp-actionrow" style={{ borderBottom: 'none', marginBottom: cur.needReason ? 4 : 12 }}>
                        <span className="kp-actionrow-ico" style={{ background: cur.toneBg }}><Icon name={cur.icon} size={15} color={cur.tone} /></span>
                        <span className="kp-actionrow-main">
                          <span className="kp-actionrow-t">{cur.label}</span>
                          <span className="kp-actionrow-s">{cur.desc}</span>
                        </span>
                      </div>

                      {cur.needReason && (
                        <div className="kp-reason">
                          <div className="kp-action-label">{cur.reasonLabel}<span style={{ color: 'var(--danger)' }}> *</span></div>
                          <textarea value={reason} onChange={e => setReason(e.target.value)} autoFocus placeholder={cur.reasonHint} />
                        </div>
                      )}

                      <div className="kp-actions">
                        <Button variant={cur.variant} icon="gavel" disabled={!canConfirm} onClick={confirm}>确认处置</Button>
                        <Button variant="text" onClick={cancelArm}>取消 · 重选动作</Button>
                      </div>
                    </>
                  )}

                  <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--divider)', display: 'flex', alignItems: 'flex-start', gap: 7 }}>
                    <Icon name="history" size={13} color="var(--text-400)" />
                    <span className="t-micro" style={{ color: 'var(--text-400)', lineHeight: '17px' }}>任一处置都会写入 append-only 留痕，项目负责人与 AI 可见。</span>
                  </div>
                </div>
              )}
            </aside>
          </div>
        </>
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

Object.assign(window, { KapianDisposal, kpDisposeReduce, KP_DISPOSE_TRANSITIONS, KP_ACTIONS });
