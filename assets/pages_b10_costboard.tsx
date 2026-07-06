/* ============================================================
   算力总看板（真实计费聚合重构）— pages_b10_costboard.tsx
   ------------------------------------------------------------
   源真相：frontend/src/v3/pages/PortfolioCostBoard.tsx（反向移植，近逐字）。
   替换原型旧版 pages_b9_costboard.jsx。<script data-presets="typescript,react"> 加载。
   依赖走全局：React/Icon/Card/Skel/CountUp/Breadcrumb/api/CB_DIMS(pages_b9_cost_data.jsx)/
   TraceView,CallLog(pages_b9_observ.jsx)。改写：删 import；剥离 export；IIFE 隔离；注入图标补扫。
   末尾把 PortfolioCostBoard + DualLineChart + CB_WEEK_LABELS 挂 window
   （DualLineChart/CB_WEEK_LABELS 供 pages_b9_projcost.jsx 复用——原由旧 costboard 提供）。
   数据/接口见 pages_b10_cost_data.jsx。
   ============================================================ */
(function () {
const WB_ROOT_LABEL = '管理工作台';

interface DualLineChartProps {
  primary: number[];
  secondary?: number[] | null;
  labels?: string[];
  h?: number;
  primaryColor?: string;
  secondaryColor?: string;
  valueFmt?: (v: number) => React.ReactNode;
}

function DualLineChart({ primary, secondary, labels, h = 150, primaryColor = 'var(--blue-primary)', secondaryColor = 'var(--text-400)', valueFmt = (v) => v }: DualLineChartProps) {
  const [hover, setHover] = React.useState<number | null>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const W = 520, H = h, padL = 8, padR = 8, padT = 12, padB = 22;
  const all = [...primary, ...(secondary || [])];
  const max = Math.max(...all), min = Math.min(0, ...all);
  const span = max - min || 1;
  const n = primary.length;
  const x = (i: number) => padL + (i / (n - 1)) * (W - padL - padR);
  const y = (v: number) => padT + (1 - (v - min) / span) * (H - padT - padB);
  const path = (arr: number[]) => arr.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d).toFixed(1)}`).join(' ');
  const area = `${path(primary)} L${x(n - 1)} ${H - padB} L${x(0)} ${H - padB} Z`;
  const gid = React.useMemo(() => 'lcg' + Math.random().toString(36).slice(2, 7), []);
  const grids = 3;
  return (
    <div className="lc-wrap" ref={wrapRef}>
      <svg className="lc-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width * W;
          let idx = Math.round((px - padL) / ((W - padL - padR) / (n - 1)));
          idx = Math.max(0, Math.min(n - 1, idx));
          setHover(idx);
        }}
        onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={primaryColor} stopOpacity="0.13" />
            <stop offset="100%" stopColor={primaryColor} stopOpacity="0" />
          </linearGradient>
        </defs>
        {Array.from({ length: grids + 1 }).map((_, i) => {
          const gy = padT + (i / grids) * (H - padT - padB);
          return <line key={i} className="lc-grid" x1={padL} y1={gy} x2={W - padR} y2={gy} />;
        })}
        <path d={area} fill={`url(#${gid})`} />
        {secondary && <path d={path(secondary)} fill="none" stroke={secondaryColor} strokeWidth="1.75" strokeDasharray="4 4" strokeLinecap="round" strokeLinejoin="round" />}
        <path d={path(primary)} fill="none" stroke={primaryColor} strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
        {hover != null && <line className="lc-grid" x1={x(hover)} y1={padT} x2={x(hover)} y2={H - padB} style={{ stroke: 'var(--border-300)' }} />}
        {hover != null && secondary && <circle className="lc-dot" cx={x(hover)} cy={y(secondary[hover])} r="3.5" fill="#fff" stroke={secondaryColor} strokeWidth="2" />}
        {hover != null && <circle className="lc-dot" cx={x(hover)} cy={y(primary[hover])} r="4" fill="#fff" stroke={primaryColor} strokeWidth="2.5" />}
        {labels && labels.map((l, i) => (
          (i % Math.ceil(n / 6) === 0 || i === n - 1) &&
          <text key={i} className="lc-axis-x" x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{l}</text>
        ))}
      </svg>
      {hover != null && (
        <div className="lc-tip" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(primary[hover]) / H) * 100}%` }}>
          {labels && <div style={{ color: 'var(--text-400)', fontSize: 10 }}>{labels[hover]}</div>}
          <div className="mono">{valueFmt(primary[hover])}</div>
          {secondary && <div className="mono" style={{ color: '#cbd5e1' }}>{valueFmt(secondary[hover])}</div>}
        </div>
      )}
    </div>
  );
}

/* 16 周标签 */
const CB_WEEK_LABELS = ['16周前','','','13周前','','','10周前','','','7周前','','','4周前','','','本周'];

const RUNTIME_CB_DIMS = CB_DIMS.map((dim) => {
  if (dim.id === 'staff') return { ...dim, label: '按模型', hint: '按真实计费模型聚合算力成本' };
  if (dim.id === 'skill') return { ...dim, label: '按调用目的', hint: '按 cost-board 调用目的聚合算力成本' };
  return dim;
});
/** 时间范围 id（快捷预设 + 自定义区间） */
type RangeId = 'today' | '7d' | '30d' | '90d' | 'custom';
/** 三视图 tab id */
type CbTabId = 'overview' | 'trace' | 'calls';
type RuntimePfFilter = 'all' | string;
type RuntimePortfolio = PortfolioListResponse["items"][number];
type RuntimeCall = ProjectCostBoardResponse["calls"][number];

interface RuntimeCostState {
  projects: ProjectListItem[];
  portfolios: RuntimePortfolio[];
  boards: Record<string, ProjectCostBoardResponse>;
  todaySpend: TodaySpendResponse | null;
}

interface RuntimeDimRow {
  key: string;
  name: string;
  sub: string;
  cost: number;
  runs: number;
  tone: 'blue' | 'warning' | 'danger';
  icon?: string;
  drill?: { kind: 'project'; project: ProjectMeta } | { kind: 'staff' | 'skill' };
}

const EMPTY_RUNTIME_COST_STATE: RuntimeCostState = {
  projects: [],
  portfolios: [],
  boards: {},
  todaySpend: null,
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function amountOf(amount?: { amount?: number | null } | null): number {
  const value = amount?.amount;
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function buildPortfolioOptions(portfolios: RuntimePortfolio[], projects: ProjectListItem[]): RuntimePortfolio[] {
  const byId = new Map<string, RuntimePortfolio>();
  for (const portfolio of portfolios) byId.set(portfolio.id, portfolio);
  for (const project of projects) {
    if (!project.portfolio || byId.has(project.portfolio)) continue;
    byId.set(project.portfolio, {
      id: project.portfolio,
      name: project.portfolio,
      owner: project.owner || "-",
      scoringProfile: null,
    });
  }
  return Array.from(byId.values());
}

function projectMeta(project: ProjectListItem, portfolios: RuntimePortfolio[]): ProjectMeta {
  const portfolio = portfolios.find((item) => item.id === project.portfolio);
  const projectType =
    project.project_type === 'parent_planning' || project.project_type === 'child_execution'
      ? project.project_type
      : undefined;
  return {
    id: project.pid,
    pid: project.pid,
    name: project.name,
    pf: project.portfolio,
    portfolioName: portfolio?.name ?? project.portfolio,
    project_type: projectType,
    parent_project_id: project.parent_project_id ?? null,
    owner: project.owner,
    prog: project.progress,
  };
}

function selectedProjects(projects: ProjectListItem[], pf: RuntimePfFilter): ProjectListItem[] {
  return pf === 'all' ? projects : projects.filter((project) => project.portfolio === pf);
}

function selectedBoards(projects: ProjectListItem[], boards: Record<string, ProjectCostBoardResponse>): ProjectCostBoardResponse[] {
  return projects.map((project) => boards[project.pid]).filter((board): board is ProjectCostBoardResponse => !!board);
}

function allCalls(boards: ProjectCostBoardResponse[]): RuntimeCall[] {
  return boards.flatMap((board) => board.calls || []);
}

function trendFromCalls(calls: RuntimeCall[], totalFallback: number, kind: 'cost' | 'runs'): number[] {
  const points: number[] = Array.from({ length: 16 }, () => 0);
  const now = Date.now();
  for (const call of calls) {
    const calledAt = new Date(call.calledAt).getTime();
    if (!Number.isFinite(calledAt)) continue;
    const weeksAgo = Math.floor((now - calledAt) / WEEK_MS);
    const index = 15 - weeksAgo;
    if (index < 0 || index >= points.length) continue;
    points[index] += kind === 'cost' ? amountOf(call.cost) / 10000 : 1;
  }
  const pointTotal = points.reduce((sum, value) => sum + value, 0);
  if (pointTotal === 0 && totalFallback > 0) {
    points[15] = kind === 'cost' ? totalFallback / 10000 : totalFallback;
  }
  return points.map((value) => Number(value.toFixed(kind === 'cost' ? 4 : 0)));
}

function groupCalls(
  calls: RuntimeCall[],
  getKey: (call: RuntimeCall) => string,
  getSub: (count: number) => string,
  icon: string,
): RuntimeDimRow[] {
  const groups = new Map<string, { cost: number; runs: number }>();
  for (const call of calls) {
    const key = getKey(call);
    const prev = groups.get(key) ?? { cost: 0, runs: 0 };
    prev.cost += amountOf(call.cost);
    prev.runs += 1;
    groups.set(key, prev);
  }
  return Array.from(groups.entries())
    .map(([key, value]) => ({
      key,
      name: key,
      sub: getSub(value.runs),
      cost: Math.round(value.cost),
      runs: value.runs,
      tone: 'blue' as const,
      icon,
    }))
    .sort((a, b) => b.cost - a.cost);
}

function runtimeDimRows(
  dim: CostDim,
  projects: ProjectListItem[],
  boards: Record<string, ProjectCostBoardResponse>,
  portfolios: RuntimePortfolio[],
): RuntimeDimRow[] {
  if (dim === 'proj') {
    return projects
      .map((project) => {
        const board = boards[project.pid];
        return {
          key: project.pid,
          name: project.name,
          sub: `${project.pid} · ${(portfolios.find((item) => item.id === project.portfolio)?.name ?? project.portfolio) || '-'}`,
          cost: Math.round(amountOf(board?.totalCost)),
          runs: board?.totalRuns ?? 0,
          tone: (project.blockers || 0) > 0 ? 'warning' as const : 'blue' as const,
          icon: 'box',
          drill: { kind: 'project' as const, project: projectMeta(project, portfolios) },
        };
      })
      .sort((a, b) => b.cost - a.cost);
  }

  const calls = allCalls(selectedBoards(projects, boards));
  if (dim === 'node') {
    return groupCalls(
      calls,
      (call) => call.stage || call.purpose || '未分阶段',
      (count) => `调用阶段 · ${count.toLocaleString('en-US')} 次`,
      'workflow',
    );
  }
  if (dim === 'staff') {
    return groupCalls(
      calls,
      (call) => call.model || '未知模型',
      (count) => `计费模型 · ${count.toLocaleString('en-US')} 次`,
      'bot',
    );
  }
  return groupCalls(
    calls,
    (call) => call.purpose || call.stage || call.model || '未标记用途',
    (count) => `调用目的 · ${count.toLocaleString('en-US')} 次`,
    'sparkles',
  );
}

function unassignedCostRow(dim: CostDim, cost: number): RuntimeDimRow {
  const label = dim === 'proj' ? '未归属项目花费' : '未归属调用花费';
  return {
    key: `unassigned-${dim}`,
    name: label,
    sub: '来自今日全局花费，暂无项目归属',
    cost: Math.round(cost),
    runs: 0,
    tone: 'warning',
    icon: 'circle-dashed',
  };
}

/** cost-board 跨页一次性参数（原全局 __cbRange / __cbTab / __traceId 的收编，经 onNavigate 第二参透传） */
interface CostBoardParams {
  /** 顶栏「今日」按钮预选时间范围 */
  cbRange?: RangeId;
  /** 其它页跳入时预选 tab */
  cbTab?: CbTabId;
  /** 跳入全链路追踪时预选链路 id（下传给 TraceView） */
  traceId?: string;
}

/** PortfolioCostBoard 专属 props：PageProps + 跨页一次性参数。
    onEnterProject 收窄为「项目对象」形参——原型即按 {name, pid} 项目对象调用，
    与 AppV3.enterProject(input: ProjectMeta | string) 的兼容两形一致。 */
interface PortfolioCostBoardProps extends Omit<PageProps, 'onEnterProject'> {
  onEnterProject?: (project: ProjectMeta | string, params?: Record<string, unknown>) => void;
  params?: CostBoardParams;
}

/* PortfolioCostBoard — 算力总看板页主体。
   状态：range 时间范围（today/7d/30d/90d/custom）/ cStart-cEnd 自定义区间 / pf 项目集筛选 /
     dim 多维拆解维度 / sort 排序 / tab 三视图。
   【pf + 时间】为常显控件，三个 Tab 共享同一组 (pf, days)；概览数值由项目列表、项目 cost-board 与今日花费接口派生。 */
function PortfolioCostBoard({ onNavigate, onEnterProject, params }: PortfolioCostBoardProps) {
  React.useEffect(() => { refreshIcons(); const t = setTimeout(() => { try { window.lucide && window.lucide.createIcons({ attrs: { 'stroke-width': 1.5 } }); } catch (e) {} }, 0); return () => clearTimeout(t); });
  const [loading, setLoading] = React.useState(true);
  const [runtime, setRuntime] = React.useState<RuntimeCostState>(EMPTY_RUNTIME_COST_STATE);
  const TODAY = '2026-06-03';
  // 原型读全局 __cbRange 后即删（一次性）；React 化改为 params 随本次导航透传，天然一次性。
  const [range, setRange] = React.useState<RangeId>(() => params?.cbRange || 'today');
  const [cStart, setCStart] = React.useState(TODAY);
  const [cEnd, setCEnd] = React.useState(TODAY);
  const [sort, setSort] = React.useState<'cost' | 'runs'>('cost');
  const [dim, setDim] = React.useState<CostDim>('proj');        // 成本概览多维拆解维度：proj/node/staff/skill
  const [pf, setPf] = React.useState<RuntimePfFilter>('all');
  const [pfOpen, setPfOpen] = React.useState(false);
  const [rangeOpen, setRangeOpen] = React.useState(false);
  // 原型读全局 __cbTab 后即删（一次性）；同上改为 params 透传。
  const [tab, setTab] = React.useState<CbTabId>(() => params?.cbTab || 'overview');
  React.useEffect(() => {
    let alive = true;
    const requestRange = range;
    const requestOptions = range === 'custom' ? { start: cStart, end: cEnd } : {};
    setLoading(true);
    Promise.all([
      api.listProjects(),
      api.getPortfolios().catch((): PortfolioListResponse => ({ items: [] })),
      api.getTodaySpend().catch((): TodaySpendResponse | null => null),
    ])
      .then(async ([projectList, portfolioList, todaySpend]) => {
        const boardPairs = await Promise.all(
          projectList.items.map((project) =>
            api
              .getProjectCostBoard(project.pid, requestRange, requestOptions)
              .then((board) => [project.pid, board] as const)
              .catch(() => [project.pid, null] as const),
          ),
        );
        if (!alive) return;
        const boards = Object.fromEntries(
          boardPairs.filter((entry): entry is readonly [string, ProjectCostBoardResponse] => !!entry[1]),
        );
        setRuntime({
          projects: projectList.items,
          portfolios: buildPortfolioOptions(portfolioList.items, projectList.items),
          boards,
          todaySpend,
        });
      })
      .catch(() => {
        if (alive) setRuntime(EMPTY_RUNTIME_COST_STATE);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [range, cStart, cEnd]);

  // 立项链路「交接」CTA：进入该项目工作区并落到「项目使用费用」。
  const goProjectCost = (h: TraceHandoff) => {
    if (!h) return;
    // React 化适配：AppV3.enterProject 按 ProjectMeta 取 p.pid || p.id，补 id=pid 等价（两套编号兼容）。
    onEnterProject && onEnterProject({ name: h.project, pid: h.pid, id: h.pid });
    onNavigate && onNavigate('p-cost');
  };

  const PRESET_DAYS: Record<Exclude<RangeId, 'custom'>, number> = { today: 1, '7d': 7, '30d': 30, '90d': 90 };
  const PRESET_LABEL: Record<Exclude<RangeId, 'custom'>, string> = { today: '今日', '7d': '近 7 天', '30d': '近 30 天', '90d': '近 90 天' };
  const customDays = Math.max(1, Math.round((new Date(cEnd).getTime() - new Date(cStart).getTime()) / 86400000) + 1);
  const days = range === 'custom' ? customDays : PRESET_DAYS[range];
  const periodShort = range === 'custom' ? `自定义 ${customDays} 天` : PRESET_LABEL[range];
  const periodLabel = range === 'custom' ? (cStart === cEnd ? cStart : `${cStart} ~ ${cEnd}`) : PRESET_LABEL[range];

  // 系统级核心数：来自 /api/projects、/api/projects/{pid}/cost-board 与 /api/spend/today。
  const portfolioOptions = runtime.portfolios;
  const pfName = pf === 'all' ? '全部项目集' : (portfolioOptions.find(po => po.id === pf)?.name || pf);
  const scopedProjects = selectedProjects(runtime.projects, pf);
  const scopedBoards = selectedBoards(scopedProjects, runtime.boards);
  const scopedCalls = allCalls(scopedBoards);
  const boardCost = scopedBoards.reduce((sum, board) => sum + amountOf(board.totalCost), 0);
  const totalCost = Math.round(pf === 'all' && range === 'today' && runtime.todaySpend ? amountOf(runtime.todaySpend) : boardCost);
  const totalRuns = scopedBoards.reduce((sum, board) => sum + board.totalRuns, 0);
  const costNow = (totalCost / 10000).toFixed(1);
  const runsNow = totalRuns;
  const staffN = new Set(scopedCalls.map(call => call.stage || call.model || call.purpose).filter(Boolean)).size;
  const costTrend = trendFromCalls(scopedCalls, totalCost, 'cost');
  const runTrend = trendFromCalls(scopedCalls, totalRuns, 'runs');

  // 多维拆解：同一运行时数据按项目 / 环节节点 / 模型 / 调用目的切分。
  const dimMeta = RUNTIME_CB_DIMS.find(d => d.id === dim) || RUNTIME_CB_DIMS[0];
  const baseDimRows = runtimeDimRows(dim, scopedProjects, runtime.boards, portfolioOptions);
  const baseDimCost = baseDimRows.reduce((sum, row) => sum + row.cost, 0);
  const unassignedCost = Math.max(0, totalCost - baseDimCost);
  const dimRows = unassignedCost > 0 ? [...baseDimRows, unassignedCostRow(dim, unassignedCost)] : baseDimRows;
  const sortedDim = sort === 'runs' ? [...dimRows].sort((a, b) => b.runs - a.runs) : dimRows;
  const maxDim = Math.max(...dimRows.map(r => r.cost), 1);
  const dimSum = dimRows.reduce((s, r) => s + r.cost, 0);

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: WB_ROOT_LABEL }, { label: '算力总看板' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="receipt" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">算力总看板</h1>
          </div>
        </div>
        <div className="page-head-right">
          <div className="ob-tabs">
            {([['overview', '成本概览', 'layout-dashboard'], ['trace', '全链路追踪', 'git-fork'], ['calls', '调用明细', 'list']] as const).map(([id, lb, ic]) => (
              <button key={id} className="ob-tab" data-on={tab === id} onClick={() => setTab(id)}><Icon name={ic} size={14} color={tab === id ? 'var(--text-900)' : 'var(--text-500)'} />{lb}</button>
            ))}
          </div>
          {/* 项目集 + 时间范围：【常显】控件，同时驱动概览 / 全链路 / 调用明细三个 Tab */}
          <div className="cb-pf">
            <button className="cb-pf-btn" data-on={pf !== 'all'} onClick={() => setPfOpen(o => !o)}>
              <Icon name="layers" size={15} color={pf !== 'all' ? 'var(--blue-primary)' : 'var(--text-500)'} />
              <span className="cb-pf-label">{pfName}</span>
              <Icon name="chevron-down" size={14} color="var(--text-400)" />
            </button>
            {pfOpen && (
              <>
                <div className="cb-pf-backdrop" onClick={() => setPfOpen(false)} />
                <div className="cb-pf-menu">
                  <button className="cb-pf-opt" data-on={pf === 'all'} onClick={() => { setPf('all'); setPfOpen(false); }}>
                    <Icon name="layers" size={15} color={pf === 'all' ? 'var(--blue-primary)' : 'var(--text-500)'} />
                    <span className="cb-pf-opt-main"><span className="cb-pf-opt-t">全部项目集</span><span className="cb-pf-opt-s">全平台汇总</span></span>
                    {pf === 'all' && <Icon name="check" size={15} color="var(--blue-primary)" />}
                  </button>
                  {portfolioOptions.map(po => (
                    <button key={po.id} className="cb-pf-opt" data-on={pf === po.id} onClick={() => { setPf(po.id); setPfOpen(false); }}>
                      <Icon name="folder" size={15} color={pf === po.id ? 'var(--blue-primary)' : 'var(--text-500)'} />
                      <span className="cb-pf-opt-main"><span className="cb-pf-opt-t">{po.name}</span><span className="cb-pf-opt-s">负责人 {po.owner}</span></span>
                      {pf === po.id && <Icon name="check" size={15} color="var(--blue-primary)" />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="cb-rp">
            <button className="cb-rp-btn" data-on={rangeOpen || range === 'custom'} onClick={() => setRangeOpen(o => !o)}>
              <Icon name="calendar-range" size={15} color="var(--text-500)" />
              <span className="cb-rp-label">{periodLabel}</span>
              <Icon name="chevron-down" size={14} color="var(--text-400)" />
            </button>
            {rangeOpen && (
              <>
                <div className="cb-pf-backdrop" onClick={() => setRangeOpen(false)} />
                <div className="cb-rp-menu">
                  <div className="cb-rp-sec">快捷范围</div>
                  <div className="cb-rp-presets">
                    {([['today','今天'],['7d','近 7 天'],['30d','近 30 天'],['90d','近 90 天']] as const).map(([id, lb]) => (
                      <button key={id} className="cb-rp-preset" data-on={range === id} onClick={() => { setRange(id); setRangeOpen(false); }}>{lb}</button>
                    ))}
                  </div>
                  <div className="cb-rp-sec">自定义时间范围</div>
                  <div className="cb-rp-custom">
                    <label className="cb-rp-field"><span>开始</span><input type="date" value={cStart} max={cEnd} onChange={e => setCStart(e.target.value)} /></label>
                    <label className="cb-rp-field"><span>结束</span><input type="date" value={cEnd} min={cStart} max={TODAY} onChange={e => setCEnd(e.target.value)} /></label>
                  </div>
                  <div className="cb-rp-foot">
                    <span className="cb-rp-days">共 <span className="mono">{customDays}</span> 天</span>
                    <button className="cb-rp-apply" onClick={() => { setRange('custom'); setRangeOpen(false); }}>应用</button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {tab === 'overview' && (loading ? (
        <>
          <div className="cb-cores">{[0,1,2].map(i => <Card key={i} style={{ padding: 22 }}><Skel w="50%" h={14} /><Skel w="60%" h={34} style={{ marginTop: 16 }} /><Skel w="40%" h={12} style={{ marginTop: 16 }} /></Card>)}</div>
          <div className="cb-charts">{[0,1].map(i => <Card key={i} style={{ padding: 20 }}><Skel w="40%" h={14} /><Skel w="100%" h={150} style={{ marginTop: 16 }} /></Card>)}</div>
          <Card style={{ padding: 20 }}>{[0,1,2,3,4].map(i => <Skel key={i} w="100%" h={40} style={{ marginBottom: 10 }} />)}</Card>
        </>
      ) : (
        <>
          {/* 核心三数 */}
          <div className="cb-cores">
            <div className="cb-core lead">
              <span className="cb-live"><span className="dot" />实时数据流</span>
              <div className="cb-core-k"><span className="cb-core-ico" style={{ background: '#fff', border: '1px solid var(--blue-border)' }}><Icon name="gauge" size={16} color="var(--blue-primary)" /></span>总算力成本</div>
              <div className="cb-core-v"><span className="cur">¥</span><CountUp value={totalCost} /></div>
              <div className="cb-core-foot">
                <span className="cb-core-delta" style={{ color: 'var(--success)', background: 'var(--success-bg)' }}><Icon name="radio" size={12} color="var(--success)" />实际花费</span>
                <span className="cb-core-note">来自今日花费与项目 cost-board</span>
              </div>
            </div>
            <div className="cb-core">
              <div className="cb-core-k"><span className="cb-core-ico" style={{ background: 'var(--ai-soft)' }}><Icon name="activity" size={16} color="var(--ai)" /></span>运行总次数</div>
              <div className="cb-core-v"><CountUp value={totalRuns} /><span className="unit">次</span></div>
              <div className="cb-core-foot"><span className="cb-core-delta" style={{ color: 'var(--ai)', background: 'var(--ai-soft)' }}><Icon name="activity" size={12} color="var(--ai)" />实际运行</span><span className="cb-core-note">项目 cost-board 累计调用</span></div>
            </div>
            <div className="cb-core">
              <div className="cb-core-k"><span className="cb-core-ico" style={{ background: 'var(--canvas)' }}><Icon name="bot" size={16} color="var(--text-500)" /></span>计费环节</div>
              <div className="cb-core-v"><CountUp value={staffN} /><span className="unit">类</span></div>
              <div className="cb-core-foot"><span className="cb-core-delta" style={{ color: 'var(--blue-deep)', background: 'var(--blue-tint)' }}><Icon name="sparkles" size={12} color="var(--blue-primary)" />经网关计费</span><span className="cb-core-note">按阶段 / 模型 / 用途聚合</span></div>
            </div>
          </div>

          {/* 趋势折线 */}
          <div className="cb-charts">
            <div className="cb-chart">
              <div className="cb-chart-head">
                <div><div className="cb-chart-t">算力成本趋势</div><div className="cb-chart-s">近 16 周 · 万元 · 按调用时间聚合</div></div>
                <div className="cb-chart-now"><div className="cb-chart-now-v">{costNow}</div><div className="cb-chart-now-k">{periodShort}（万元）</div></div>
              </div>
              <DualLineChart primary={costTrend} secondary={null} labels={CB_WEEK_LABELS} valueFmt={(v) => `¥${v.toLocaleString('en-US')} 万`} />
              <div className="lc-legend">
                <span className="lc-legend-item"><span className="lc-legend-swatch" style={{ background: 'var(--blue-primary)' }} />真实算力成本</span>
              </div>
            </div>
            <div className="cb-chart">
              <div className="cb-chart-head">
                <div><div className="cb-chart-t">运行次数趋势</div><div className="cb-chart-s">近 16 周 · 次 · 按调用时间聚合</div></div>
                <div className="cb-chart-now"><div className="cb-chart-now-v">{runsNow}</div><div className="cb-chart-now-k">{periodShort}（次）</div></div>
              </div>
              <DualLineChart primary={runTrend} secondary={null} labels={CB_WEEK_LABELS} valueFmt={(v) => `${v.toLocaleString('en-US')} 次`} />
              <div className="lc-legend">
                <span className="lc-legend-item"><span className="lc-legend-swatch" style={{ background: 'var(--blue-primary)' }} />真实运行次数</span>
              </div>
            </div>
          </div>

          {/* 多维拆解：整个系统运行产生的算力，按 项目 / 环节节点 / AI 员工 / 技能调用 切分 */}
          <div className="cb-dist">
            <div className="cb-dist-head">
              <span className="t"><Icon name="bar-chart-3" size={18} color="var(--blue-primary)" />算力多维拆解<span style={{ color: 'var(--text-400)', fontWeight: 400, marginLeft: 6 }}>· {periodShort}{pf !== 'all' && ` · ${pfName}`}</span></span>
              <span className="s">{dimMeta.hint}</span>
            </div>
            {/* 维度切换器 + 排序 */}
            <div className="cb-dimbar">
              <div className="cb-dimseg">
                {RUNTIME_CB_DIMS.map(d => (
                  <button key={d.id} className="cb-dimseg-btn" data-on={dim === d.id} onClick={() => setDim(d.id)}>
                    <Icon name={d.icon} size={14} color={dim === d.id ? 'var(--blue-deep)' : 'var(--text-500)'} />{d.label}
                  </button>
                ))}
              </div>
              <div className="cb-dist-sort">
                <button className="cb-sort-btn" data-on={sort === 'cost'} onClick={() => setSort('cost')}><Icon name="arrow-down-wide-narrow" size={13} color={sort === 'cost' ? 'var(--blue-deep)' : 'var(--text-500)'} />按算力成本</button>
                <button className="cb-sort-btn" data-on={sort === 'runs'} onClick={() => setSort('runs')}><Icon name="arrow-down-wide-narrow" size={13} color={sort === 'runs' ? 'var(--blue-deep)' : 'var(--text-500)'} />按运行次数</button>
              </div>
            </div>
            <div className="cb-bars">
              {sortedDim.map((r, i) => {
                // 下钻：项目→进项目工作区；AI 员工/技能→AI 员工页；环节节点无下钻。
                const clickable = !!r.drill;
                const onClick = () => {
                  if (!r.drill) return;
                  // React 化适配：enterProject 需 ProjectMeta（含 id），补 id=pid 等价（AppV3 取 p.pid || p.id）。
                  if (r.drill.kind === 'project') onEnterProject && onEnterProject({ ...r.drill.project, id: r.drill.project.pid ?? r.drill.project.id });
                  else onNavigate && onNavigate('ai-staff');
                };
                return (
                  <button className="cb-bar-row" key={r.key} data-static={!clickable} onClick={onClick}>
                    <span className="cb-bar-rank" data-top={i < 3}>{String(i + 1).padStart(2, '0')}</span>
                    <span className="cb-bar-name">
                      <span className="cb-bar-name-t">{r.icon && <span className="cb-bar-ico"><Icon name={r.icon} size={13} color="var(--text-500)" /></span>}{r.name}</span>
                      <span className="cb-bar-name-id">{r.sub}</span>
                    </span>
                    <span className="cb-bar-track"><span className="cb-bar-fill" data-tone={r.tone === 'blue' ? undefined : r.tone} style={{ width: `${(r.cost / maxDim) * 100}%` }} /></span>
                    <span className="cb-bar-cost">¥{r.cost.toLocaleString('en-US')}</span>
                    <span className="cb-bar-runs">{r.runs.toLocaleString('en-US')} 次</span>
                    <span className="cb-bar-cta">{clickable ? <Icon name="chevron-right" size={16} color="var(--text-400)" /> : null}</span>
                  </button>
                );
              })}
            </div>
            <div className="cb-dist-foot">
              <Icon name="info" size={13} color="var(--text-400)" />
              {periodLabel} · {pfName} · {dimMeta.label} 共 <span className="mono">{sortedDim.length}</span> 项，算力成本合计 <span className="mono">¥{dimSum.toLocaleString('en-US')}</span> · 四个维度合计口径一致，覆盖系统全部算力
            </div>
          </div>
        </>
      ))}
      {tab === 'trace' && <TraceView pf={pf as PfFilter} periodLabel={periodLabel} onGoProjectCost={goProjectCost} initTraceId={params?.traceId} />}
      {tab === 'calls' && <CallLog pf={pf as PfFilter} periodLabel={periodLabel} />}
    </div>
  );
}



Object.assign(window, { PortfolioCostBoard, DualLineChart, CB_WEEK_LABELS });
})();
