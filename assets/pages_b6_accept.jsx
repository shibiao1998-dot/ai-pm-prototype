/* ============================================================
   批 6 · 验收与闭环  —  外壳 + 6.1 逐级验收报告
   ------------------------------------------------------------
   作用：自下而上逐级验收：事务 → 阶段 → 中短期，验收 AI 按标准审计并评级。
         外壳在「周进度汇总（日历周汇报口径）/ 阶段汇聚 / 进度推进度 / 验收复盘」四视图间同源切换。
   依赖：批 0 设计系统；周进度汇总 / 阶段汇聚在 pages_b6_weekly.jsx（EXEC store 选择器驱动）；
         进度/复盘在 pages_b6_progress.jsx / pages_b6_review.jsx。
   说明：旧「周计划验收卡（DS-06）/ 逐层递进验收（cascade）/ 8 档汇聚（rollup）」已随周计划层
         下线一并删除（文件已移除）；周仅作为日历观察 / 汇报周期存在，不再是目标层级。
   ============================================================ */

/* ---------- 验收评级（等宽大字 + 语义色阶，供 进度推进度 / 验收复盘 复用） ----------
   保留供 ProgressAdvance / AcceptRetro 引用（GRADE[g].c / label）。
   A 优秀 / B 达标 / C 关注 / D 未达成 / R 验收中（转圈）。 */
const GRADE = {
  A: { letter: 'A', label: '优秀',  c: 'var(--success)', bg: 'var(--success-bg)', bd: '#BDE8D6' },
  B: { letter: 'B', label: '达标',  c: 'var(--info)',    bg: 'var(--info-bg)',    bd: 'var(--blue-border)' },
  C: { letter: 'C', label: '关注',  c: 'var(--warning)', bg: 'var(--warning-bg)', bd: '#F2DDB6' },
  D: { letter: 'D', label: '未达成', c: 'var(--danger)',  bg: 'var(--danger-bg)',  bd: '#F4C9CB' },
  R: { letter: '··', label: '验收中', c: 'var(--ai)',      bg: 'var(--ai-soft)',    bd: '#BEE6F8', running: true },
};
function Grade({ g, size = 'md' }) {
  const gr = GRADE[g] || GRADE.R;
  const isz = size === 'lg' ? 30 : size === 'sm' ? 17 : 23;
  return (
    <span className={`grade sz-${size}`} style={{ color: gr.c, background: gr.bg, borderColor: gr.bd }}>
      {gr.running
        ? <Icon name="loader-2" size={isz} color={gr.c} className="spin" />
        : <span className="g-letter">{gr.letter}</span>}
      <span className="g-label">{gr.label}</span>
    </span>
  );
}

/* ---------- 验收结论（供 进度推进度 / 验收复盘 复用） ---------- */
const CONCL = {
  pass:    { label: '验收通过',  c: 'var(--success)', bg: 'var(--success-bg)', icon: 'circle-check' },
  fail:    { label: '验收未通过', c: 'var(--danger)',  bg: 'var(--danger-bg)',  icon: 'x-circle' },
  watch:   { label: '部分达成 · 关注', c: 'var(--warning)', bg: 'var(--warning-bg)', icon: 'alert-triangle' },
  running: { label: '验收进行中', c: 'var(--ai)',      bg: 'var(--ai-soft)',    icon: 'loader-2', spin: true },
  pending: { label: '待验收',    c: 'var(--text-500)', bg: 'var(--neutral-bg)', icon: 'clock' },
};
function ConclPill({ c }) {
  const s = CONCL[c] || CONCL.pending;
  return (
    <span className="ac-concl" style={{ color: s.c, background: s.bg }}>
      <Icon name={s.icon} size={13} color={s.c} className={s.spin ? 'spin' : ''} />{s.label}
    </span>
  );
}

const TRACE_TONE = { info: 'var(--info)', success: 'var(--success)', warning: 'var(--warning)', danger: 'var(--danger)', ai: 'var(--ai)', neutral: 'var(--text-400)' };
const ACC_LEVEL = {
  mid:   { label: '中短期目标', icon: 'flag' },
  phase: { label: '阶段目标',   icon: 'milestone' },
  task:  { label: '执行事务',   icon: 'square-check-big' },
};
const fmtPct = (v) => v == null ? '—' : v + '%';

/* ============================================================
   外壳：验收与闭环（三视图同源切换）
   ------------------------------------------------------------
   ACC_VIEWS 四视图：weekly 周进度汇总（日历周）/ rollup 阶段汇聚 / progress 进度推进度 / retro 验收复盘。
   AcceptanceLoop 按 view 切换内容体（WeekProgressSummary / PhaseRollupReport / ProgressAdvance / AcceptRetro）。
   ============================================================ */
const ACC_VIEWS = [
  { id: 'weekly',   label: '周进度汇总', icon: 'calendar-range' },
  { id: 'rollup',   label: '阶段 / 中短期汇聚',   icon: 'git-merge' },
  { id: 'progress', label: '进度推进度',   icon: 'trending-up' },
  { id: 'retro',    label: '验收复盘',     icon: 'refresh-cw' },
];
const ACC_HEAD = {
  weekly:   { title: '周进度汇总', desc: '按日历周（本周 / 上周）展示 AI 周报叙事、事务状态统计、本周验收评级与断点清单（周为观察 / 汇报周期）。' },
  rollup:   { title: '阶段 / 中短期汇聚',   desc: '阶段成绩 = 本阶段事务验收档位 × 重要度加权汇聚；中短期再汇聚各阶段。不再有红线封顶。' },
  progress: { title: '进度推进度',   desc: '每级验收通过沉淀的永久进度记录，向理想化状态长周期推进，供下次拆解参考。' },
  retro:    { title: '验收复盘',     desc: '每次验收据实际结果回填、修正根基三要素，让理想化状态 / 核心价值 / 目标用户始终反映现实。' },
};

function AcceptanceLoop({ project, onNavigate }) {
  const [view, setView] = React.useState(() => { const v = window.__acceptView; if (v) { delete window.__acceptView; return v; } return 'weekly'; });
  const [loading, setLoading] = React.useState(true);
  const [toast, setToast] = React.useState(null);
  const p = window.PROJECT_META || { name: '智能履约调度中台', pid: 'PRJ-2026-0137' };
  const head = ACC_HEAD[view];

  React.useEffect(() => { const t = setTimeout(() => setLoading(false), 850); return () => clearTimeout(t); }, []);
  React.useEffect(() => { refreshIcons(); });

  const fireToast = (msg) => setToast({ msg });

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: p.name }, { label: head.title }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="circle-check" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">验收与闭环</h1>
          </div>
        </div>
        <div className="page-head-right">
          <FeedbackEntry
            context={{ scene: '验收与闭环', did: '自下而上逐级验收（周 → 阶段 → 中短期），每级由验收 AI 按标准审计并独立评级', ask: '某一级的验收评级、标准判定或闭环动作' }}
            onClick={() => fireToast('异步反馈入口已打开（演示）')} />
          <div className="ac-switch">
            {ACC_VIEWS.map(v => (
              <button key={v.id} className="ac-switch-btn" data-on={view === v.id} onClick={() => setView(v.id)}>
                <Icon name={v.icon} size={15} color={view === v.id ? 'var(--text-900)' : 'var(--text-500)'} />{v.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {view === 'weekly' && <WeekProgressSummary onNavigate={onNavigate} />}
      {view === 'rollup' && <PhaseRollupReport />}
      {view === 'progress' && <ProgressAdvance loading={loading} onNavigate={onNavigate} onToast={fireToast} />}
      {view === 'retro' && <AcceptRetro loading={loading} onNavigate={onNavigate} onToast={fireToast} />}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

Object.assign(window, { AcceptanceLoop, GRADE, Grade, CONCL, ConclPill, ACC_LEVEL, TRACE_TONE, fmtPct });
