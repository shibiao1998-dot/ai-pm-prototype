/* ============================================================
   逐环审核 · 全量审核台账（pages_b4_review.jsx）· 路由 p-review
   ------------------------------------------------------------
   定位：对抗性审核的「观察台账」——审核全程 AI 自主运行（起草 Agent ↔ 独立审核 Agent），
     人在本页【没有任何操作】，只看记录：
       · 列表 = 每一项要素的审核情况（五维结果 / 往返轮次 / 最终结论 / 时间）；
       · 点行 → 右侧抽屉：五维逐项结论 + 每一轮往返（issue / 修订回应）+ 终局；
       · 第 3 轮仍未通过 → 系统自动停止往返、报卡点，转管理工作台（介入工作台）人工处置。
   输入输出：props { nodeId? 初始聚焦节点（自动开抽屉）, onNavigate }。
   上游：目标树节点「进入逐环审核」/ 卡点页 rel 链 → onNavigate('p-review', { nodeId })。
   下游：卡点记录 → p-kapian 卡点处置（项目内详情）；队列同步在管理工作台 · 介入工作台。
   数据：pages_b4_review_data.jsx（buildReviewLedger / RVL_DIMS / RVL_STATE / rvlCounts）。
   ⚠后端契约：列表 GET /api/projects/{pid}/reviews；本页无任何写接口（纯观察）。
   ============================================================ */

/* 五维结果状态 → 视觉（台账圆点 / 抽屉行共用） */
const RVL_DIM_STATUS = {
  ok:      { icon: 'check',          c: 'var(--success)',  bg: 'var(--success-bg)', t: '通过' },
  issue:   { icon: 'alert-triangle', c: 'var(--warning)',  bg: 'var(--warning-bg)', t: '问题' },
  pending: { icon: 'minus',          c: 'var(--text-400)', bg: 'var(--neutral-bg)', t: '核验中' },
};

/* 台账行内的五维圆点（hover 出维度名 + 结论） */
function RvlDots({ dims }) {
  return (
    <span className="rvl-dots">
      {dims.map(d => {
        const meta = RVL_DIMS.find(m => m.id === d.id) || {};
        const st = RVL_DIM_STATUS[d.status];
        return <span className="rvl-dot" key={d.id} data-s={d.status} title={`${meta.label} · ${st.t}：${d.note}`} style={{ background: st.bg, color: st.c }}><Icon name={meta.icon} size={11} color={st.c} /></span>;
      })}
    </span>
  );
}

/* 抽屉 · 单轮往返卡（只读）：判决 + issue 三件套 + 起草方修订回应。无任何人工裁决入口。 */
function RvlRound({ round, defaultOpen }) {
  const [open, setOpen] = React.useState(!!defaultOpen);
  React.useEffect(() => { window.refreshIcons && refreshIcons(); });
  const v = round.verdict;
  const vMeta = v === 'pass'
    ? { t: '通过', c: 'var(--success)', bg: 'var(--success-bg)', icon: 'check' }
    : v === 'fail'
      ? { t: '未通过', c: 'var(--danger)', bg: 'var(--danger-bg)', icon: 'x' }
      : { t: '审核中', c: 'var(--ai)', bg: 'var(--ai-soft)', icon: 'loader-2', spin: true };
  return (
    <div className="rvl-round">
      <button className="rvl-round-bar" onClick={() => setOpen(o => !o)}>
        <span className="rvl-round-no mono">第 {round.round_no} / 3 轮</span>
        <span className="rvl-round-v" style={{ color: vMeta.c, background: vMeta.bg }}><Icon name={vMeta.icon} size={11} color={vMeta.c} className={vMeta.spin ? 'spin' : ''} />{vMeta.t}</span>
        {round.kapian_triggered && <span className="rvl-round-kp"><Icon name="alert-triangle" size={10} color="var(--warning)" />触发卡点</span>}
        <span className="rvl-round-meta"><span className="mono">{round.reviewed_at}</span><Icon name="chevron-down" size={14} color="var(--text-400)" className="rvl-round-chev" data-open={open} /></span>
      </button>
      {open && (
        <div className="rvl-round-body">
          {(round.issues || []).length > 0 ? (
            <ul className="rvl-issues">
              {round.issues.map((is, k) => {
                const sv = SEV[is.severity];
                return (
                  <li className="rvl-issue" key={k}>
                    <span className="rvl-issue-sev" style={{ color: sv.c, background: sv.bg }}>{sv.label}</span>
                    <div className="rvl-issue-main">
                      <div className="rvl-issue-fix">{is.fix_direction}</div>
                      <div className="rvl-issue-foot"><span className="mono">{is.location}</span>{is.dimension && <span>· 维度 {is.dimension}</span>}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="rvl-round-pass"><Icon name="circle-check" size={13} color="var(--success)" />本轮五维核验无问题，放行至展示位。</div>
          )}
          {round.revision && (
            <div className="rvl-revision">
              <span className="rvl-rev-av">起</span>
              <div>
                <div className="rvl-rev-note">{round.revision.note}</div>
                <div className="rvl-rev-meta">{round.revision.by} · 已修订并自动重提 · <span className="mono">{round.revision.at}</span></div>
              </div>
            </div>
          )}
          {round.kapian_triggered && (
            <div className="rvl-round-stop"><Icon name="octagon-alert" size={13} color="var(--warning)" />往返已耗尽（3 / 3），系统停止自动往返并报卡点。</div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- 审核详情抽屉（只读） ---------- */
function ReviewLedgerDrawer({ rec, onClose, onNavigate }) {
  React.useEffect(() => { window.refreshIcons && refreshIcons(); });
  if (!rec) return null;
  const st = RVL_STATE[rec.state];
  const lvl = (window.NODE_LEVEL || {})[rec.level] || { label: '要素', icon: 'file-text' };
  return (
    <Drawer open={!!rec} onClose={onClose} width={560} icon="shield-check"
      title={rec.title} sub={`${rec.id} · ${lvl.label} · AI 对抗审核记录（全程自主，无人工裁决）`}>
      {/* 双方身份 + 状态 */}
      <div className="rvl-d-parties">
        <span className="rvl-d-party"><span className="av wri">{rec.owner[0]}</span>起草 · {rec.owner}</span>
        <Icon name="repeat" size={13} color="var(--text-400)" />
        <span className="rvl-d-party"><span className="av aud">审</span>审核 · {rec.reviewer}</span>
      </div>
      <div className="cls-meta" style={{ margin: '12px 0' }}>
        <span className="cl-card-status" style={{ color: st.c, background: st.bg }}><Icon name={st.icon} size={11} color={st.c} className={st.spin ? 'spin' : ''} />{st.label}</span>
        <span className="cls-meta-i"><Icon name="repeat" size={12} color="var(--text-400)" />往返 {rec.rounds.length} / 3 轮</span>
        <span className="cls-meta-i"><Icon name="clock" size={12} color="var(--text-400)" />最后裁决 {rec.decidedAt}</span>
      </div>

      {/* 五维审核结果（最新轮口径） */}
      <div className="cls-group-label">五维审核结果</div>
      <div className="rvl-d-dims">
        {rec.dims.map(d => {
          const meta = RVL_DIMS.find(m => m.id === d.id) || {};
          const ds = RVL_DIM_STATUS[d.status];
          return (
            <div className="rvl-d-dim" key={d.id}>
              <span className="rvl-d-dim-k"><Icon name={meta.icon} size={13} color="var(--text-500)" />{meta.label}</span>
              <span className="rvl-d-dim-note">{d.note}</span>
              <span className="rvl-d-dim-s" style={{ color: ds.c, background: ds.bg }}><Icon name={ds.icon} size={11} color={ds.c} />{ds.t}</span>
            </div>
          );
        })}
      </div>

      {/* 往返历史（每一轮：issue + 修订回应） */}
      <div className="cls-group-label">审核往返（{rec.rounds.length === 0 ? '未开始' : `${rec.rounds.length} 轮`}）</div>
      {rec.rounds.length === 0 ? (
        <div className="rvl-d-empty"><Icon name="pencil-line" size={14} color="var(--text-400)" />起草 Agent 编写中，提交后自动进入第 1 轮审核。</div>
      ) : (
        <div className="rvl-rounds">
          {rec.rounds.map((rd, i) => <RvlRound key={rd.round_no} round={rd} defaultOpen={i === rec.rounds.length - 1} />)}
        </div>
      )}

      {/* 终局结论（按终态分支；卡点 = 自动上报，处置不在本页） */}
      <div className="cls-group-label">最终结论</div>
      {rec.state === 'pass' && (
        <div className="clv pass"><Icon name="shield-check" size={15} color="var(--success)" />
          <div className="clv-main"><b>审核通过 · 已上墙展示<span className="clv-time mono">{rec.decidedAt}</span></b>
            <p>五维核验全部通过{rec.rounds.length >= 2 ? `，经 ${rec.rounds.length} 轮往返修订后放行` : '，一轮直过、无往返'}；定稿已同步展示位。</p></div></div>
      )}
      {rec.state === 'reviewing' && (
        <div className="clv checking"><Icon name="scan-search" size={15} color="var(--ai)" />
          <div className="clv-main"><b>第 {rec.roundNo} 轮审核中</b>
            <p>审核 AI 正按五维清单核验本轮修订；通过即上墙，未通过自动退回修订（最多 3 轮）。</p></div></div>
      )}
      {rec.state === 'drafting' && (
        <div className="clv" style={{ borderColor: 'var(--border-200)' }}><Icon name="pencil-line" size={15} color="var(--text-400)" />
          <div className="clv-main"><b>编写中 · 未提审</b>
            <p>起草 Agent 完成编写并提交后，自动进入第 1 轮对抗审核。</p></div></div>
      )}
      {rec.state === 'kapian' && (
        <div className="clv blocked"><Icon name="alert-triangle" size={15} color="var(--warning)" />
          <div className="clv-main"><b>3 轮未过 · 已自动报卡点<span className="clv-time mono">{rec.decidedAt}</span></b>
            <p>第 3 轮审核仍未通过，往返已耗尽——系统已停止自动审核，自动报卡点并同步至管理工作台（介入工作台），由管理者 / 项目集负责人处置。</p>
          </div></div>
      )}
    </Drawer>
  );
}

/* ---------- 页面主体 · 审核台账 ---------- */
function LoopReview({ nodeId, onNavigate }) {
  const records = React.useMemo(() => buildReviewLedger(), []);
  const counts = React.useMemo(() => rvlCounts(records), [records]);
  const [filter, setFilter] = React.useState('all');          // all | kapian | reviewing | pass | drafting
  const [sel, setSel] = React.useState(() => (nodeId && records.find(r => r.id === nodeId)) || null);   // 入参聚焦 → 直接开抽屉
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => { const t = setTimeout(() => setLoading(false), 600); return () => clearTimeout(t); }, []);
  React.useEffect(() => { window.refreshIcons && refreshIcons(); });

  const view = filter === 'all' ? records : records.filter(r => r.state === filter);
  const p = window.PROJECT_META || { name: '智能履约调度中台' };
  const FILTERS = [
    { k: 'all', label: '全部', n: counts.all },
    { k: 'kapian', label: '卡点', n: counts.kapian },
    { k: 'reviewing', label: '审核往返中', n: counts.reviewing },
    { k: 'pass', label: '已通过', n: counts.pass },
    { k: 'drafting', label: '编写中', n: counts.drafting },
  ];

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: p.name }, { label: '逐环审核' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="shield-check" size={22} color="var(--blue-primary)" /></span>
          <div><h1 className="t-h1">逐环审核</h1></div>
        </div>
        <div className="page-head-right">
          <span className="rvl-auto"><Icon name="bot" size={13} color="var(--ai)" />起草 Agent ↔ 审核 Agent 自主往返 · 最多 3 轮 · 3 轮未过自动报卡点</span>
        </div>
      </div>

      {/* 概览（点击即过滤） */}
      <div className="cl-ruler">
        {FILTERS.map(f => {
          const m = f.k === 'all' ? { icon: 'list-checks', c: 'var(--blue-primary)', bg: 'var(--blue-tint)' } : RVL_STATE[f.k];
          return (
            <button className="cl-ruler-item rvl-stat" data-on={filter === f.k} key={f.k} onClick={() => setFilter(f.k)}>
              <span className="cl-ruler-ico" style={{ background: m.bg }}><Icon name={m.icon} size={16} color={m.c} className={m.spin ? 'spin' : ''} /></span>
              <div><div className="cl-ruler-k">{f.label}</div><div className="cl-ruler-v">{loading ? '—' : f.n}</div></div>
            </button>
          );
        })}
      </div>

      {/* 台账列表：一行 = 一项要素的审核情况 */}
      <div className="rvl-table">
        <div className="rvl-thead">
          <span className="rvl-th rvl-c-title">被审要素</span>
          <span className="rvl-th rvl-c-dims">五维结果（用户 / 理想 / 价值 / 口径 / 依赖）</span>
          <span className="rvl-th rvl-c-rounds">往返</span>
          <span className="rvl-th rvl-c-state">最终结论</span>
          <span className="rvl-th rvl-c-time">最后裁决</span>
        </div>
        {loading ? (
          <div className="rvl-skel">{[0, 1, 2, 3, 4].map(i => <Skel key={i} w="100%" h={52} r={10} />)}</div>
        ) : view.length === 0 ? (
          <div className="cl-lane-empty" style={{ padding: '36px 0' }}><Icon name="inbox" size={20} color="currentColor" />该状态下暂无记录</div>
        ) : view.map(r => {
          const st = RVL_STATE[r.state];
          const lvl = (window.NODE_LEVEL || {})[r.level] || { label: '要素', icon: 'file-text' };
          return (
            <button className="rvl-row" key={r.id} onClick={() => setSel(r)}>
              <span className="rvl-c-title">
                <span className="rvl-lvl"><Icon name={lvl.icon} size={11} color="var(--text-500)" />{lvl.label}</span>
                <span className="rvl-title">{r.title}</span>
                <span className="rvl-id mono">{r.id}</span>
              </span>
              <span className="rvl-c-dims"><RvlDots dims={r.dims} /></span>
              <span className="rvl-c-rounds">
                <span className="mono">{r.rounds.length} / 3</span>
                {r.rounds.length >= 2 && <span className="rvl-bounce"><Icon name="repeat" size={10} color="var(--ai)" />有往返</span>}
              </span>
              <span className="rvl-c-state"><span className="cl-card-status" style={{ color: st.c, background: st.bg, marginLeft: 0 }}><Icon name={st.icon} size={11} color={st.c} className={st.spin ? 'spin' : ''} />{st.label}</span></span>
              <span className="rvl-c-time mono">{r.decidedAt}</span>
              <Icon name="chevron-right" size={14} color="var(--text-400)" className="rvl-row-arrow" />
            </button>
          );
        })}
      </div>

      <ReviewLedgerDrawer rec={sel} onClose={() => setSel(null)} onNavigate={onNavigate} />
    </div>
  );
}

Object.assign(window, { LoopReview });
