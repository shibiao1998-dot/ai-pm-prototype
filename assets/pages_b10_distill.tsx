/* ============================================================
   战略蒸馏 · 蒸馏工作台 — pages_b10_distill.tsx
   ------------------------------------------------------------
   定位（整体蒸馏重构 · 2026-06）：
     本页把全部会议纪要里【与业务方向无关的内容 / 信息 / 噪音过滤掉】，只留下有效信息，
     集中成【唯一一份整体蒸馏文档】。判定「有关」的依据 = 管理工作台 · 项目集管理里创建的
     项目集（= 业务方向），它们作为「过滤参考依据 / 纳入范围」展示在左栏。
     蒸馏是【整体性】的：一次蒸馏把全部业务方向一并纳入、产出全体文档，而非围绕每个方向
     分别蒸馏。文档内每条信息只用业务方向做【标签溯源】（落在哪个/哪些方向上）。
   下游链路（自上而下战略传导）：
     ① 整体蒸馏文档 → 送入【转换工作台】做业务处理 / 细分领域行业划分；
     ② 规划完成后回到【管理工作台】，在【战略意图识别】时区分不同项目集；
     ③ 同一份战略文档据此识别不同处理逻辑与影响面。
   页面契约：
     · 上游：会议纪要库（按时间窗采集）。
     · 下游：转换工作台（消费本页产出的整体蒸馏文档；handoffSessionId 为链路锚点）。
     · 数据/接口：见 pages_strategy_data.jsx（listStrategyDirections / getStrategyDistillDoc /
       handoffStrategyDistillDoc / estimate/createStrategyDistillationRun / listStrategyDistillationRuns）。
   加载：<script data-presets="typescript,react">，TS 注解由 babel 抹除；
     依赖（React/Icon/Button/Drawer/EmptyState/Breadcrumb/FeedbackEntry/api）走全局。
   ============================================================ */
(function () {

/* 信号强度（元数据/权重提示，不再驱动晋升）：强=拍板/资源跟进；弱=反复重申/讨论/提及 */
const SIGNAL_META: Record<string, { label: string; icon: string; cls: string; weight: 'strong' | 'weak' }> = {
  decision: { label: "拍板", icon: "badge-check", cls: "decision", weight: "strong" },
  resource_followup: { label: "资源跟进", icon: "wallet-cards", cls: "resource", weight: "strong" },
  repeated: { label: "反复重申", icon: "repeat-2", cls: "repeated", weight: "weak" },
  discussion: { label: "仅讨论", icon: "messages-square", cls: "discussion", weight: "weak" },
  mention: { label: "一笔带过", icon: "message-circle", cls: "mention", weight: "weak" },
};

/* 文档状态：未蒸馏 / 已蒸馏待送入 / 已送入转换 */
const DOC_STATUS_META: Record<string, { label: string; cls: string; icon: string }> = {
  empty: { label: "未蒸馏", cls: "empty", icon: "circle-dashed" },
  distilled: { label: "已蒸馏 · 待送入转换", cls: "distilled", icon: "circle-check" },
  handed_off: { label: "已送入转换", cls: "handed", icon: "send" },
};

/* 运行状态徽章（拉取→抽取→折叠三阶段） */
const RUN_STATUS_META: Record<string, { label: string; cls: string; icon: string }> = {
  queued: { label: "已入队", cls: "probation", icon: "clock" },
  running: { label: "运行中", cls: "probation", icon: "loader-2" },
  completed: { label: "已完成", cls: "active", icon: "circle-check" },
  failed: { label: "失败", cls: "expired", icon: "triangle-alert" },
};

function isManager(identity: any): boolean {
  return identity?.canCharter === true;
}

function formatCurrency(amount: string | number, currency = "CNY"): string {
  const prefix = currency === "CNY" ? "¥" : `${currency} `;
  const value = typeof amount === "number" ? amount.toFixed(2) : amount;
  return `${prefix}${value}`;
}

function formatTokens(tokens: number): string {
  if (tokens >= 10000) return `${(tokens / 10000).toFixed(1)} 万`;
  return tokens.toLocaleString();
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function presetRange(months: number): { dateFrom: string; dateTo: string } {
  const today = new Date();
  const from = new Date(today);
  from.setMonth(from.getMonth() - months);
  return { dateFrom: isoDate(from), dateTo: isoDate(today) };
}

function fmtDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${isoDate(d)} ${d.toTimeString().slice(0, 5)}`;
}

/* —— 小组件 —— */

function SignalBadge({ signal }: { signal: string }) {
  const meta = SIGNAL_META[signal];
  if (!meta) return null;
  return (
    <span className={`sd-signal sdt-signal-${meta.cls}`} title={meta.weight === "strong" ? "强信号 · 权重高" : "弱信号 · 权重提示"}>
      <Icon name={meta.icon} size={11} />
      {meta.label}
    </span>
  );
}

/* 业务方向标签（信息点的方向溯源徽章）：cls 决定配色（company/service/growth） */
function DirTag({ id, dirById }: { id: string; dirById: Record<string, any> }) {
  const d = dirById[id];
  if (!d) return null;
  return <span className={`sdt-dirtag sdt-dirtag-${d.cls}`} title={`业务方向：${d.name}`}>{d.short}</span>;
}

function DocStatusBadge({ status }: { status: string }) {
  const meta = DOC_STATUS_META[status] || DOC_STATUS_META.empty;
  return (
    <span className={`sdt-status sdt-docst-${meta.cls}`}>
      <Icon name={meta.icon} size={11} />
      {meta.label}
    </span>
  );
}

function DirIcon({ kind, cls }: { kind: string; cls?: string }) {
  return <Icon name={kind === "global" ? "globe" : "folder-kanban"} size={15} color="var(--blue-primary)" />;
}

function ConfirmModal({
  open, title, icon, confirmText, tone, pending, children, onClose, onConfirm,
}: {
  open: boolean; title: string; icon: string; confirmText: string;
  tone?: "danger"; pending?: boolean; children: React.ReactNode;
  onClose: () => void; onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <div className="sdt-modal-overlay" onClick={onClose}>
      <div className="sdt-modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sdt-modal-head">
          <span className="sdt-modal-ico"><Icon name={icon} size={17} color={tone === "danger" ? "var(--danger)" : "var(--blue-primary)"} /></span>
          <div className="sdt-modal-title">{title}</div>
        </div>
        <div className="sdt-modal-body">{children}</div>
        <div className="sdt-modal-foot">
          <Button variant="ghost" onClick={onClose}>取消</Button>
          <Button variant={tone === "danger" ? "danger" : "primary"} disabled={pending} onClick={onConfirm}>{confirmText}</Button>
        </div>
      </div>
    </div>
  );
}

/* 信息点证据抽屉：展示该条信息正文 + 信号强度 + 方向标签 + 引用溯源（原文按身份门控） */
function EvidenceDrawer({ point, sectionTitle, manager, dirById, onClose }: {
  point: any | null; sectionTitle: string; manager: boolean; dirById: Record<string, any>; onClose: () => void;
}) {
  return (
    <Drawer
      open={!!point}
      onClose={onClose}
      width={560}
      icon={{ name: "file-search" }}
      title="信息点证据"
      sub={point ? `${sectionTitle} · 引用为忠实提取` : undefined}
    >
      {point && (
        <div className="sdt-evidence" data-testid="strategy-distill-evidence-drawer">
          <section className="cd-sec">
            <div className="cd-sec-head">
              <span className="cd-sec-no">01</span>
              <Icon name="anchor" size={15} color="var(--blue-primary)" />
              <span className="cd-sec-title">信息点</span>
            </div>
            <div className="cd-sec-body">
              <div className="sd-cit-stmt">
                <SignalBadge signal={point.signalType} />
                {point.text}
              </div>
              <div className="sdt-evi-dirs">
                <span className="sdt-evi-dirs-k">业务方向</span>
                {(point.directionIds || []).map((id: string) => <DirTag key={id} id={id} dirById={dirById} />)}
              </div>
            </div>
          </section>
          <section className="cd-sec">
            <div className="cd-sec-head">
              <span className="cd-sec-no">02</span>
              <Icon name="quote" size={15} color="var(--blue-primary)" />
              <span className="cd-sec-title">引用 · {point.citations.length} 处</span>
            </div>
            <div className="cd-sec-body">
              {point.citations.map((citation: any) => (
                <div key={`${citation.minuteId}-${citation.date}`} className="sdt-cite">
                  <div className="sdt-cite-head">
                    <Icon name="file-text" size={13} color="var(--text-400)" />
                    <span className="sdt-cite-title">{citation.minuteId}</span>
                    <span className="sdt-cite-date mono">{citation.date}</span>
                  </div>
                  {manager && citation.quote ? (
                    <blockquote className="cd-quote">{citation.quote}</blockquote>
                  ) : (
                    <div className="sdt-cite-lock">
                      <Icon name="lock" size={13} color="var(--text-400)" />
                      <b>锁态</b>
                      引用原文仅管理层可见
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </Drawer>
  );
}

function StrategyDistillPage({ onNavigate }: { onNavigate?: (route: string) => void }) {
  // 图标补扫（mock 异步 resolve 后需重扫 lucide）
  React.useEffect(() => {
    refreshIcons();
    const t = setTimeout(() => { try { window.lucide && window.lucide.createIcons({ attrs: { 'stroke-width': 1.5 } }); } catch (e) {} }, 0);
    return () => clearTimeout(t);
  });

  const [me, setMe] = React.useState<any>(null);
  const [directions, setDirections] = React.useState<any[]>([]);
  const [doc, setDoc] = React.useState<any>(null);
  const [runs, setRuns] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  /* 业务方向视图筛选（仅看某方向相关信息；'all' = 整体视图）。这是【查看透镜】，不是分别蒸馏。 */
  const [dirFilter, setDirFilter] = React.useState<string>("all");

  /* 发起蒸馏面板 */
  const [launchOpen, setLaunchOpen] = React.useState(false);
  const [range, setRange] = React.useState(() => presetRange(3));
  const [estimate, setEstimate] = React.useState<any>(null);
  const [estimating, setEstimating] = React.useState(false);

  /* 证据抽屉 + 确认弹窗 */
  const [drawer, setDrawer] = React.useState<{ point: any; sectionTitle: string } | null>(null);
  const [confirm, setConfirm] = React.useState<{ type: "launch" | "handoff" } | null>(null);
  const [confirmPending, setConfirmPending] = React.useState(false);

  const manager = isManager(me);
  const dirById = React.useMemo(() => Object.fromEntries(directions.map((d) => [d.id, d])), [directions]);
  // 左栏「业务方向」只列真正的项目集（来自项目集管理）；'global' 是公司级跨项目集分类，
  // 不是业务方向，故不并列进左栏，只作为文档内信息点的中性标签出现。
  const railDirs = directions.filter((d) => d.kind === "portfolio");
  const globalRuns = runs.filter((r) => r.scope === "global");
  const hasActiveRun = globalRuns.some((r) => r.status === "running" || r.status === "queued");
  const rangeValid = !!range.dateFrom && !!range.dateTo && range.dateFrom <= range.dateTo;
  const canLaunch = manager && rangeValid && !!estimate;
  const canHandoff = manager && doc && doc.status === "distilled";

  const allPoints: any[] = doc ? doc.sections.flatMap((s: any) => s.points) : [];
  const keptCount = allPoints.length;
  const coverage = (id: string) => allPoints.filter((p) => (p.directionIds || []).includes(id)).length;

  /* 当前筛选下的可见议题段（按方向过滤后丢弃空段；整体视图保留全部） */
  const visibleSections: any[] = doc
    ? doc.sections
        .map((sec: any) => ({ ...sec, points: dirFilter === "all" ? sec.points : sec.points.filter((p: any) => (p.directionIds || []).includes(dirFilter)) }))
        .filter((sec: any) => sec.points.length > 0)
    : [];

  /* 首屏加载：身份 + 方向库 + 整体文档 + 运行 */
  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true); setError(null);
      try {
        const [identity, dirs, docResp, runList] = await Promise.all([
          api.getMe(),
          api.listStrategyDirections(),
          api.getStrategyDistillDoc(),
          api.listStrategyDistillationRuns(),
        ]);
        if (cancelled) return;
        setMe(identity);
        setDirections(dirs.items);
        setDoc(docResp);
        setRuns(runList.items);
        if (docResp && docResp.windowFrom && docResp.windowTo) setRange({ dateFrom: docResp.windowFrom, dateTo: docResp.windowTo });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "蒸馏工作台加载失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  /* 发起面板打开 + 表单有效 → 防抖取预估 */
  React.useEffect(() => {
    if (!launchOpen || !rangeValid) { setEstimate(null); return undefined; }
    setEstimating(true);
    const timer = window.setTimeout(() => {
      api.estimateStrategyDistillationRun({ dateFrom: range.dateFrom, dateTo: range.dateTo })
        .then((r: any) => setEstimate(r))
        .catch(() => setEstimate(null))
        .finally(() => setEstimating(false));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [launchOpen, range.dateFrom, range.dateTo, rangeValid]);

  /* 有运行中的 run 时轮询 */
  React.useEffect(() => {
    if (!hasActiveRun) return undefined;
    const timer = window.setInterval(() => {
      void api.listStrategyDistillationRuns().then((r: any) => setRuns(r.items)).catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [hasActiveRun]);

  async function launchRun() {
    if (confirmPending) return;
    setConfirmPending(true);
    try {
      await api.createStrategyDistillationRun({ dateFrom: range.dateFrom, dateTo: range.dateTo });
      const [refreshedRuns, refreshedDoc] = await Promise.all([
        api.listStrategyDistillationRuns(),
        api.getStrategyDistillDoc(),
      ]);
      setRuns(refreshedRuns.items);
      if (refreshedDoc) setDoc(refreshedDoc);
      setConfirm(null);
      setLaunchOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "蒸馏发起失败");
    } finally {
      setConfirmPending(false);
    }
  }

  async function handoffDoc() {
    if (confirmPending) return;
    setConfirmPending(true);
    try {
      await api.handoffStrategyDistillDoc();
      const refreshedDoc = await api.getStrategyDistillDoc();
      if (refreshedDoc) setDoc(refreshedDoc);
      setConfirm(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "送入转换失败");
    } finally {
      setConfirmPending(false);
    }
  }

  const filterDir = dirFilter === "all" ? null : dirById[dirFilter];

  return (
    <div className="content-inner page-fade">
      {/* 二级面包屑：战略工作台是独立 mode='strategy' 层，根为「战略工作台」（可点回默认蒸馏页）。 */}
      <Breadcrumb items={[{ label: "战略工作台" }, { label: "蒸馏工作台" }]} />
      <div className="page-head">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="page-head-ico"><Icon name="filter" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">蒸馏工作台</h1>
          </div>
        </div>
        <div className="page-head-right">
          <FeedbackEntry
            context={{
              scene: "战略蒸馏 · 蒸馏工作台",
              did: "把全部会议纪要中与业务方向无关的内容/噪音过滤掉，按议题聚合成唯一一份整体蒸馏文档，作为转换工作台的前置输入",
              ask: "蒸馏的过滤口径、某条信息的方向标签/信号强度/引用，或送入转换的时机",
            }}
          />
        </div>
      </div>

      {error && <div className="sd-pub-block" role="alert">{error}</div>}
      {loading && <div className="sdt-card">蒸馏状态加载中...</div>}

      {!loading && doc && (
        <div className="sdt-shell">
          {/* —— 左栏：业务方向（= 过滤参考依据 / 纳入范围；来自项目集管理）—— */}
          <aside className="sdt-rail" aria-label="业务方向">
            <div className="sdt-rail-head">
              <Icon name="layers" size={13} color="var(--text-500)" />
              业务方向
              <span className="sdt-rail-n mono">{railDirs.length}</span>
            </div>
            <div className="sdt-rail-sub">纳入范围 · 来自项目集管理</div>
            <div className="sdt-rail-list">
              <button
                className={`sdt-dir sdt-dir-all${dirFilter === "all" ? " on" : ""}`}
                onClick={() => setDirFilter("all")}
              >
                <span className="sdt-dir-ico"><Icon name="layout-grid" size={15} color="var(--blue-primary)" /></span>
                <span className="sdt-dir-main">
                  <span className="sdt-dir-name">全部业务方向</span>
                  <span className="sdt-dir-sub">整体视图</span>
                </span>
                <span className="sdt-dir-cnt mono">{keptCount}</span>
              </button>
              {railDirs.map((dir) => (
                <button
                  key={dir.id}
                  className={`sdt-dir${dir.id === dirFilter ? " on" : ""}`}
                  onClick={() => setDirFilter(dir.id === dirFilter ? "all" : dir.id)}
                >
                  <span className={`sdt-dir-ico sdt-dirico-${dir.cls}`}><DirIcon kind={dir.kind} cls={dir.cls} /></span>
                  <span className="sdt-dir-main">
                    <span className="sdt-dir-name">{dir.name}</span>
                    <span className="sdt-dir-sub">负责人 {dir.owner}</span>
                  </span>
                  <span className="sdt-dir-cnt mono">{coverage(dir.id)}</span>
                </button>
              ))}
            </div>
          </aside>

          {/* —— 主区：整体蒸馏文档 —— */}
          <main className="sdt-doc">
            {/* 文档头：整体身份 + 状态 + 覆盖窗/场次 + 过滤漏斗 + 动作 */}
            <section className="sdt-card sdt-doc-head">
              <div className="sdt-doc-title-row">
                <span className="sdt-doc-ico"><Icon name="filter" size={17} color="var(--blue-primary)" /></span>
                <div className="sdt-doc-id">
                  <h2 className="sdt-doc-title">整体蒸馏文档</h2>
                </div>
                <DocStatusBadge status={doc.status} />
              </div>

              {doc.status !== "empty" && (
                <>
                  <div className="sdt-doc-stats">
                    <span className="sdt-doc-stat"><Icon name="calendar-range" size={13} color="var(--text-400)" />覆盖窗 <b className="mono">{doc.windowFrom} ~ {doc.windowTo}</b></span>
                    <span className="sdt-doc-stat"><Icon name="presentation" size={13} color="var(--text-400)" />收录会议 <b className="mono">{doc.meetingCount}</b> 场</span>
                    <span className="sdt-doc-stat"><Icon name="list-tree" size={13} color="var(--text-400)" /><b className="mono">{doc.sections.length}</b> 议题 · <b className="mono">{keptCount}</b> 条有效信息</span>
                    <span className="sdt-doc-stat"><Icon name="clock" size={13} color="var(--text-400)" />最近蒸馏 {fmtDateTime(doc.lastDistilledAt)}</span>
                  </div>

                  {/* 过滤漏斗：把「过滤无关/噪音」这件事用数字说清楚 */}
                  <div className="sdt-funnel" data-testid="distill-funnel">
                    <span className="sdt-funnel-step">
                      <Icon name="scan-line" size={13} color="var(--text-400)" />
                      扫描候选发言 <b className="mono">{doc.scannedCount}</b> 条
                    </span>
                    <Icon name="arrow-right" size={13} color="var(--text-300)" />
                    <span className="sdt-funnel-step is-cut">
                      <Icon name="filter-x" size={13} />
                      过滤无关 / 噪音 <b className="mono">{doc.noiseFiltered}</b> 条
                    </span>
                    <Icon name="arrow-right" size={13} color="var(--text-300)" />
                    <span className="sdt-funnel-step is-keep">
                      <Icon name="sparkles" size={13} />
                      保留有效信息 <b className="mono">{keptCount}</b> 条
                    </span>
                  </div>
                </>
              )}

              <div className="sdt-doc-acts">
                {!manager && <span className="sdt-gate-block"><Icon name="lock" size={12} />仅管理层可发起蒸馏 / 送入转换</span>}
                <Button
                  variant="secondary"
                  icon={doc.status !== "empty" ? "rotate-cw" : "play"}
                  disabled={!manager}
                  onClick={() => setLaunchOpen((v) => !v)}
                >
                  {doc.status !== "empty" ? "重新蒸馏" : "发起蒸馏"}
                </Button>
                <Button
                  variant="primary"
                  icon="send"
                  disabled={!canHandoff}
                  onClick={() => setConfirm({ type: "handoff" })}
                >
                  送入转换工作台
                </Button>
              </div>

              {/* 已送入转换：链路状态条 + 跳转转换工作台 */}
              {doc.status === "handed_off" && (
                <div className="sdt-handoff">
                  <Icon name="send" size={14} color="var(--blue-primary)" />
                  <span className="sdt-handoff-txt">
                    本文档已送入转换工作台 · 会话 <b className="mono">{doc.handoffSessionId}</b>（{fmtDateTime(doc.handoffAt)}）。后续在转换工作台做业务处理与细分领域划分。
                  </span>
                  <button className="sdt-handoff-go" onClick={() => onNavigate && onNavigate("strategy-convert")}>
                    前往转换工作台 <Icon name="arrow-right" size={12} />
                  </button>
                </div>
              )}
            </section>

            {/* 发起蒸馏面板（折叠）：整体蒸馏，只需补时间窗 → 预估 → 开始蒸馏 */}
            {launchOpen && manager && (
              <section className="sdt-card sdt-launch" data-testid="distill-launch-card">
                <div className="sdt-card-head">
                  <span className="sdt-card-t"><Icon name="play" size={15} color="var(--text-500)" />{doc.status !== "empty" ? "重新蒸馏" : "发起蒸馏"} · 整体</span>
                  <button className="sdt-launch-x" aria-label="收起" onClick={() => setLaunchOpen(false)}><Icon name="x" size={14} /></button>
                </div>
                <div className="sdt-gate">
                  <div className="sdt-gate-col">
                    <div className="sdt-gate-k">蒸馏范围</div>
                    <div className="sdt-gate-est">
                      <Icon name="globe" size={13} color="var(--text-400)" />
                      全部业务方向 · 全量会议
                    </div>
                  </div>
                  <div className="sdt-gate-div" />
                  <div className="sdt-gate-col">
                    <div className="sdt-gate-k">时间周期</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <input type="date" className="sdt-sel" aria-label="开始日期" value={range.dateFrom}
                        onChange={(e) => setRange({ ...range, dateFrom: e.target.value })} />
                      <span className="sdt-gate-note">至</span>
                      <input type="date" className="sdt-sel" aria-label="结束日期" value={range.dateTo}
                        onChange={(e) => setRange({ ...range, dateTo: e.target.value })} />
                    </div>
                    {!rangeValid && <div className="sdt-gate-block">开始日期需早于结束日期</div>}
                  </div>
                </div>
                <div className="sdt-gate-act" style={{ justifyContent: "space-between", borderTop: "1px solid var(--border-200)", paddingTop: 12, marginTop: 4 }}>
                  <span className="sdt-gate-est" data-testid="distill-estimate">
                    <Icon name="calculator" size={13} color="var(--text-400)" />
                    {estimating
                      ? "预估中…"
                      : estimate
                        ? <>命中会议 <b className="mono">{estimate.meetingCount}</b> 场 · 预估 <b className="mono">{formatTokens(estimate.estTokens)}</b> token / <b className="mono">{formatCurrency(estimate.estCostYuan)}</b></>
                        : "补全时间周期后给出预估"}
                    <span className="sdt-est-tag">预估</span>
                  </span>
                  <Button variant="primary" icon="play" disabled={!canLaunch} onClick={() => setConfirm({ type: "launch" })}>开始蒸馏</Button>
                </div>
              </section>
            )}

            {/* 蒸馏运行：拉取→抽取→折叠 + 成本 */}
            {globalRuns.length > 0 && (
              <section className="sdt-card" data-testid="distill-runs-card">
                <div className="sdt-card-head">
                  <span className="sdt-card-t"><Icon name="history" size={15} color="var(--text-500)" />蒸馏运行</span>
                  {hasActiveRun && <span className="sd-lnav-badge"><Icon name="loader-2" size={11} className="spin" />运行中 · 自动刷新</span>}
                </div>
                <div className="sdt-list">
                  {globalRuns.map((run) => (
                    <div key={run.runId} className="sdt-row sdt-row-static" data-testid={`distill-run-${run.runId}`}>
                      <span className="sdt-row-month mono">{run.dateFrom} ~ {run.dateTo}</span>
                      <span className="sdt-row-stmt mono" style={{ fontSize: 12, color: "var(--text-500)" }}>
                        拉取 {run.pull.completed}/{run.pull.total} · 抽取 {run.extract.completed}/{run.extract.total} · 折叠 {run.fold.completed}/{run.fold.total}
                      </span>
                      <span className="sdt-count">
                        <Icon name="receipt" size={11} color="var(--text-400)" />
                        {run.actualCostYuan !== "0" ? formatCurrency(run.actualCostYuan) : `待结算 · ${run.meetingCount} 场`}
                      </span>
                      <span className={`sdt-status sdt-status-${RUN_STATUS_META[run.status].cls}`}>
                        <Icon name={RUN_STATUS_META[run.status].icon} size={11} className={run.status === "running" ? "spin" : undefined} />
                        {RUN_STATUS_META[run.status].label}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 文档正文：按议题聚合的有效信息（可按业务方向筛选查看） */}
            {doc.status !== "empty" ? (
              <section className="sdt-card">
                <div className="sdt-card-head">
                  <span className="sdt-card-t"><Icon name="file-text" size={15} color="var(--text-500)" />蒸馏文档正文</span>
                  {filterDir ? (
                    <button className="sdt-filter-chip" onClick={() => setDirFilter("all")}>
                      <DirTag id={filterDir.id} dirById={dirById} />
                      仅看 {filterDir.name} 相关 · <b>{visibleSections.reduce((s, sec) => s + sec.points.length, 0)} 条</b>
                      <Icon name="x" size={12} />
                    </button>
                  ) : (
                    <span className="sdt-doc-hint">点任一信息可查引用溯源 · 左栏可按方向筛选</span>
                  )}
                </div>
                <div className="sdt-secs">
                  {visibleSections.map((sec: any, i: number) => (
                    <div className="sdt-sec" key={sec.id}>
                      <div className="sdt-sec-head">
                        <span className="sdt-sec-no mono">{String(i + 1).padStart(2, "0")}</span>
                        <span className="sdt-sec-title">{sec.title}</span>
                        <span className="sdt-sec-n mono">{sec.points.length} 条</span>
                      </div>
                      <p className="sdt-sec-sum">{sec.summary}</p>
                      <div className="sdt-points">
                        {sec.points.map((pt: any) => (
                          <button key={pt.id} className="sdt-point" onClick={() => setDrawer({ point: pt, sectionTitle: sec.title })}>
                            <SignalBadge signal={pt.signalType} />
                            <span className="sdt-point-text">{pt.text}</span>
                            <span className="sdt-point-dirs">
                              {(pt.directionIds || []).map((id: string) => <DirTag key={id} id={id} dirById={dirById} />)}
                            </span>
                            <span className="sdt-point-cite">
                              <Icon name={manager ? "quote" : "lock"} size={11} color="var(--text-400)" />
                              {pt.citations.length}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : (
              <section className="sdt-card">
                <EmptyState
                  glyph="file-plus"
                  title="尚未蒸馏"
                  desc="选择时间周期发起一次整体蒸馏，系统会把全部会议纪要里与业务方向无关的噪音过滤掉，只保留有效信息、按议题聚合成一份整体文档。"
                />
                {manager && !launchOpen && (
                  <div style={{ display: "flex", justifyContent: "center", marginTop: 4 }}>
                    <Button variant="primary" icon="play" onClick={() => setLaunchOpen(true)}>发起蒸馏</Button>
                  </div>
                )}
              </section>
            )}
          </main>
        </div>
      )}

      <EvidenceDrawer point={drawer?.point || null} sectionTitle={drawer?.sectionTitle || ""} manager={manager} dirById={dirById} onClose={() => setDrawer(null)} />

      <ConfirmModal
        open={!!confirm && confirm.type === "launch"}
        icon="play"
        title="确认发起整体蒸馏"
        confirmText="确认发起"
        pending={confirmPending}
        onClose={() => setConfirm(null)}
        onConfirm={launchRun}
      >
        <p>蒸馏范围：<b>全部业务方向 · 全公司全量会议</b></p>
        <p>时间周期：<b className="mono">{range.dateFrom} ~ {range.dateTo}</b></p>
        {estimate && (
          <p>命中会议 <b className="mono">{estimate.meetingCount}</b> 场，预估 <b className="mono">{formatTokens(estimate.estTokens)}</b> token / 约 <b className="mono">{formatCurrency(estimate.estCostYuan)}</b>。</p>
        )}
        <p className="sdt-modal-note">蒸馏按 拉取 → 抽取 → 折叠 三阶段推进；把与业务方向无关的噪音过滤掉，产出一份整体蒸馏文档后可送入转换工作台。费用以网关计费实测为准。</p>
      </ConfirmModal>

      <ConfirmModal
        open={!!confirm && confirm.type === "handoff"}
        icon="send"
        title="送入转换工作台"
        confirmText="确认送入"
        pending={confirmPending}
        onClose={() => setConfirm(null)}
        onConfirm={handoffDoc}
      >
        <p>把 <b>整体蒸馏文档</b> 作为前置输入，送入转换工作台。</p>
        <p className="sdt-modal-note">送入后由转换工作台做业务处理与细分划分；本文档状态变为「已送入转换」。</p>
      </ConfirmModal>
    </div>
  );
}

Object.assign(window, { StrategyDistillPage });
})();
