/* ============================================================
   战略日更 · 日更与版本 — pages_b10_daily.tsx
   ------------------------------------------------------------
   定位（先总结·再设计重构 · 2026-06）：每日【维护】一份已发布的顶层战略文档，
     与「转换工作台」（一次性【生产】战略文档）共用同一人机协作范式——先总结、再设计：
       · 阶段①「总结」· AI 守夜人(总结)：对最新会议纪要对照基线，忠实总结「会对战略文档
         产生哪些影响」（强化既有 / 浮现新方向 / 衰减废止），过滤噪音；人逐条【确认 / 排除】。
       · 阶段②「设计」· AI 守夜人(设计)：对已确认成立的影响，调研外部信息 + 设计思考，设计出
         具体节点变更（新增 / 修改 / 废止）并就拿不准处【设计反问】；人逐条【采纳 / 拒绝 / 修订 / 答复】。
     采纳的变更【发布为新版本】，相邻 diff【传导至「战略意图识别」】，按不同项目集分别识别影响。
   页面契约：
     · 上游：会议纪要库（夜间增量）+ 转换工作台发布的战略基线。
     · 下游：战略意图识别（消费相邻版本 diff，按项目集分别识别影响）。
     · 数据/接口：pages_b10_daily_data.jsx（getStrategyDailyWatch / listStrategyDailyImpacts /
       reviseStrategyDailyDesign / answerStrategyDailyQuestion / publishStrategyDailyVersion /
       listStrategyDailyRuns / listStrategyVersions / getStrategyVersionDiff / getStrategyIntentPropagation）。
       枚举/选择器：DAILY_IMPACT_KIND / DAILY_KIND_META / DAILY_RUN_META / DAILY_SEVERITY_META /
       DAILY_LAYER_LABELS / dailyIntentPropagationOf（均挂 window）。
   加载：<script data-presets="typescript,react">；依赖（React/Icon/Button/Breadcrumb/
     FeedbackEntry/api/refreshIcons）走全局。
   ============================================================ */
(function () {

const LAYER_LABELS = (window as any).DAILY_LAYER_LABELS as Record<string, string>;
const IMPACT_KIND = (window as any).DAILY_IMPACT_KIND as Record<string, { label: string; icon: string; cls: string; hint: string }>;
const KIND_META = (window as any).DAILY_KIND_META as Record<string, { label: string; icon: string; cls: string; sign: string }>;
const RUN_META = (window as any).DAILY_RUN_META as Record<string, { label: string; icon: string; cls: string }>;
const SEVERITY_META = (window as any).DAILY_SEVERITY_META as Record<string, { label: string; cls: string }>;

function fmtDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const m = value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  return m ? `${m[1]} ${m[2]}` : value;
}

function isManager(me: any): boolean {
  return me?.canCharter === true;
}

function errorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const maybe = error as { message?: string };
    if (maybe.message) return maybe.message;
  }
  return "日更数据加载失败，请稍后重试";
}

/* 优先级标签（语义档 1-5，与转换工作台同口径，不用星标）。 */
function PriorityTag({ n }: { n: number }) {
  return <span className={`sd-pritag sd-pritag-p${n}`} title={`优先级 ${n} / 5`}>优先级 {n}</span>;
}

/* 阶段角色 chip（先总结再设计的两个 AI 守夜人分身，对齐转换工作台 summarizer/designer）。 */
function WatchSummarizer() {
  return <span className="sd-stage-ai summarizer"><Icon name="scan-text" size={11} />AI · 总结</span>;
}
function WatchDesigner() {
  return <span className="sd-stage-ai designer"><Icon name="pen-tool" size={11} />AI · 设计</span>;
}

/* —— 阶段条（总结 → 设计），完全沿用转换工作台 sd-stagebar 视觉 —— */
/* —— 阶段条（总结 → 设计）：兼作就地切换的 Tab。点击切换工作区，阶段完成态由 phase 派生；
   设计页签需「有已确认影响」(designReady) 才解锁。完全沿用转换工作台 sd-stagebar 视觉。 */
function DailyStageBar({ phase, active, designReady, onPick }: {
  phase: "summarize" | "design" | "done";
  active: "summarize" | "design"; designReady: boolean;
  onPick: (s: "summarize" | "design") => void;
}) {
  const sumDone = phase !== "summarize";
  return (
    <div className="sd-stagebar" role="tablist">
      <button type="button" role="tab" aria-selected={active === "summarize"}
        className={`sd-stage${active === "summarize" ? " on" : sumDone ? " done" : ""}`}
        onClick={() => onPick("summarize")}>
        <span className="sd-stage-num mono">①</span>
        <div className="sd-stage-main">
          <span className="sd-stage-t">总结阶段<WatchSummarizer /></span>
          <span className="sd-stage-s">
            {phase === "summarize"
              ? <><Icon name="wifi-off" size={11} />对照基线忠实总结最新纪要的影响，不联网、不做设计</>
              : <><Icon name="circle-check" size={11} color="var(--success)" />影响已逐条确认</>}
          </span>
        </div>
        {sumDone && <Icon name="circle-check" size={15} color="var(--success)" />}
      </button>
      <Icon name="chevron-right" size={15} />
      <button type="button" role="tab" aria-selected={active === "design"} disabled={!designReady}
        className={`sd-stage${active === "design" ? " on" : phase === "done" && designReady ? " done" : !designReady ? " dim" : ""}`}
        onClick={() => designReady && onPick("design")}>
        <span className="sd-stage-num mono">②</span>
        <div className="sd-stage-main">
          <span className="sd-stage-t">设计阶段<WatchDesigner /></span>
          <span className="sd-stage-s">
            {phase === "design"
              ? <><Icon name="globe" size={11} />调研外部信息 + 设计思考，提出节点变更，发布前需你审定</>
              : phase === "done" && designReady
                ? <><Icon name="circle-check" size={11} color="var(--success)" />设计已审定</>
                : "影响确认后进入"}
          </span>
        </div>
        {phase === "done" && designReady && <Icon name="circle-check" size={15} color="var(--success)" />}
      </button>
    </div>
  );
}

/* —— 今日守夜结论（hero）：对照基线，当前处理日的纪要要不要动战略文档？ —— */
function WatchHero({ watch, summarized, confirmed, adopted, activeDate, pendingCount }: { watch: any; summarized: number; confirmed: number; adopted: number; activeDate: string | null; pendingCount: number }) {
  const allClear = !activeDate;
  const cls = allClear ? "stable" : "active";
  return (
    <section className={`sdy-hero ${cls}`} data-testid="watch-hero">
      <div className="sdy-hero-l">
        <span className="sdy-hero-ico">
          <Icon name={allClear ? "shield-check" : "git-pull-request-arrow"} size={22} color={allClear ? "var(--success)" : "var(--blue-primary)"} />
        </span>
        <div className="sdy-hero-main">
          <div className="sdy-hero-row">
            <h2 className="sdy-hero-title">
              {allClear ? "日更已全部处理 · 战略文档保持最新" : `处理 ${activeDate} 的日更 · 总结出 ${summarized} 项影响`}
            </h2>
            <WatchSummarizer />
          </div>
          <div className="sdy-hero-meta">
            {!allClear && <span><Icon name="layers" size={12} color="var(--text-400)" />待处理 <b className="mono">{pendingCount}</b> 天</span>}
            <span><Icon name="files" size={12} color="var(--text-400)" />扫描新纪要 <b className="mono">{watch.scannedMinutes}</b> 篇</span>
            <span><Icon name="git-branch" size={12} color="var(--text-400)" />对照基线 <b className="mono">v{watch.baselineVersion}</b></span>
            <span><Icon name="check-check" size={12} color="var(--text-400)" />已确认影响 <b className="mono">{confirmed}</b></span>
            <span><Icon name="package-check" size={12} color="var(--text-400)" />已采纳变更 <b className="mono">{adopted}</b></span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* 触发证据（新纪要原文）。 */
function Evidence({ items }: { items: Array<{ minuteId: string; date: string; quote: string }> }) {
  return (
    <div className="sdy-evi">
      {items.map((e) => (
        <div key={`${e.minuteId}-${e.date}`} className="sdy-evi-row">
          <Icon name="file-text" size={12} color="var(--text-400)" />
          <span className="sdy-evi-id mono">{e.minuteId}</span>
          <span className="sdy-evi-date mono">{e.date}</span>
          <blockquote className="sdy-evi-q">{e.quote}</blockquote>
        </div>
      ))}
    </div>
  );
}

/* —— 阶段① 影响判断卡（AI 守夜人·总结 · 你确认 / 排除）—— */
function ImpactCard({ impact, state, adjusting, adjustText, onAdjustText, onAdjustOpen, onAdjustSubmit, onConfirm, onExclude, onReopen }: {
  impact: any; state: "confirmed" | "excluded" | null;
  adjusting: boolean; adjustText: string; onAdjustText: (v: string) => void;
  onAdjustOpen: (id: string | null) => void; onAdjustSubmit: (i: any) => void;
  onConfirm: (i: any) => void; onExclude: (i: any) => void; onReopen: (i: any) => void;
}) {
  const km = IMPACT_KIND[impact.impactKind];
  // 排除二步确认（防误触）：对齐转换工作台候选事实「删除」的 deleteArm 两步交互，不另造交互模式。
  const [armExclude, setArmExclude] = React.useState(false);
  return (
    <div className={`sdy-impact ${km.cls}${state ? " " + state : ""}`} data-testid={`impact-${impact.id}`}>
      <div className="sdy-impact-top">
        <span className={`sdy-impact-kind ${km.cls}`}><Icon name={km.icon} size={11} />{km.label}</span>
        <span className="sdy-delta-layer">{LAYER_LABELS[impact.targetLayer] ?? impact.targetLayer}</span>
        <span className="sdy-impact-node">{impact.targetNode}</span>
        <span className="sdy-impact-src small"><Icon name="presentation" size={11} color="var(--text-400)" />{impact.minuteTitle} · {impact.minuteDate}</span>
        {state === "confirmed" && <span className="sd-qhandled ok"><Icon name="check" size={11} />影响成立</span>}
        {state === "excluded" && <span className="sd-qhandled">已删除</span>}
      </div>
      <div className="sdy-impact-sum">{impact.summary}</div>
      <div className="sdy-delta-evi-head"><Icon name="quote" size={11} color="var(--text-400)" />触发证据 · {impact.evidence.length} 处</div>
      <Evidence items={impact.evidence} />
      {impact.summaryRevised && (
        <div className="sdy-revised"><Icon name="sparkles" size={12} color="var(--ai)" />AI 已按你的调整重新总结，确认前可再核对</div>
      )}
      {state ? (
        <div className="sdy-delta-acts">
          <button className="sdy-reopen" onClick={() => onReopen(impact)}><Icon name="rotate-ccw" size={12} />重新判定</button>
        </div>
      ) : adjusting ? (
        <div className="sdy-delta-edit">
          <textarea className="sd-ta" rows={2} placeholder="写下调整口径，AI 据此重新总结本条影响…" value={adjustText} onChange={(e) => onAdjustText(e.target.value)} />
          <div className="sdy-delta-acts">
            <Button variant="primary" size="sm" icon="sparkles" disabled={!adjustText.trim()} onClick={() => onAdjustSubmit(impact)}>让 AI 调整</Button>
            <Button variant="ghost" size="sm" onClick={() => onAdjustOpen(null)}>取消</Button>
          </div>
        </div>
      ) : (
        <div className="sdy-delta-acts">
          <Button variant="primary" size="sm" icon="check" onClick={() => onConfirm(impact)}>确认</Button>
          {armExclude
            ? <Button variant="danger" size="sm" icon="trash-2" onClick={() => onExclude(impact)}>再点一次确认删除</Button>
            : <Button variant="secondary" size="sm" icon="trash-2" onClick={() => setArmExclude(true)}>删除</Button>}
          <Button variant="secondary" size="sm" icon="pencil-line" onClick={() => onAdjustOpen(impact.id)}>调整</Button>
        </div>
      )}
    </div>
  );
}

/* 设计变更前/后对照（modify）或单侧内容（add=新内容 / retire=废止内容）。 */
function DeltaBody({ design }: { design: any }) {
  if (design.kind === "modify" && design.before && design.after) {
    return (
      <div className="sdy-ba">
        <div className="sdy-ba-row before"><span className="sdy-ba-k">变更前</span><span className="sdy-ba-v"><b>定义</b>{design.before.definition}<br /><b>价值判断</b>{design.before.valueJudgment}</span></div>
        <div className="sdy-ba-row after"><span className="sdy-ba-k">变更后</span><span className="sdy-ba-v"><b>定义</b>{design.after.definition}<br /><b>价值判断</b>{design.after.valueJudgment}</span></div>
      </div>
    );
  }
  const one = design.kind === "add" ? design.after : design.before;
  if (!one) return null;
  return (
    <div className="sdy-ba">
      <div className={`sdy-ba-row ${design.kind === "add" ? "after" : "before"}`}>
        <span className="sdy-ba-k">{design.kind === "add" ? "新增内容" : "废止内容"}</span>
        <span className="sdy-ba-v"><b>定义</b>{one.definition}<br /><b>价值判断</b>{one.valueJudgment}</span>
      </div>
    </div>
  );
}

/* 外部调研（设计阶段联网，区别于总结阶段不联网）。 */
function ResearchBlock({ items }: { items: Array<{ provider: string; query: string; finding: string }> }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="sdy-research">
      <div className="sdy-research-head"><Icon name="globe" size={11} color="var(--ai)" />外部调研 · {items.length} 条</div>
      {items.map((r, i) => (
        <div key={i} className="sdy-research-row">
          <span className="sdy-provider">{r.provider}</span>
          <span className="sdy-research-q mono">{r.query}</span>
          <span className="sdy-research-f">{r.finding}</span>
        </div>
      ))}
    </div>
  );
}

/* —— 阶段② 设计变更卡（AI 守夜人·设计 · 你采纳 / 拒绝 / 修订；含设计反问）—— */
function DesignCard({ impact, state, editing, editText, onEditText, answerText, onAnswerText, onAdopt, onReject, onReopen, onEditOpen, onReviseSubmit, onAnswerSubmit }: {
  impact: any; state: "adopted" | "rejected" | null;
  editing: boolean; editText: string; onEditText: (v: string) => void;
  answerText: string; onAnswerText: (v: string) => void;
  onAdopt: (i: any) => void; onReject: (i: any) => void; onReopen: (i: any) => void;
  onEditOpen: (id: string | null) => void; onReviseSubmit: (i: any) => void; onAnswerSubmit: (i: any) => void;
}) {
  const d = impact.design;
  const meta = KIND_META[d.kind];
  if (state) {
    return (
      <div className={`sdy-delta done ${meta.cls}`} data-testid={`design-${impact.id}`}>
        <span className={`sdy-delta-sign ${meta.cls}`}>{meta.sign}</span>
        <span className={`sdy-delta-name${state === "rejected" ? " struck" : ""}`}>{impact.targetNode}</span>
        <span className="sd-qhandled">{state === "adopted" ? "已采纳" : "已拒绝"}</span>
        <button className="sdy-reopen" onClick={() => onReopen(impact)}><Icon name="rotate-ccw" size={12} />撤回决策</button>
      </div>
    );
  }
  const answered = !!d.answer;
  return (
    <div className={`sdy-delta ${meta.cls}`} data-testid={`design-${impact.id}`}>
      <div className="sdy-delta-top">
        <span className={`sd-kind ${meta.cls}`}><Icon name={meta.icon} size={11} />{meta.label}</span>
        <span className="sdy-delta-layer">{LAYER_LABELS[impact.targetLayer] ?? impact.targetLayer}</span>
        <span className="sdy-delta-name">{impact.targetNode}</span>
        <PriorityTag n={d.priority} />
      </div>
      <div className="sdy-delta-sum"><b className="sdy-rationale-k">设计依据</b>{d.rationale}</div>
      <ResearchBlock items={d.research} />
      <DeltaBody design={d} />

      {/* 设计反问：AI 拿不准处向人提问；人答复后写入会话留痕供 AI 修订（对齐转换工作台 ④ 反问） */}
      {d.question && (
        <div className="sdy-q" data-testid={`design-q-${impact.id}`}>
          <div className="sdy-q-head"><Icon name="circle-help" size={12} color="var(--ai)" />设计反问</div>
          <div className="sdy-q-body">{d.question}</div>
          {answered ? (
            <div className="sdy-q-done">
              <div className="t-micro" style={{ color: "var(--text-400)" }}>你的答复 · 已写入会话留痕</div>
              <div className="sdy-q-ans">{d.answer}</div>
            </div>
          ) : (
            <div className="sdy-q-edit">
              <textarea className="sd-ta" rows={2} placeholder="写下你的判断与依据，AI 据此修订设计…" value={answerText} onChange={(e) => onAnswerText(e.target.value)} />
              <div className="sdy-delta-acts">
                <Button variant="secondary" size="sm" icon="send" disabled={!answerText.trim()} onClick={() => onAnswerSubmit(impact)}>提交答复</Button>
              </div>
            </div>
          )}
        </div>
      )}

      {d.revised && (
        <div className="sdy-revised"><Icon name="sparkles" size={12} color="var(--ai)" />AI 已按你的意见修订设计，确认后即采纳</div>
      )}
      {editing ? (
        <div className="sdy-delta-edit">
          <textarea className="sd-ta" rows={2} placeholder="写下修订意见，AI 据此改写本条设计…" value={editText} onChange={(e) => onEditText(e.target.value)} />
          <div className="sdy-delta-acts">
            <Button variant="primary" size="sm" icon="sparkles" disabled={!editText.trim()} onClick={() => onReviseSubmit(impact)}>让 AI 修订</Button>
            <Button variant="ghost" size="sm" onClick={() => onEditOpen(null)}>取消</Button>
          </div>
        </div>
      ) : (
        <div className="sdy-delta-acts">
          <Button variant="primary" size="sm" icon="check" onClick={() => onAdopt(impact)}>采纳</Button>
          <Button variant="secondary" size="sm" icon="x" onClick={() => onReject(impact)}>拒绝</Button>
          <Button variant="secondary" size="sm" icon="pen-line" onClick={() => onEditOpen(impact.id)}>修改</Button>
        </div>
      )}
    </div>
  );
}

/* —— 版本轨 —— */
function VersionRail({ versions, activeVersion, onPick }: { versions: any[]; activeVersion: string | null; onPick: (v: string) => void }) {
  const diffCount = (nd: any) => (nd?.added.length ?? 0) + (nd?.changed.length ?? 0) + (nd?.removed.length ?? 0);
  return (
    <div className="sdy-rail" data-testid="version-timeline">
      <div className="sdy-rail-head small">版本轨 · 点选查看与前一版的 diff</div>
      {versions.map((version, index) => {
        const hasPrev = index < versions.length - 1;
        const active = activeVersion === version.version;
        return (
          <button key={version.id} className={`sdy-ver${active ? " on" : ""}${hasPrev ? "" : " first"}`} disabled={!hasPrev}
            onClick={() => hasPrev && onPick(version.version)} title={hasPrev ? `查看 ${version.version} 与前一版 diff` : "初版无前序版本"}>
            <span className="sdy-ver-tag mono">{version.version}</span>
            <span className="sdy-ver-main">
              <span className="sdy-ver-date">{fmtDateTime(version.publishedAt)}{index === 0 && <em className="sdy-cur">当前</em>}</span>
              <span className="sdy-ver-by small">{version.publishedBy} · {diffCount(version.nodeDiff)} 项变更</span>
            </span>
            {hasPrev && <Icon name="git-compare" size={13} color={active ? "var(--blue-primary)" : "var(--text-400)"} />}
          </button>
        );
      })}
    </div>
  );
}

function DiffRow({ kind, name, layer, before, after, open, onToggle }: {
  kind: "added" | "changed" | "removed"; name: string; layer: string;
  before?: any; after?: any; open?: boolean; onToggle?: () => void;
}) {
  const sign = kind === "added" ? "+" : kind === "changed" ? "±" : "−";
  const label = kind === "added" ? "新增" : kind === "changed" ? "修改" : "废止";
  const cls = kind === "added" ? "add" : kind === "changed" ? "chg" : "del";
  return (
    <>
      <div className={`sdy-dn ${kind}`} role={kind === "changed" ? "button" : undefined} onClick={kind === "changed" ? onToggle : undefined}>
        <span className={`sdy-dn-sign ${cls}`}>{sign}</span>
        <span className="sdy-dn-layer">{layer}</span>
        <span className={`sdy-dn-name${kind === "removed" ? " struck" : ""}`}>{name}</span>
        <span className={`sdy-dn-st ${cls}`}>{label}</span>
      </div>
      {kind === "changed" && open && before && after && (
        <div className="sdy-ba">
          <div className="sdy-ba-row before"><span className="sdy-ba-k">变更前</span><span className="sdy-ba-v"><b>定义</b>{before.definition}<br /><b>价值判断</b>{before.valueJudgment}</span></div>
          <div className="sdy-ba-row after"><span className="sdy-ba-k">变更后</span><span className="sdy-ba-v"><b>定义</b>{after.definition}<br /><b>价值判断</b>{after.valueJudgment}</span></div>
        </div>
      )}
      {kind === "added" && after && (
        <div className="sdy-ba"><div className="sdy-ba-row after"><span className="sdy-ba-k">节点内容</span><span className="sdy-ba-v"><b>定义</b>{after.definition}<br /><b>价值判断</b>{after.valueJudgment}</span></div></div>
      )}
    </>
  );
}

function DiffView({ diff }: { diff: any }) {
  const [openChanged, setOpenChanged] = React.useState<string | null>(null);
  if (!diff) return <div className="sdy-search-empty">暂无可查看的相邻版本 diff。</div>;
  const s = { added: diff.diff.added.length, changed: diff.diff.changed.length, removed: diff.diff.removed.length };
  return (
    <div className="sdy-diff">
      <div className={`sdy-pushed${diff.pushedAt ? "" : " wait"}`}>
        <Icon name={diff.pushedAt ? "circle-check" : "clock-3"} size={13} color={diff.pushedAt ? "var(--success)" : "var(--warning)"} />
        {diff.pushedAt
          ? <>此 diff（{diff.previousVersion ?? "初始"}→{diff.version}）已作为战略输入推送「战略意图识别」 · {fmtDateTime(diff.pushedAt)}</>
          : <>待推送意图识别 · 将随夜间 run 推送</>}
        <span className="sdy-diff-stats mono">+{s.added} ±{s.changed} −{s.removed}</span>
      </div>
      <div className="sdy-tree">
        {diff.diff.added.map((item: any) => <DiffRow key={item.id} kind="added" name={item.name} layer={LAYER_LABELS[item.type]} after={item} />)}
        {diff.diff.changed.map((item: any) => <DiffRow key={item.nodeId} kind="changed" name={item.after.name} layer={LAYER_LABELS[item.after.type]} before={item.before} after={item.after} open={openChanged === item.nodeId} onToggle={() => setOpenChanged(openChanged === item.nodeId ? null : item.nodeId)} />)}
        {diff.diff.removed.map((item: any) => <DiffRow key={item.id} kind="removed" name={item.name} layer={LAYER_LABELS[item.type]} />)}
        {!s.added && !s.changed && !s.removed && <div className="sdy-search-empty">该版本无节点级变化。</div>}
      </div>
    </div>
  );
}

/* —— 传导至「战略意图识别」：把所选版本的 diff 按【不同项目集】分别识别影响 —— */
function PropagationView({ prop, version }: { prop: any; version: string | null }) {
  if (!prop || !prop.items || prop.items.length === 0) {
    return <div className="sdy-search-empty">该版本 diff 暂无项目集级识别结果（或尚未传导）。</div>;
  }
  return (
    <div className="sdy-prop">
      <div className={`sdy-pushed${prop.pushedAt ? "" : " wait"}`}>
        <Icon name={prop.pushedAt ? "radio" : "clock-3"} size={13} color={prop.pushedAt ? "var(--blue-primary)" : "var(--warning)"} />
        {prop.pushedAt
          ? <>v{version} 的 diff 已传导至「战略意图识别」 · 按 {prop.items.length} 个项目集分别识别影响 · {fmtDateTime(prop.pushedAt)}</>
          : <>待传导 · 发布后随夜间 run 推送至意图识别</>}
      </div>
      <div className="sdy-prop-grid">
        {prop.items.map((pf: any) => (
          <div key={pf.id} className={`sdy-prop-pf ${pf.cls}`}>
            <div className="sdy-prop-pf-head">
              <span className={`sdy-prop-dot ${pf.cls}`} />
              <span className="sdy-prop-pf-name">{pf.name}</span>
              <span className="sdy-prop-pf-owner small">负责人 {pf.owner}</span>
              <span className="sdy-prop-pf-n mono">{pf.rows.length}</span>
            </div>
            <div className="sdy-prop-rows">
              {pf.rows.map((r: any, i: number) => (
                <div key={i} className="sdy-prop-row">
                  <span className={`sdy-prop-sign ${r.changeSign === "+" ? "add" : r.changeSign === "−" ? "del" : "chg"}`}>{r.changeSign}</span>
                  <div className="sdy-prop-main">
                    <div className="sdy-prop-node">{r.node}<i className={`sdy-sev ${r.severity}`}>影响 {SEVERITY_META[r.severity].label}</i></div>
                    <div className="sdy-prop-intent">{r.intent}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* —— 积压提醒条：有 N 天日更待处理 · 一键跳到最早一天（强制从远到近逐日处理）—— */
function BacklogBanner({ pendingCount, earliestDate, activeDate, viewing, onProcessEarliest }: {
  pendingCount: number; earliestDate: string | null; activeDate: string | null;
  viewing: boolean; onProcessEarliest: () => void;
}) {
  if (pendingCount <= 0) {
    return (
      <div className="sdy-backlog ok" data-testid="backlog-banner">
        <Icon name="circle-check" size={15} color="var(--success)" />
        <span className="sdy-backlog-txt">日更已全部处理完毕 · 没有积压</span>
      </div>
    );
  }
  return (
    <div className="sdy-backlog" data-testid="backlog-banner">
      <Icon name="layers" size={15} color="var(--warning)" />
      <span className="sdy-backlog-txt">
        有 <b className="mono">{pendingCount}</b> 天日更待处理 · 请从最早 <b className="mono">{earliestDate}</b> 起逐日处理
      </span>
      <Button variant="primary" size="sm" icon="play"
        onClick={onProcessEarliest}
        disabled={!viewing && !!activeDate && pendingCount > 0 ? false : false}>
        {viewing ? "回到待处理" : `处理最早一天 · ${earliestDate ?? ""}`}
      </Button>
    </div>
  );
}

/* —— 单日只读回看：展示某「已处理」日做过的确认 / 采纳决策（不可编辑）—— */
function DayReview({ date, impacts, impactState, designState, onBack }: {
  date: string; impacts: any[];
  impactState: Record<string, string>; designState: Record<string, string>;
  onBack: () => void;
}) {
  return (
    <section className="sdt-card sdy-sec" data-testid="day-review">
      <div className="sdt-card-head">
        <span className="sdt-card-t"><Icon name="history" size={15} color="var(--text-500)" />回看 {date} 的处理决策 · 只读</span>
        <Button variant="ghost" size="sm" icon="arrow-left" onClick={onBack}>返回当前待处理</Button>
      </div>
      <div className="sdy-review">
        {impacts.map((impact) => {
          const ist = impactState[impact.id];
          const dst = designState[impact.id];
          const km = IMPACT_KIND[impact.impactKind];
          return (
            <div key={impact.id} className="sdy-review-row" data-testid={`review-${impact.id}`}>
              <span className={`sdy-impact-kind ${km.cls}`}><Icon name={km.icon} size={11} />{km.label}</span>
              <span className="sdy-review-node">{impact.targetNode}</span>
              <span className="sdy-review-sep">·</span>
              {ist === "confirmed"
                ? <span className="sd-qhandled ok"><Icon name="check" size={11} />影响成立</span>
                : <span className="sd-qhandled">已删除</span>}
              {ist === "confirmed" && dst && (
                <span className={`sd-qhandled ${dst === "adopted" ? "ok" : ""}`}>
                  <Icon name={dst === "adopted" ? "package-check" : "x"} size={11} />{dst === "adopted" ? "已采纳" : "已拒绝"}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* —— 扫描记录面板：滚动到底自动懒加载 + 快速跳到某一天 + 行内处理 / 回看 / 锁定。
   changes 日（队列）按从远到近强制顺序：仅最早未处理一天可处理，晚的锁定；已处理可只读回看。 */
function ScanRecords({ records, hasMore, loadingMore, onLoadMore, batchDates, activeDate, processedDays, onProcess, onReview, dateBounds, onJump }: {
  records: any[]; hasMore: boolean; loadingMore: boolean; onLoadMore: () => void;
  batchDates: Set<string>; activeDate: string | null; processedDays: Set<string>;
  onProcess: () => void; onReview: (date: string) => void;
  dateBounds: { min: string; max: string }; onJump: (date: string) => void;
}) {
  const bodyRef = React.useRef<HTMLDivElement | null>(null);
  const rowRefs = React.useRef<Record<string, HTMLDivElement | null>>({});
  const [flashDate, setFlashDate] = React.useState<string | null>(null);
  const [jumpVal, setJumpVal] = React.useState("");

  // 滚动到底（阈值 80px）自动加载下一页
  const handleScroll = () => {
    const el = bodyRef.current;
    if (!el || loadingMore || !hasMore) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 80) onLoadMore();
  };

  // 跳转：父级确保目标日已加载后，滚动到该行并高亮闪烁
  const scrollToDate = React.useCallback((date: string) => {
    const el = bodyRef.current; const row = rowRefs.current[date];
    if (el && row) el.scrollTop = row.offsetTop - 8;
    setFlashDate(date);
    window.setTimeout(() => setFlashDate((d) => (d === date ? null : d)), 1600);
  }, []);

  const doJump = async (date: string) => {
    if (!date) return;
    setJumpVal(date);
    await onJump(date);          // 父级按需加载到包含该日
    requestAnimationFrame(() => scrollToDate(date));
  };

  return (
    <section className="sdt-card sdy-sec" data-testid="scan-records">
      <div className="sdy-rec-head">
        <span className="sdt-card-t"><Icon name="history" size={15} color="var(--text-500)" />扫描记录</span>
        <span className="sdy-rec-headspacer" />
        <label className="sdy-rec-jump">
          <Icon name="calendar-search" size={13} color="var(--text-400)" />
          <span className="small">跳到某天</span>
          <input type="date" className="sdy-rec-date" min={dateBounds.min} max={dateBounds.max}
            value={jumpVal} onChange={(e) => doJump(e.target.value)} />
        </label>
      </div>
      <div className="sdy-rec-body" ref={bodyRef} onScroll={handleScroll}>
        {records.map((rec) => {
          const meta = RUN_META[rec.status] ?? RUN_META.stable;
          const isBatch = batchDates.has(rec.date);
          const isDone = isBatch && processedDays.has(rec.date);
          const isActive = isBatch && !isDone && rec.date === activeDate;
          const isLocked = isBatch && !isDone && !isActive;
          return (
            <div key={rec.date}
              ref={(node) => { rowRefs.current[rec.date] = node; }}
              className={`sdy-rec-row${isActive ? " active" : ""}${isLocked ? " locked" : ""}${flashDate === rec.date ? " flash" : ""}`}
              data-testid={`rec-${rec.date}`}>
              <span className="sdy-log-date mono">{rec.date}</span>
              <span className={`sd-lnav-badge sdy-run-badge ${meta.cls}`}><Icon name={meta.icon} size={11} />{meta.label}</span>
              <span className="sdy-log-nums">扫描 <b>{rec.minutes}</b> 篇 · 调研 <b>{rec.research}</b> · 总结 <b>{rec.drafted}</b></span>
              <span className="sdy-log-note small">{rec.note}</span>
              <span className="sdy-rec-act">
                {isActive && <Button variant="primary" size="sm" icon="play" onClick={onProcess}>处理中 · 去处理</Button>}
                {isLocked && <span className="sdy-rec-lock"><Icon name="lock" size={12} />待 {activeDate} 完成</span>}
                {isDone && <Button variant="secondary" size="sm" icon="history" onClick={() => onReview(rec.date)}>已处理 · 回看</Button>}
              </span>
            </div>
          );
        })}
        <div className="sdy-rec-foot small">
          {loadingMore ? <><Icon name="loader-2" size={13} className="spin" />加载更多记录…</>
            : hasMore ? "下滑加载更多历史记录…"
              : "— 已到最早记录 —"}
        </div>
      </div>
    </section>
  );
}

function PublishDialog({ open, pending, items, onClose, onConfirm }: {
  open: boolean; pending: boolean; items: any[]; onClose: () => void; onConfirm: (note: string) => void;
}) {
  const [note, setNote] = React.useState("");
  if (!open) return null;
  return (
    <div className="sdt-modal-overlay" onClick={onClose}>
      <div className="sdt-modal" role="dialog" aria-modal="true" aria-label="发布为新版本" onClick={(e) => e.stopPropagation()}>
        <div className="sdt-modal-head">
          <span className="sdt-modal-ico"><Icon name="rocket" size={17} color="var(--blue-primary)" /></span>
          <div className="sdt-modal-title">发布为新版本（含 {items.length} 项变更）</div>
        </div>
        <div className="sdt-modal-body">
          <div className="sdy-pub-list">
            {items.length === 0 && <div className="sdy-pub-row"><span className="sdy-dn-sign chg">±</span>本期暂无已采纳的变更。</div>}
            {items.map((item) => (
              <div key={item.id} className="sdy-pub-row">
                <span className={`sdy-dn-sign ${KIND_META[item.design.kind].cls}`}>{KIND_META[item.design.kind].sign}</span>
                {KIND_META[item.design.kind].label} · {item.targetNode}
              </div>
            ))}
          </div>
          <textarea className="sd-ta" value={note} onChange={(e) => setNote(e.target.value)} placeholder="版本说明（记入版本轨，便于追溯本版意图）…" />
          <p className="sdt-modal-note"><Icon name="radio" size={12} color="var(--blue-primary)" />发布后新版本生效，相邻 diff 将作为战略输入传导至「战略意图识别」，按不同项目集分别识别影响。</p>
        </div>
        <div className="sdt-modal-foot">
          <Button variant="ghost" onClick={onClose}>取消</Button>
          <Button variant="primary" disabled={pending} onClick={() => onConfirm(note)}>确认发布</Button>
        </div>
      </div>
    </div>
  );
}

function StrategyDailyPage({ onNavigate }: { onNavigate?: (route: string) => void }) {
  void onNavigate;
  React.useEffect(() => { refreshIcons(); const t = setTimeout(() => { try { window.lucide && window.lucide.createIcons({ attrs: { 'stroke-width': 1.5 } }); } catch (e) {} }, 0); return () => clearTimeout(t); });

  const [me, setMe] = React.useState<any>(null);
  const [watch, setWatch] = React.useState<any>(null);
  const [portfolios, setPortfolios] = React.useState<any[]>([]);
  // 待处理日更批次（升序 = 从远到近）；每批含当天 impacts。处理状态用 processedDays 标记。
  const [dayBatches, setDayBatches] = React.useState<any[]>([]);
  // 已完成处理的日期（强制从最早一天起逐日推进）；晚的日子在更早未完成前锁定。
  const [processedDays, setProcessedDays] = React.useState<Set<string>>(new Set());
  // 只读回看的日期（点「已处理 · 回看」进入）；null = 处理当前最早未处理日。
  const [viewDate, setViewDate] = React.useState<string | null>(null);
  // 阶段① 影响处置（确认成立 / 删除）— 全局按 impact.id（各日 id 唯一，可跨日留存）
  const [impactState, setImpactState] = React.useState<Record<string, "confirmed" | "excluded">>({});
  // 阶段② 设计处置（采纳 / 拒绝）
  const [designState, setDesignState] = React.useState<Record<string, "adopted" | "rejected">>({});
  // 工作区就地切换的当前页签（① 总结 / ② 设计）；设计阶段就绪时自动前进，亦可手动回看。
  const [activeStage, setActiveStage] = React.useState<"summarize" | "design">("summarize");
  const [editId, setEditId] = React.useState<string | null>(null);
  const [editText, setEditText] = React.useState("");
  // 阶段① 「调整」态（自然语言口径 → AI 重新总结影响），对齐转换工作台候选事实「调整」。
  const [adjustId, setAdjustId] = React.useState<string | null>(null);
  const [adjustText, setAdjustText] = React.useState("");
  const [answerId, setAnswerId] = React.useState<string | null>(null);
  const [answerText, setAnswerText] = React.useState("");
  const [versions, setVersions] = React.useState<any[]>([]);
  const [activeVersion, setActiveVersion] = React.useState<string | null>(null);
  const [versionDiff, setVersionDiff] = React.useState<any>(null);
  const [propagation, setPropagation] = React.useState<any>(null);
  // 扫描记录（懒加载分页：滚动到底续拉）
  const [records, setRecords] = React.useState<any[]>([]);
  const [recordsHasMore, setRecordsHasMore] = React.useState(true);
  const [recordsLoadingMore, setRecordsLoadingMore] = React.useState(false);
  const recordsOffsetRef = React.useRef(0);
  const [publishOpen, setPublishOpen] = React.useState(false);
  const [publishPending, setPublishPending] = React.useState(false);
  const [published, setPublished] = React.useState<{ version: string; count: number } | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const manager = isManager(me);

  // 项目集名查表（供设计卡传导预告用，挂 window 给子组件取）
  const pfName = React.useCallback((id: string) => (portfolios.find((p) => p.id === id)?.name ?? id), [portfolios]);
  React.useEffect(() => { (window as any).__pfName = pfName; }, [pfName]);

  /* —— 队列派生：最早未处理日 = 当前可处理（activeDate）；晚的锁定 —— */
  const batchDates = React.useMemo(() => new Set<string>(dayBatches.map((b) => b.date)), [dayBatches]);
  const pendingDates = dayBatches.map((b) => b.date).filter((d) => !processedDays.has(d)); // 升序
  const activeDate = pendingDates[0] ?? null;
  const activeBatch = dayBatches.find((b) => b.date === activeDate) ?? null;
  const reviewBatch = viewDate ? (dayBatches.find((b) => b.date === viewDate) ?? null) : null;
  // 工作区处理的是「当前最早未处理日」的影响（只读回看时另走 DayReview）
  const impacts: any[] = activeBatch?.impacts ?? [];
  const dateBounds = { min: "2026-05-01", max: "2026-06-15" };

  /* 阶段派生（基于当前处理日 activeBatch 的影响）：影响是否全部处置 → 是否进入设计阶段。 */
  const allImpactsHandled = impacts.length > 0 && impacts.every((i) => impactState[i.id]);
  const confirmedImpacts = impacts.filter((i) => impactState[i.id] === "confirmed");
  const pendingImpacts = impacts.filter((i) => !impactState[i.id]);
  const adoptedImpacts = confirmedImpacts.filter((i) => designState[i.id] === "adopted");
  const designHandledCount = confirmedImpacts.filter((i) => designState[i.id]).length;
  const allDesignHandled = confirmedImpacts.length > 0 && designHandledCount === confirmedImpacts.length;

  const phase: "summarize" | "design" | "done" =
    !allImpactsHandled ? "summarize"
      : confirmedImpacts.length === 0 ? "done"
        : allDesignHandled ? "done" : "design";

  // 本日是否处理完毕（影响全部处置，且成立项的设计均已审定）→ 可「完成本日，处理下一天」
  const dayFullyDecided = allImpactsHandled && (confirmedImpacts.length === 0 || allDesignHandled);

  // 设计页签是否就绪：影响全部处置且至少一条成立。就绪时自动切到设计页签（仍可手动点回总结页签回看）。
  const designReady = allImpactsHandled && confirmedImpacts.length > 0;
  React.useEffect(() => { setActiveStage(designReady ? "design" : "summarize"); }, [designReady, activeDate]);

  const loadVersionDiff = React.useCallback(async (version: string) => {
    const [diffResp, propResp] = await Promise.all([
      api.getStrategyVersionDiff(version),
      api.getStrategyIntentPropagation(version),
    ]);
    setVersionDiff(diffResp); setPropagation(propResp); setActiveVersion(version);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true); setError(null);
      try {
        const [identity, watchResp, pfResp, batchesResp, versionResp, recordsResp] = await Promise.all([
          api.getMe(), api.getStrategyDailyWatch(), api.getStrategyDailyPortfolios(),
          api.listStrategyDailyBatches(), api.listStrategyVersions(),
          api.listStrategyDailyRecords({ offset: 0, limit: 12 }),
        ]);
        if (cancelled) return;
        // 逐批拉取当天影响（升序），构建工作区可处理的 dayBatches
        const fullBatches = await Promise.all(batchesResp.items.map((b: any) => api.getStrategyDailyBatch(b.date)));
        if (cancelled) return;
        setMe(identity); setWatch(watchResp); setPortfolios(pfResp.items);
        setDayBatches(fullBatches);
        setVersions(versionResp.items);
        setRecords(recordsResp.items); recordsOffsetRef.current = recordsResp.nextOffset; setRecordsHasMore(recordsResp.hasMore);
        const latest = versionResp.items[0];
        if (latest) await loadVersionDiff(latest.version);
      } catch (e) {
        if (!cancelled) setError(errorMessage(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [loadVersionDiff]);

  /* —— 扫描记录懒加载（滚动到底续拉下一页）—— */
  const loadMoreRecords = React.useCallback(async () => {
    if (recordsLoadingMore || !recordsHasMore) return;
    setRecordsLoadingMore(true);
    try {
      const resp = await api.listStrategyDailyRecords({ offset: recordsOffsetRef.current, limit: 12 });
      setRecords((cur) => [...cur, ...resp.items]);
      recordsOffsetRef.current = resp.nextOffset; setRecordsHasMore(resp.hasMore);
    } catch (e) { setError(errorMessage(e)); }
    finally { setRecordsLoadingMore(false); }
  }, [recordsLoadingMore, recordsHasMore]);

  /* —— 跳到某天：按需续拉直到该日记录已加载（供 ScanRecords 滚动定位）—— */
  const handleJumpDate = React.useCallback(async (date: string) => {
    if (records.some((r) => r.date === date)) return;
    let off = recordsOffsetRef.current; let more = recordsHasMore; let acc = records;
    let guard = 0;
    while (!acc.some((r) => r.date === date) && more && guard < 20) {
      const resp = await api.listStrategyDailyRecords({ offset: off, limit: 12 });
      acc = [...acc, ...resp.items]; off = resp.nextOffset; more = resp.hasMore; guard += 1;
    }
    setRecords(acc); recordsOffsetRef.current = off; setRecordsHasMore(more);
  }, [records, recordsHasMore]);

  /* —— 队列推进：完成本日 → 标记已处理 → 自动落到下一最早未处理日 —— */
  function handleCompleteDay() {
    if (!activeDate) return;
    setProcessedDays((cur) => new Set(cur).add(activeDate));
    setViewDate(null); setEditId(null); setAdjustId(null); setAnswerId(null);
    setPublished(null);
  }
  function handleProcessEarliest() { setViewDate(null); }
  function handleReviewDay(date: string) { setViewDate(date); }

  /* —— 阶段① 影响处置 —— */
  // 更新某条影响（调整 / 修订 / 答复后回写到所属批次）
  function patchImpact(id: string, updated: any) {
    setDayBatches((cur) => cur.map((b) => ({ ...b, impacts: b.impacts.map((i: any) => (i.id === id ? updated : i)) })));
  }
  function handleConfirmImpact(impact: any) { setImpactState((c) => ({ ...c, [impact.id]: "confirmed" })); }
  function handleExcludeImpact(impact: any) { setImpactState((c) => ({ ...c, [impact.id]: "excluded" })); }
  function handleReopenImpact(impact: any) {
    setImpactState((c) => { const n = { ...c }; delete n[impact.id]; return n; });
    setDesignState((c) => { const n = { ...c }; delete n[impact.id]; return n; });
  }

  /* 阶段① 调整：你写下口径 → AI·总结 重新总结本条影响（调整 ≠ 确认，改完仍由你确认 / 排除）。
     对齐转换工作台候选事实「调整」（自然语言意图 → AI 重新生成，仍需你二次确认）。 */
  async function handleAdjustImpactSubmit(impact: any) {
    const instruction = adjustText.trim();
    if (!instruction) return;
    try {
      const revised = await api.reviseStrategyDailyImpact(impact.id, { instruction });
      patchImpact(impact.id, revised);
      setAdjustId(null); setAdjustText("");
    } catch (e) { setError(errorMessage(e)); }
  }

  /* —— 阶段② 设计处置 —— */
  function handleAdopt(impact: any) { setDesignState((c) => ({ ...c, [impact.id]: "adopted" })); setEditId(null); }
  function handleReject(impact: any) { setDesignState((c) => ({ ...c, [impact.id]: "rejected" })); setEditId(null); }
  // 撤回设计决策（采纳 / 拒绝 → 重新待审定）：与 ImpactCard「重新判定」同口径，决策可反悔。
  function handleReopenDesign(impact: any) { setDesignState((c) => { const n = { ...c }; delete n[impact.id]; return n; }); }

  async function handleReviseSubmit(impact: any) {
    const instruction = editText.trim();
    if (!instruction) return;
    try {
      const revised = await api.reviseStrategyDailyDesign(impact.id, { instruction });
      patchImpact(impact.id, revised);
      setEditId(null); setEditText("");
    } catch (e) { setError(errorMessage(e)); }
  }

  async function handleAnswerSubmit(impact: any) {
    const answer = answerText.trim();
    if (!answer) return;
    try {
      const updated = await api.answerStrategyDailyQuestion(impact.id, { answer });
      patchImpact(impact.id, updated);
      setAnswerId(null); setAnswerText("");
    } catch (e) { setError(errorMessage(e)); }
  }

  async function confirmPublish(note: string) {
    setPublishPending(true);
    try {
      const result = await api.publishStrategyDailyVersion({ note, adopted: adoptedImpacts.map((c) => c.id) });
      setPublished({ version: result.version, count: result.count });
      setPublishOpen(false);
      const vr = await api.listStrategyVersions();
      setVersions(vr.items);
      if (vr.items[0]) await loadVersionDiff(vr.items[0].version);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPublishPending(false);
    }
  }

  // 设计阶段「将传导」实时预告（采纳变更聚合到项目集）
  const livePropagation = (window as any).dailyIntentPropagationOf
    ? (window as any).dailyIntentPropagationOf(adoptedImpacts)
    : [];

  return (
    <div className="content-inner page-fade">
      {/* 二级面包屑：战略工作台独立层，根「战略工作台」可点回默认蒸馏页。 */}
      <Breadcrumb items={[{ label: "战略工作台" }, { label: "日更与版本" }]} />
      <div className="page-head">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="page-head-ico"><Icon name="calendar-clock" size={22} color="var(--blue-primary)" /></span>
          <div><h1 className="t-h1">日更与版本</h1></div>
        </div>
        <div className="page-head-right">
          <FeedbackEntry
            context={{
              scene: "战略蒸馏 · 日更与版本",
              did: "AI 守夜人先总结最新纪要对战略文档的影响（你确认），再调研外部信息+设计思考提出节点变更（你审定），发布为新版本并把 diff 传导至战略意图识别",
              ask: "某条影响是否成立、某条设计变更的口径、版本 diff / 项目集传导解读或发布门槛",
            }}
          />
        </div>
      </div>

      {loading && <div className="sdt-card sdy-sec">加载日更评审数据…</div>}
      {error && <div className="sdy-run-note fail">{error}</div>}

      {!loading && !error && watch && (
        <>
          <WatchHero watch={{ ...watch, scannedMinutes: activeBatch?.scannedMinutes ?? watch.scannedMinutes, baselineVersion: activeBatch?.baselineVersion ?? watch.baselineVersion }} summarized={impacts.length} confirmed={confirmedImpacts.length} adopted={adoptedImpacts.length} activeDate={activeDate} pendingCount={pendingDates.length} />

          {/* —— 积压提醒：有 N 天待处理 + 一键回到最早一天 —— */}
          <BacklogBanner pendingCount={pendingDates.length} earliestDate={activeDate} activeDate={activeDate} viewing={!!viewDate} onProcessEarliest={handleProcessEarliest} />

          {/* 只读回看某「已处理」日的决策 */}
          {reviewBatch && (
            <DayReview date={reviewBatch.date} impacts={reviewBatch.impacts} impactState={impactState} designState={designState} onBack={() => setViewDate(null)} />
          )}

          {/* —— 两阶段工作区（绑定当前最早未处理日）：阶段条兼作 Tab，①总结 / ②设计 就地切换 —— */}
          {!viewDate && activeBatch && (
            <section className="sdt-card sdy-sec" data-testid="daily-workspace">
              <DailyStageBar phase={phase} active={activeStage} designReady={designReady} onPick={setActiveStage} />

              {activeStage === "summarize" ? (
                <div data-testid="impact-review">
                  <div className="sdt-card-head">
                    <span className="sdt-card-t"><Icon name="scan-text" size={15} color="var(--text-500)" />① 影响总结 · 最新纪要对战略文档的影响</span>
                    <WatchSummarizer />
                    <span className="sdy-headnote small" style={{ marginLeft: "auto" }}>待确认 {pendingImpacts.length} · 成立 {confirmedImpacts.length} · 删除 {impacts.length - confirmedImpacts.length - pendingImpacts.length}</span>
                  </div>
                  <div className="sdy-deltas">
                    {impacts.map((impact) => (
                      <ImpactCard
                        key={impact.id}
                        impact={impact}
                        state={impactState[impact.id] ?? null}
                        adjusting={adjustId === impact.id}
                        adjustText={adjustId === impact.id ? adjustText : ""}
                        onAdjustText={(v) => { setAdjustId(impact.id); setAdjustText(v); }}
                        onAdjustOpen={(id) => { setAdjustId(id); setAdjustText(""); }}
                        onAdjustSubmit={handleAdjustImpactSubmit}
                        onConfirm={handleConfirmImpact}
                        onExclude={handleExcludeImpact}
                        onReopen={handleReopenImpact}
                      />
                    ))}
                  </div>
                  {!allImpactsHandled && (
                    <div className="sdy-stage-note">
                      <Icon name="circle-dot" size={13} color="var(--warning)" />
                      逐条确认影响是否成立 · 尚有 {pendingImpacts.length} 项待处理，全部处置后进入设计阶段
                    </div>
                  )}
                  {designReady && (
                    <div className="sdy-stage-note ok">
                      <Icon name="circle-check" size={13} color="var(--success)" />
                      影响已全部处置 · 共 {confirmedImpacts.length} 项成立
                      <Button variant="ghost" size="sm" icon="arrow-right" onClick={() => setActiveStage("design")}>前往设计阶段</Button>
                    </div>
                  )}
                  {allImpactsHandled && confirmedImpacts.length === 0 && (
                    <div className="sdy-stage-note ok">
                      <Icon name="shield-check" size={14} color="var(--success)" />
                      本期总结出的影响均被删除（视为噪音），战略文档保持当前版本，无需发布。
                    </div>
                  )}
                </div>
              ) : (
                <div data-testid="design-review">
                  <div className="sdt-card-head">
                    <span className="sdt-card-t"><Icon name="pen-tool" size={15} color="var(--text-500)" />② 设计变更 · 调研外部信息 + 设计思考</span>
                    <WatchDesigner />
                    <span className="sdy-headnote small" style={{ marginLeft: "auto" }}>来自 {confirmedImpacts.length} 项已确认影响 · 已采纳 {adoptedImpacts.length}</span>
                  </div>

                  {/* 纳入 + 发布条 */}
                  <div className={`sdy-accum${published ? " ok" : ""}`}>
                    <Icon name={published ? "circle-check" : "package"} size={14} color={published ? "var(--success)" : "var(--blue-primary)"} />
                    {published
                      ? <>已发布 <b>v{published.version}</b> · 并入 {published.count} 项变更 · 相邻 diff 已传导「战略意图识别」</>
                      : <>本期已采纳 <b>{adoptedImpacts.length} 项变更</b>，将传导至 <b>{livePropagation.length} 个项目集</b>，待发布</>}
                    <span className="sdy-accum-note small">采纳的变更经你确认才进版本；发布由管理者手动触发</span>
                    {!published && (manager
                      ? <Button variant="primary" size="sm" icon="rocket" disabled={adoptedImpacts.length === 0} onClick={() => setPublishOpen(true)}>发布为新版本</Button>
                      : <span className="sdt-gate-block"><Icon name="lock" size={12} color="var(--text-400)" />发布仅管理者可操作</span>)}
                  </div>

                  <div className="sdy-deltas">
                    {confirmedImpacts.map((impact) => (
                      <DesignCard
                        key={impact.id}
                        impact={impact}
                        state={designState[impact.id] ?? null}
                        editing={editId === impact.id}
                        editText={editId === impact.id ? editText : ""}
                        onEditText={setEditText}
                        answerText={answerId === impact.id ? answerText : ""}
                        onAnswerText={(v) => { setAnswerId(impact.id); setAnswerText(v); }}
                        onAdopt={handleAdopt}
                        onReject={handleReject}
                        onReopen={handleReopenDesign}
                        onEditOpen={(id) => { setEditId(id); setEditText(""); }}
                        onReviseSubmit={handleReviseSubmit}
                        onAnswerSubmit={handleAnswerSubmit}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* 队列推进：本日处理完毕 → 完成本日，自动落到下一最早未处理日 */}
              {dayFullyDecided && (
                <div className="sdy-complete">
                  <Icon name="circle-check" size={15} color="var(--success)" />
                  <span className="sdy-complete-txt">{activeDate} 已处理完毕{adoptedImpacts.length > 0 && !published ? " · 别忘了发布为新版本" : ""}</span>
                  <Button variant="primary" size="sm" icon="arrow-right" onClick={handleCompleteDay}>
                    {pendingDates.length > 1 ? "完成本日 · 处理下一天" : "完成本日 · 清空积压"}
                  </Button>
                </div>
              )}
            </section>
          )}

          {/* —— 版本轨与节点级 diff —— */}
          <section className="sdt-card sdy-sec">
            <div className="sdt-card-head">
              <span className="sdt-card-t"><Icon name="git-compare" size={15} color="var(--text-500)" />版本轨与节点级 diff</span>
            </div>
            <div className="sdy-diffwrap">
              <VersionRail versions={versions} activeVersion={activeVersion} onPick={loadVersionDiff} />
              <DiffView diff={versionDiff} />
            </div>
          </section>

          {/* —— 扫描记录：懒加载 + 跳到某天 + 行内处理 / 回看 / 锁定 —— */}
          <ScanRecords
            records={records}
            hasMore={recordsHasMore}
            loadingMore={recordsLoadingMore}
            onLoadMore={loadMoreRecords}
            batchDates={batchDates}
            activeDate={activeDate}
            processedDays={processedDays}
            onProcess={handleProcessEarliest}
            onReview={handleReviewDay}
            dateBounds={dateBounds}
            onJump={handleJumpDate}
          />
        </>
      )}

      <PublishDialog open={publishOpen} pending={publishPending} items={adoptedImpacts} onClose={() => setPublishOpen(false)} onConfirm={confirmPublish} />
    </div>
  );
}

Object.assign(window, { StrategyDailyPage });
})();
