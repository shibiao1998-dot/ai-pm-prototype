/* ============================================================
   战略转换 · 转换工作台 — pages_b10_convert.tsx
   ------------------------------------------------------------
   源真相：frontend/src/v3/pages/StrategyConvert.tsx（反向移植，近逐字）。
   <script data-presets="typescript,react"> 加载：TS 类型注解抹除、JSX 原样编译。
   改写：删 import（依赖走全局：React/Icon/Button/Drawer/Card/Skel/EmptyState/
   DocDoc/DocSec/DocQuote/Breadcrumb/FeedbackEntry/api）；export default→function；
   IIFE 隔离同名 helper；注入图标补扫 effect。状态/数据见 pages_b10_convert_data.jsx。
   ============================================================ */
(function () {
const WB_ROOT_LABEL = '管理工作台';

const LAYERS: Array<{ key: StrategyLayerKey; label: string }> = [
  { key: "business", label: "业务" },
  { key: "domain", label: "领域" },
  { key: "industry", label: "行业" },
  { key: "segment", label: "细分市场" },
  { key: "user", label: "用户" },
  { key: "scenario", label: "使用场景" },
  { key: "problem", label: "场景问题" },
  { key: "value", label: "问题价值" },
];

// 无法判定层的「会话级」决策（真后端 design_suggestion 既无 layerKey 又无有效 nodeId）的稳定归并层。
// 取最上层(业务)作为会话根：单一、确定、只归一处——绝不随 activeLayer 浮动（否则跨层重复计数/阻塞完成）。
const SESSION_ROOT_LAYER: StrategyLayerKey = LAYERS[0].key;

const STRATEGY_CONVERT_SESSION_STORAGE_KEY = "ai-native-pm.strategy-convert.session-id";

const levelMeta: Record<StrategySessionLevel["status"], { label: string; icon: string; cls: string }> = {
  confirmed: { label: "已完成", icon: "circle-check", cls: "done" },
  reviewing: { label: "待确认", icon: "circle-dot", cls: "confirm" },
  generating: { label: "总结中", icon: "loader-2", cls: "summarizing" },
  blocked: { label: "未解锁", icon: "lock", cls: "locked" },
};

/* 决策队列分组（设计阶段 · AI 设计者产出）：不含候选/材料不足——候选已取消，材料不足走上方横幅。 */
const QUEUE_GROUPS: Array<{
  kind: StrategyPendingDecision["kind"];
  no: string;
  label: string;
  icon: string;
  cls: string;
}> = [
  { kind: "design_suggestion", no: "①", label: "设计建议", icon: "sparkles", cls: "suggest" },
  { kind: "node_change_proposal", no: "②", label: "节点变更提案", icon: "git-compare", cls: "proposal" },
  { kind: "design_question", no: "③", label: "设计反问", icon: "circle-help", cls: "question" },
];

/* 优先级标签（语义档 1-5，不用星标；数字越大优先级越高）。 */
function PriorityTag({ n }: { n: number }) {
  return (
    <span className={`sd-pritag sd-pritag-p${n}`} title={`优先级 ${n} / 5（1-5 语义档）`}>
      优先级 {n}
    </span>
  );
}

/* 优先级选择器（待确认事实可直改）：对齐平台统一下拉范式——按钮 + 浮层菜单 + 背板关闭 + 选中打勾，
   不用原生 <select>（与 ObmPfSelect / cb-pf 等一致）。菜单用 fixed 定位，避免被滚动框 overflow 裁剪。 */
function PrioritySelect({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState<{ top: number; right: number } | null>(null);
  const btnRef = React.useRef<HTMLButtonElement | null>(null);
  const toggle = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setPos({ top: r.bottom + 5, right: window.innerWidth - r.right });
    }
    setOpen((o) => !o);
  };
  return (
    <span className="sd-prisel" draggable={false} onClick={(event) => event.stopPropagation()}>
      <button ref={btnRef} type="button" className="sd-prisel-btn" data-on={open} onClick={toggle} aria-haspopup="listbox" aria-expanded={open}>
        <span className="sd-prisel-lab">优先级</span>
        <b className="sd-prisel-cur mono">{value}</b>
        <Icon name="chevron-down" size={13} color="var(--text-400)" />
      </button>
      {open && pos && (
        <>
          <div className="sd-prisel-backdrop" onClick={() => setOpen(false)} />
          <div className="sd-prisel-menu" role="listbox" style={{ position: "fixed", top: pos.top, right: pos.right }}>
            {[5, 4, 3, 2, 1].map((p) => (
              <button
                key={p}
                type="button"
                className="sd-prisel-opt"
                data-on={p === value}
                role="option"
                aria-selected={p === value}
                onClick={() => { onChange(p); setOpen(false); }}
              >
                <b className="sd-prisel-optn mono">{p}</b>
                <span className="sd-prisel-opt-t">优先级 {p}</span>
                {p === value ? <Icon name="check" size={14} color="var(--blue-primary)" /> : <span className="sd-prisel-spacer" />}
              </button>
            ))}
          </div>
        </>
      )}
    </span>
  );
}

/* 基线条目信号徽章五档（对齐原型 SD_SIGNAL；后端 StrategySignalType 枚举 → 原型语义档）。 */
const SIGNAL_META: Record<StrategySignalType, { label: string; icon: string; c: string; bg: string }> = {
  decision: { label: "拍板", icon: "gavel", c: "var(--blue-primary)", bg: "var(--blue-tint)" },
  repeated: { label: "重申", icon: "repeat-2", c: "var(--success)", bg: "var(--success-bg)" },
  resource_followup: { label: "资源跟进", icon: "coins", c: "var(--warning)", bg: "var(--warning-bg)" },
  discussion: { label: "讨论", icon: "messages-square", c: "var(--text-500)", bg: "var(--neutral-bg)" },
  mention: { label: "提及", icon: "message-circle", c: "var(--text-400)", bg: "var(--canvas)" },
};

function SdSignalPill({ signal }: { signal: StrategySignalType }) {
  const meta = SIGNAL_META[signal] ?? SIGNAL_META.mention;
  return (
    <span className="sd-signal" style={{ color: meta.c, background: meta.bg }}>
      <Icon name={meta.icon} size={11} color={meta.c} />{meta.label}
    </span>
  );
}

/* 已处理细行结果标签（对齐原型 SDQueue handled）：按动作区分采纳/修改后采纳/已驳回（建议②），已应用/已放弃（提案③）。 */
type HandledOutcome = "accepted" | "rejected" | "adopted_mod" | "applied" | "dropped";
const HANDLED_OUTCOME_META: Record<HandledOutcome, { label: string; negative: boolean }> = {
  accepted: { label: "已采纳", negative: false },
  adopted_mod: { label: "修改后采纳", negative: false },
  applied: { label: "已应用", negative: false },
  rejected: { label: "已拒绝", negative: true },
  dropped: { label: "已放弃", negative: true },
};

/* 设计建议四类子类型徽章（对齐原型 SD_SUGGEST_KIND：补充/纠正/拆分/合并）。 */
const SUGGEST_KIND_META: Record<StrategyDesignSuggestionKind, { label: string; icon: string; c: string; bg: string }> = {
  supplement: { label: "补充", icon: "circle-plus", c: "var(--success)", bg: "var(--success-bg)" },
  correct: { label: "纠正", icon: "wrench", c: "var(--warning)", bg: "var(--warning-bg)" },
  split: { label: "拆分", icon: "split", c: "var(--blue-primary)", bg: "var(--blue-tint)" },
  merge: { label: "合并", icon: "merge", c: "var(--ai)", bg: "var(--ai-soft)" },
};

/* 变更前后对照（对齐原型 SDCompare）：调整流 / 队列提案 / 节点卡调整共用。 */
function SdCompare({ before, after }: { before: StrategySessionNodeSnapshot; after: StrategySessionNodeSnapshot }) {
  return (
    <div className="sd-cmp">
      <div className="sd-cmp-col before">
        <div className="sd-cmp-k">调整前</div>
        <div className="sd-cmp-def">{before.definition || before.name || "原节点内容"}</div>
        {typeof before.priority === "number" && (
          <div className="sd-cmp-pri"><PriorityTag n={before.priority} /></div>
        )}
      </div>
      <div className="sd-cmp-arrow"><Icon name="arrow-right" size={14} /></div>
      <div className="sd-cmp-col after">
        <div className="sd-cmp-k">调整后</div>
        <div className="sd-cmp-def">{after.definition || after.name || "新节点内容"}</div>
        {typeof after.priority === "number" && (
          <div className="sd-cmp-pri"><PriorityTag n={after.priority} /></div>
        )}
      </div>
    </div>
  );
}

/* 页头（面包屑 + 模块名）——对齐原型：页头只放模块名，不放口号/教学文案 */
function ConvertPageHead({ right }: { right?: React.ReactNode }) {
  return (
    <>
      {/* 二级面包屑：战略工作台独立层，根「战略工作台」可点回默认蒸馏页（详见 shell CRUMB_ROUTE）。 */}
      <Breadcrumb items={[{ label: "战略工作台" }, { label: "转换工作台" }]} />
      <div className="page-head">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="page-head-ico"><Icon name="network" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">转换工作台</h1>
          </div>
        </div>
        {right && <div className="page-head-right">{right}</div>}
      </div>
    </>
  );
}

/* 引用原文抽屉（对齐原型 SDCitationDrawer）：把节点卡内联证据区改为右滑抽屉。
   开关在节点卡「引用原文」按钮处已按登录身份门控（仅管理层可开）。
   数据来自真后端 getStrategyBaselineEvidence；无引用则空态，不内联 mock。 */
function CitationDrawer({ panel, onClose }: {
  panel: { nodeId: string; itemId: string; citations: StrategyBaselineEvidenceResponse["citations"] } | null;
  onClose: () => void;
}) {
  return (
    <Drawer
      open={!!panel}
      onClose={onClose}
      width={560}
      title="引用原文"
      sub={panel ? `${panel.itemId} · 战略基线条目 · 仅管理层可见` : undefined}
      icon={{ name: "quote", color: "var(--blue-primary)" }}
    >
      {panel && (
        <div data-testid="evidence-drawer">
          <DocDoc>
            <DocSec no="01" title={`引用原文 · ${panel.citations.length} 段`} icon="quote">
              {panel.citations.length === 0 ? (
                <div className="t-caption" style={{ color: "var(--text-400)" }}>该基线条目暂无可见引用原文。</div>
              ) : (
                panel.citations.map((citation, index) => (
                  <DocQuote key={`${citation.minuteId}-${citation.date}-${index}`} by={`${citation.minuteId} · ${citation.date}`}>
                    {citation.quote ?? "引用原文已锁定"}
                  </DocQuote>
                ))
              )}
            </DocSec>
          </DocDoc>
        </div>
      )}
    </Drawer>
  );
}

/* 发布预览缩进树（对齐原型 SDPublishDrawer 的 renderNode）：client 端由扁平的
   preview.tree（带 parentId）派生父子关系，递归缩进渲染；未确认节点降透明度 + 橙点。 */
function PublishTreeNodes({ nodes }: { nodes: StrategySessionNode[] }) {
  const ids = new Set(nodes.map((node) => node.id));
  const childrenOf = new Map<string | null, StrategySessionNode[]>();
  for (const node of nodes) {
    const parent = node.parentId && ids.has(node.parentId) ? node.parentId : null;
    const bucket = childrenOf.get(parent) ?? [];
    bucket.push(node);
    childrenOf.set(parent, bucket);
  }
  const renderNode = (node: StrategySessionNode, depth: number): React.ReactNode => {
    const unconfirmed = node.status !== "confirmed";
    return (
      <React.Fragment key={node.id}>
        <div className={`sd-pub-node${unconfirmed ? " cand" : ""}`} style={{ paddingLeft: 14 + depth * 18 }}>
          <div className="sd-pub-line1">
            {unconfirmed && <span className="sd-pub-canddot" title="未确认节点" />}
            <span className="sd-pub-name">{node.name}</span>
            <PriorityTag n={node.priority} />
          </div>
          <div className="sd-pub-def">{node.definition}</div>
          <div className="sd-pub-vj"><Icon name="gem" size={11} color="var(--blue-primary)" />{node.valueJudgment}</div>
        </div>
        {(childrenOf.get(node.id) ?? []).map((child) => renderNode(child, depth + 1))}
      </React.Fragment>
    );
  };
  return <>{(childrenOf.get(null) ?? []).map((node) => renderNode(node, 0))}</>;
}

/* 发布预览抽屉（对齐原型 SDPublishDrawer）：三项发布门槛清单 + 低噪音全树 +
   footer 发布按钮（门槛未过禁用 + 红字列阻塞项）。门槛/树/markdown 全来自真后端
   previewStrategyPublish，不内联 mock。「确认发布」沿用 v3 既有发布语义（非原型「发布为 v1」）。 */
function PublishPreviewDrawer({ preview, onClose, onPublish }: {
  preview: StrategyPublishPreviewResponse | null;
  onClose: () => void;
  onPublish: () => void;
}) {
  const failedGates = preview ? preview.gates.filter((gate) => !gate.passed) : [];
  return (
    <Drawer
      open={!!preview}
      onClose={onClose}
      width={680}
      title="发布预览 · 顶层战略文档"
      sub="低噪音全树 · 每节点仅含 名称 / 定义 / 价值判断 / 优先级，不含引用"
      icon={{ name: "rocket", color: "var(--blue-primary)" }}
      footer={preview ? (
        <div className="sd-pub-foot">
          {failedGates.length > 0 && (
            <div className="sd-pub-block">
              <Icon name="circle-alert" size={14} color="var(--danger)" />
              <div className="sd-pub-block-list">
                {failedGates.map((gate) => <div key={gate.key}><b>{gate.label}</b>：{gate.detail}</div>)}
              </div>
            </div>
          )}
          <div className="sd-pub-foot-row">
            <span className="t-micro" style={{ color: "var(--text-400)", flex: 1 }}>发布后形成顶层战略文档 v1（不可变版本），作为全公司唯一的战略输入源。</span>
            <Button variant="primary" icon="rocket" disabled={!preview.canPublish} onClick={onPublish}>确认发布</Button>
          </div>
        </div>
      ) : undefined}
    >
      {preview && (
        <div data-testid="publish-preview-panel">
          <div className="sd-gates">
            <div className="sd-gates-head t-label-caps">发布门槛 · 三项全部满足才可发布</div>
            {preview.gates.map((gate) => (
              <div className={`sd-gate-row ${gate.passed ? "ok" : "fail"}`} key={gate.key}>
                <Icon name={gate.passed ? "circle-check" : "circle-x"} size={15} color={gate.passed ? "var(--success)" : "var(--danger)"} />
                <span className="sd-gate-label">{gate.label}</span>
                <span className="sd-gate-st">{gate.passed ? "满足" : "未满足"}</span>
              </div>
            ))}
          </div>
          <div className="sd-pub-tree"><PublishTreeNodes nodes={preview.tree} /></div>
          <pre className="sd-preview-md">{preview.markdownPreview}</pre>
        </div>
      )}
    </Drawer>
  );
}

function errorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const maybe = error as {
      error?: { message?: string; detail?: unknown } | string;
      detail?: unknown;
      message?: string;
    };
    const payload = maybe.error && typeof maybe.error === "object" ? maybe.error : null;
    const detail = payload?.detail ?? maybe.detail;
    const detailMessage = typeof detail === "string"
      ? detail
      : detail && typeof detail === "object" && "message" in detail && typeof detail.message === "string"
        ? detail.message
        : null;
    return payload?.message
      || detailMessage
      || (typeof maybe.error === "string" ? maybe.error : null)
      || maybe.message
      || "操作失败，请稍后重试";
  }
  return "操作失败，请稍后重试";
}

function isManager(me: MeResponse | null): boolean {
  return me?.role === "admin" || me?.role === "owner" || me?.role === "manager";
}

function identityWithActorEnv(identity: MeResponse): MeResponse {
  const role = ({}).VITE_API_USER_ROLE;
  if (!role) return identity;
  return {
    ...identity,
    id: ({}).VITE_API_USER_ID || identity.id,
    role,
    name: role === "pflead" ? "项目集负责人" : identity.name,
    canCharter: role === "admin" ? identity.canCharter : false,
  };
}

function allLevels(session: StrategySessionDetail | null): StrategySessionLevel[] {
  return LAYERS.map((layer) => {
    const hit = session?.levels.find((item) => item.key === layer.key);
    return hit ?? {
      key: layer.key,
      label: layer.label,
      status: "blocked",
      materialSufficient: false,
      candidateCount: 0,
      confirmedCount: 0,
      pendingDecisionCount: 0,
    };
  });
}

function nextLayerKey(layerKey: StrategyLayerKey): StrategyLayerKey | null {
  const index = LAYERS.findIndex((layer) => layer.key === layerKey);
  if (index < 0 || index >= LAYERS.length - 1) return null;
  return LAYERS[index + 1].key;
}

function statusText(node: StrategySessionNode): string {
  if (node.status === "confirmed") return "已确认";
  if (node.status === "rejected") return "已驳回";
  if (node.status === "editing") return "调整中";
  if (node.status === "insufficient") return "材料不足";
  return "待确认";
}

function nodeForDecision(session: StrategySessionDetail | null, decision: StrategyPendingDecision): StrategySessionNode | null {
  if (!session) return null;
  // 精确匹配：nodeId 或 sourceId 命中的节点；命中不到返回 null（不再兜底到 nodes[0]，
  // 否则无目标/失效待决会绑到第一张卡，发错 nodeVersion 或在错误节点上建提案，对齐契约 nodeId: string | null）。
  // 排除 rejected：已驳回节点已从工作区移除（currentNodes 过滤），不应再作为决策目标——否则会在已驳回节点上
  // 建变更提案/发 nodeVersion（后端契约缺口：create_change_proposal 当前未拒绝 rejected 节点）。命中已驳回→视为无目标。
  const usable = (node: StrategySessionNode | undefined) => (node && node.status !== "rejected" ? node : undefined);
  return usable(session.nodes.find((node) => node.id === decision.nodeId))
    ?? usable(session.nodes.find((node) => node.id === decision.sourceId))
    ?? null;
}

/* 决策的「有效层」：真后端 design_suggestion 序列化 layerKey=None（视为 session 级）。
   优先取 layerKey；否则从 nodeId→节点类型推导（与后端 node_change_proposal 用 node.type 同口径）。
   两者都解析不出（无层且无有效 nodeId）时返回 null——由调用方统一 ?? SESSION_ROOT_LAYER 稳定归并，
   绝不用 activeLayer 兜底：否则同一决策会随当前层动态归层，跨层重复计数/阻塞每一层的完成门控。 */
function effectiveLayerKey(
  session: StrategySessionDetail | null,
  decision: Pick<StrategyPendingDecision, "layerKey" | "nodeId">,
): StrategyLayerKey | null {
  if (decision.layerKey) return decision.layerKey;
  const node = decision.nodeId ? session?.nodes.find((item) => item.id === decision.nodeId) : undefined;
  return (node?.type as StrategyLayerKey | undefined) ?? null;
}

function sessionWithNode(session: StrategySessionDetail, updatedNode: StrategySessionNode): StrategySessionDetail {
  return {
    ...session,
    nodes: session.nodes.map((node) => node.id === updatedNode.id ? updatedNode : node),
  };
}

async function loadStrategySession(): Promise<StrategySessionDetail> {
  const storedId = window.localStorage.getItem(STRATEGY_CONVERT_SESSION_STORAGE_KEY);
  if (storedId) {
    try {
      return await api.getStrategySession(storedId);
    } catch {
      window.localStorage.removeItem(STRATEGY_CONVERT_SESSION_STORAGE_KEY);
    }
  }
  const created = await api.createStrategySession({ title: "顶层战略文档 1.0" });
  window.localStorage.setItem(STRATEGY_CONVERT_SESSION_STORAGE_KEY, created.id);
  return created;
}

function StrategyConvertPage({ onNavigate }: PageProps) {
  void onNavigate;
  React.useEffect(() => { refreshIcons(); const t = setTimeout(() => { try { window.lucide && window.lucide.createIcons({ attrs: { 'stroke-width': 1.5 } }); } catch (e) {} }, 0); return () => clearTimeout(t); });
  const [me, setMe] = React.useState<MeResponse | null>(null);
  const [session, setSession] = React.useState<StrategySessionDetail | null>(null);
  const [decisions, setDecisions] = React.useState<StrategyPendingDecision[]>([]);
  /* 已处理决策保留为细行（对齐原型 SDQueue：采纳/驳回后留结果）。候选 kind 不留细行——
     候选的处置由其节点卡状态直接呈现，与原型一致。纯呈现累积，不影响 decisions 过滤与门控派生。 */
  const [handledDecisions, setHandledDecisions] = React.useState<Array<{
    id: string;
    kind: StrategyPendingDecision["kind"];
    layerKey: StrategyLayerKey | null;
    title: string;
    outcome: HandledOutcome;
  }>>([]);
  const [activeLayer, setActiveLayer] = React.useState<StrategyLayerKey>("business");
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [thresholdBlock, setThresholdBlock] = React.useState<string | null>(null);
  const [conflictHint, setConflictHint] = React.useState<string | null>(null);
  const [taskFeedback, setTaskFeedback] = React.useState<string | null>(null);
  const [reviseId, setReviseId] = React.useState<string | null>(null);
  const [reviseText, setReviseText] = React.useState("");
  /* 「修改后采纳」生成提案时记下源决策——应用成功后据此移除源决策并记 handled（对齐原型 adopted_mod 即时处置）。 */
  const [reviseSource, setReviseSource] = React.useState<StrategyPendingDecision | null>(null);
  /* 设计反问回答：qaDraft 按 decision.id 分别存草稿（真后端同层可返回多条反问，单一草稿会串扰）；
     qaAnswers 记下已回答问题的回答文本（决策保留为已回答态）。 */
  const [qaDraft, setQaDraft] = React.useState<Record<string, string>>({});
  const [qaAnswers, setQaAnswers] = React.useState<Record<string, string>>({});
  const [proposalReady, setProposalReady] = React.useState(false);
  const [proposalPreview, setProposalPreview] = React.useState<StrategyNodeChangeProposal | null>(null);
  const [supplementText, setSupplementText] = React.useState("");
  /* 补充提交成功后的确认横幅（对齐原型 sd-matban.ok）；用户重新输入即收起。 */
  const [supplementOk, setSupplementOk] = React.useState(false);
  const [evidencePanel, setEvidencePanel] = React.useState<{
    nodeId: string;
    itemId: string;
    citations: StrategyBaselineEvidenceResponse["citations"];
  } | null>(null);
  /* 节点卡内联证据区（对齐原型 SDEvidence）：toggle 展开后按 baselineItemIds 拉取基线条目，
     逐条渲染信号徽章 + statement + 引用原文（管理层）/锁（协作者）。按节点 id 懒加载缓存。 */
  const [evidence, setEvidence] = React.useState<Record<string, {
    open: boolean;
    status: "loading" | "ready" | "error";
    items: StrategyBaselineDetail[];
    error: string | null;
  }>>({});
  const [publishPreview, setPublishPreview] = React.useState<StrategyPublishPreviewResponse | null>(null);
  const [publishResult, setPublishResult] = React.useState<string | null>(null);
  /* 节点卡「删除」二步确认：armed 的 nodeId（再点一次才真正删除，防误触）。对齐原型 deleteArm。 */
  const [deleteArm, setDeleteArm] = React.useState<string | null>(null);
  /* 已点过「确认本层事实总结」的层（呈现层 confirm→design 转换标记，逐层独立）。见 handleConfirmFacts 注释的契约缺口。 */
  const [factsConfirmedLayers, setFactsConfirmedLayers] = React.useState<Record<string, boolean>>({});
  /* 队列「定位」：高亮的 nodeId（滚动到对应节点卡并闪烁 1.6s）。对齐原型 locate/highlightId。 */
  const [highlightNodeId, setHighlightNodeId] = React.useState<string | null>(null);
  /* 待确认事实框：拖拽排序的临时顺序（按层）+ 当前被拖拽项。 */
  const [layerOrder, setLayerOrder] = React.useState<Record<string, string[]>>({});
  const [dragNodeId, setDragNodeId] = React.useState<string | null>(null);
  // 拖拽源 id 用 ref 同步记录，避免 drop 时读到未提交的 state（快速/同一 tick 拖放也准）。
  const dragNodeIdRef = React.useRef<string | null>(null);
  /* 节点卡内联「调整」流（对齐原型 SDNodeCard adjust）：输入意图 → 生成中 → before/after 二次确认。
     与右栏队列的「修改后采纳」共用 createStrategyNodeChangeProposal，但入口在节点卡内、状态独立。 */
  const [adjust, setAdjust] = React.useState<{
    nodeId: string;
    text: string;
    phase: "input" | "gen" | "ready";
    proposal: StrategyNodeChangeProposal | null;
  } | null>(null);

  // 顶层规划仅统一管理者可进入，不区分项目集负责人等角色——本页一律按管理者权限渲染。
  const manager = true;

  const refreshDecisions = React.useCallback(async (sessionId: string) => {
    const next = await api.listStrategyPendingDecisions(sessionId);
    setDecisions(next.items);
    // 决策集从服务端整体刷新（生成下一层/补充后）→ 清掉本视图累积的已处理细行，避免跨上下文残留。
    setHandledDecisions([]);
    return next.items;
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const [identity, loadedSession] = await Promise.all([
          api.getMe(),
          loadStrategySession(),
        ]);
        if (cancelled) return;
        setMe(identity);
        setSession(loadedSession);
        setActiveLayer(loadedSession.currentLayer);
        const pending = await api.listStrategyPendingDecisions(loadedSession.id);
        if (cancelled) return;
        setDecisions(pending.items);
      } catch (error) {
        if (!cancelled) setLoadError(errorMessage(error));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const levels = allLevels(session);
  const currentLevel = levels.find((level) => level.key === activeLayer) ?? levels[0];
  // 工作区过滤 rejected（对齐原型「删除即移除」）：删除候选后该节点不再作为卡片呈现，仅以队列处置留痕。
  const currentNodes = session?.nodes.filter((node) => node.type === activeLayer && node.status !== "rejected") ?? [];
  const visibleNodes = currentNodes;
  /* 材料不足按「当前层」判定（对齐原型 layMt=filter(layerIdx===cur)）：当前层的未处理材料不足决策 +
     当前层 level.materialSufficient=false。横幅可见性与补充提交目标都用当前层口径，避免在材料充足层误显/写错层。 */
  const layerMaterialDecision = decisions.find(
    (decision) => decision.kind === "material_insufficiency" && (effectiveLayerKey(session, decision) ?? SESSION_ROOT_LAYER) === activeLayer,
  );

  /* 两阶段门控（对齐原型 confirm/design 两阶段；映射后端 level.status + node.phase 信号）。
     confirmCleared：本层候选与材料清零（事实总结确认门槛）；designCleared：本层待决清零（完成门槛）。
     layerPhase：locked/summarizing/confirm/design/done —— stagebar 与底部门控按钮共用。 */
  const layerCandidateNodes = currentNodes.filter((node) => node.status === "candidate");
  /* 已确认事实（逐条确认完后形成的完整集合）：才在此处支持拖拽排序 + 调优先级。无自定义顺序则用自然顺序。 */
  const confirmedNodes = currentNodes.filter((node) => node.status === "confirmed");
  const nodeOrder = layerOrder[activeLayer];
  const orderedConfirmedNodes = nodeOrder
    ? [...confirmedNodes].sort((a, b) => {
        const ia = nodeOrder.indexOf(a.id); const ib = nodeOrder.indexOf(b.id);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      })
    : confirmedNodes;
  const layerMaterialIssue = !currentLevel.materialSufficient || !!layerMaterialDecision;
  const confirmCleared = layerCandidateNodes.length === 0 && !layerMaterialIssue;
  // 已回答的设计反问视为已处理，不计入本层待决（对齐原型 layQs.filter(q => !qaState[q.id])）。
  const isOpenDecision = (decision: StrategyPendingDecision) =>
    !(decision.kind === "design_question" && qaAnswers[decision.id]);
  const layerPendingCount = decisions.filter(
    (decision) => (effectiveLayerKey(session, decision) ?? SESSION_ROOT_LAYER) === activeLayer && isOpenDecision(decision),
  ).length;
  const layerHandled = handledDecisions.filter((item) => item.layerKey === activeLayer);
  const designCleared = layerPendingCount === 0;
  // 左栏角标实时口径（对齐原型 pendingMap 从当前状态派生）：该层未处理决策数。
  // 与右栏 layerPendingCount 同源（含 candidate_node 决策），accept/reject/answer 后左右栏同步下降。
  // 用 ?? SESSION_ROOT_LAYER 而非 activeLayer：无层决策稳定归到根层一处计，不随当前选中层在各层间跳动。
  const pendingCountOfLayer = (layerKey: StrategyLayerKey) =>
    decisions.filter((decision) => (effectiveLayerKey(session, decision) ?? SESSION_ROOT_LAYER) === layerKey && isOpenDecision(decision)).length;
  // 事实全部确认即自动进入设计阶段——不再要求手动点「确认本层事实总结」（confirmCleared 直接驱动相位）。
  const layerPhase: "locked" | "summarizing" | "confirm" | "design" | "done" =
    currentLevel.status === "blocked" && !layerMaterialIssue ? "locked"
      : currentLevel.status === "generating" ? "summarizing"
        : currentLevel.status === "confirmed" ? "done"
          : confirmCleared ? "design"
            : "confirm";

  /* 记录已处理决策为细行结果（对齐原型 SDQueue handled）。候选 kind 不留细行。 */
  function recordHandled(decision: StrategyPendingDecision, outcome: HandledOutcome) {
    if (decision.kind === "candidate_node") return;
    setHandledDecisions((current) => [
      ...current.filter((item) => item.id !== decision.id),
      { id: decision.id, kind: decision.kind, layerKey: effectiveLayerKey(session, decision) ?? SESSION_ROOT_LAYER, title: decision.title, outcome },
    ]);
  }

  async function handleAccept(decision: StrategyPendingDecision) {
    if (!session) return;
    setConflictHint(null);
    try {
      const targetNode = nodeForDecision(session, decision);
      if (decision.kind === "node_change_proposal") {
        if (!targetNode) {
          setConflictHint("目标节点已不可用，请放弃该提案");
          return;
        }
        const proposalResult = await api.acceptStrategyNodeChangeProposal(decision.sourceId, {
          nodeVersion: targetNode.version,
        });
        const proposalNode = proposalResult.node;
        if (proposalNode) {
          setSession((current) => current ? sessionWithNode(current, proposalNode) : current);
          setEvidencePanel((current) => current?.nodeId === proposalNode.id ? null : current);
        }
        recordHandled(decision, "applied");
        setDecisions((items) => items.filter((item) => item.id !== decision.id));
        return;
      }
      const decisionResult = await api.acceptStrategyPendingDecision(session.id, decision.id, {
        nodeVersion: targetNode?.version,
      });
      if (decisionResult.node) {
        const decisionNode = decisionResult.node;
        setSession((current) => current ? sessionWithNode(current, decisionNode) : current);
        setEvidencePanel((current) => current?.nodeId === decisionNode.id ? null : current);
      }
      recordHandled(decision, "accepted");
      setDecisions((items) => items.filter((item) => item.id !== decision.id));
    } catch (error) {
      // 失败保留待决供重试（D2：不静默丢）。
      setConflictHint(errorMessage(error));
    }
  }

  async function handleReject(decision: StrategyPendingDecision) {
    if (!session) return;
    setConflictHint(null);
    try {
      if (decision.kind === "node_change_proposal") {
        await api.rejectStrategyNodeChangeProposal(decision.sourceId, {
          note: `驳回：${decision.title}`,
        });
        recordHandled(decision, "dropped");
        setDecisions((items) => items.filter((item) => item.id !== decision.id));
        return;
      }
      const decisionResult = await api.rejectStrategyPendingDecision(session.id, decision.id, {
        note: `驳回：${decision.title}`,
      });
      if (decisionResult.node) {
        const decisionNode = decisionResult.node;
        setSession((current) => current ? sessionWithNode(current, decisionNode) : current);
        setEvidencePanel((current) => current?.nodeId === decisionNode.id ? null : current);
      }
      recordHandled(decision, "rejected");
      setDecisions((items) => items.filter((item) => item.id !== decision.id));
    } catch (error) {
      setConflictHint(errorMessage(error));
    }
  }

  async function handleRevise(decision: StrategyPendingDecision) {
    if (!session) return;
    const targetNode = nodeForDecision(session, decision);
    if (!targetNode || !reviseText.trim()) return;
    setConflictHint(null);
    try {
      const proposal = await api.createStrategyNodeChangeProposal(targetNode.id, {
        instruction: reviseText.trim(),
        baseVersion: targetNode.version,
      });
      setProposalReady(true);
      setProposalPreview(proposal);
      setReviseSource(decision);
      setReviseId(null);
      setReviseText("");
    } catch (error) {
      setConflictHint(errorMessage(error));
    }
  }

  /* 设计反问回答（对齐原型 ④ onAnswer）：把回答作为 note 走既有 accept 端点（真后端 act_on_pending_decision
     接受 note，对 design_question 即"已答复"；无独立 answer 端点 = 已登记契约缺口，backend follows frontend）。
     成功后本地保留为已回答态展示回答；失败保留草稿与待决供重试（D2：不静默丢）。 */
  async function handleAnswerQuestion(decision: StrategyPendingDecision) {
    if (!session) return;
    const answer = (qaDraft[decision.id] ?? "").trim();
    if (!answer) return;
    setConflictHint(null);
    try {
      await api.acceptStrategyPendingDecision(session.id, decision.id, { note: answer });
      setQaAnswers((current) => ({ ...current, [decision.id]: answer }));
      setQaDraft((current) => {
        const next = { ...current };
        delete next[decision.id];
        return next;
      });
    } catch (error) {
      setConflictHint(errorMessage(error));
    }
  }

  async function handleApplyProposal() {
    if (!proposalPreview || !session) return;
    setConflictHint(null);
    try {
      const targetNode = session.nodes.find((node) => node.id === proposalPreview.nodeId);
      if (!targetNode || targetNode.status === "rejected") {
        setConflictHint("目标节点已不可用，请放弃该提案");
        return;
      }
      const result = await api.acceptStrategyNodeChangeProposal(proposalPreview.id, {
        nodeVersion: targetNode.version,
      });
      const updatedNode = result.node;
      if (updatedNode) setSession((current) => current ? sessionWithNode(current, updatedNode) : current);
      // 应用成功 → 源决策即处置完毕：移出待决并记 handled 细行（与直接采纳/驳回一致，避免对同一项重复处置）。
      if (reviseSource) {
        await api.acceptStrategyPendingDecision(session.id, reviseSource.id, {
          note: `修改后采纳：${proposalPreview.instruction}`,
        });
        recordHandled(reviseSource, "adopted_mod");
        setDecisions((items) => items.filter((item) => item.id !== reviseSource.id));
      }
      setReviseSource(null);
      setProposalReady(false);
      setProposalPreview(null);
    } catch (error) {
      // 失败保留提案预览供重试，不清空（D2：不静默丢已生成的提案）。
      setConflictHint(errorMessage(error));
    }
  }

  async function handleDropProposal() {
    if (!proposalPreview) return;
    setConflictHint(null);
    try {
      await api.rejectStrategyNodeChangeProposal(proposalPreview.id, {
        note: "放弃本次变更提案",
      });
      // 放弃生成的提案 → 源决策保留在待决，用户可改用采纳/驳回或重试。
      setReviseSource(null);
      setProposalReady(false);
      setProposalPreview(null);
    } catch (error) {
      setConflictHint(errorMessage(error));
    }
  }

  /* 确认单个节点（对齐原型 SDNodeCard 的「确认」）：只确认该节点，不连带确认整层。
     层确认拆到中栏底部门控按钮（confirmFacts / completeLayer），与原型两阶段一致。 */
  async function handleConfirmNode(targetNode: StrategySessionNode) {
    setConflictHint(null);
    try {
      const result = await api.confirmStrategySessionNode(targetNode.id, {
        version: targetNode.version,
      });
      if (result.node) {
        const confirmedNode = result.node;
        setSession((current) => current ? sessionWithNode(current, confirmedNode) : current);
        setEvidencePanel((current) => current?.nodeId === confirmedNode.id ? null : current);
        // 候选待决是从 node.status==='candidate' 派生的（后端 _pending_decisions）：节点确认后该待决即消失，
        // 乐观同步移除本地 candidate_node 决策，否则 locate 行残留且 layerPendingCount 卡住「标记本层完成」门控。
        setDecisions((items) => items.filter((item) => !(item.kind === "candidate_node" && item.nodeId === confirmedNode.id)));
      }
    } catch (error) {
      setConflictHint(errorMessage(error));
    }
  }

  /* 优先级下拉直改（待确认事实）：复用 setStrategyNodePriority（带版本并发检查），成功后同步节点。 */
  async function handlePriorityChange(targetNode: StrategySessionNode, priority: number) {
    if (priority === targetNode.priority) return;
    setConflictHint(null);
    try {
      const result = await api.setStrategyNodePriority(targetNode.id, priority, targetNode.version);
      if (result.node) setSession((current) => current ? sessionWithNode(current, result.node) : current);
    } catch (error) {
      setConflictHint(errorMessage(error));
    }
  }

  /* 已确认事实拖拽排序：把 dragNodeId 放到 targetId 之前；仅调整本层呈现顺序（前端态）。
     ⚠后端契约：真实可加「保存排序」端点；当前为纯前端排序，不落库。 */
  function handleReorderTo(targetId: string) {
    const dragId = dragNodeIdRef.current;
    if (!dragId || dragId === targetId) { dragNodeIdRef.current = null; setDragNodeId(null); return; }
    setLayerOrder((current) => {
      const nodes = (session?.nodes ?? []).filter((n) => n.type === activeLayer && n.status === "confirmed");
      let base = (current[activeLayer] ?? []).filter((id) => nodes.some((n) => n.id === id));
      nodes.forEach((n) => { if (!base.includes(n.id)) base.push(n.id); });
      const from = base.indexOf(dragId);
      const to = base.indexOf(targetId);
      if (from < 0 || to < 0 || from === to) return current;
      base = base.slice();
      base.splice(to, 0, base.splice(from, 1)[0]);
      return { ...current, [activeLayer]: base };
    });
    dragNodeIdRef.current = null;
    setDragNodeId(null);
  }

  /* 确认本层事实总结（confirm 阶段门控）：候选 + 材料清零后才可点 → 进入设计阶段。
     呈现层转换：后端节点 confirm 已把 node.phase 推进到 design，本步是 UI 进入设计阶段的显式确认；
     后端无独立「层事实确认」端点（level.status 仅 4 态）= 已登记契约缺口，backend follows frontend。 */
  function handleConfirmFacts() {
    setFactsConfirmedLayers((current) => ({ ...current, [activeLayer]: true }));
  }

  /* 标记本层完成（design 阶段门控）：本层待决清零后才可点 → confirmStrategySessionLevel（reviewing→confirmed）。 */
  async function handleCompleteLayer() {
    if (!session) return;
    setConflictHint(null);
    try {
      const levelResult = await api.confirmStrategySessionLevel(session.id, activeLayer);
      setSession(levelResult.session);
    } catch (error) {
      setConflictHint(errorMessage(error));
    }
  }

  /* 完成本层并自动顺延下一层（design 阶段门控）：本层设计决策清零后才可点。
     先 confirmStrategySessionLevel 确认本层 → 若有下一层则自动切入并触发其事实总结
     （AI 总结者）；下一层材料不足等由材料横幅引导补充，不阻塞流转。最末层无下一层，留在本层（可发布）。 */
  async function handleCompleteAndAdvance() {
    if (!session) return;
    setConflictHint(null);
    try {
      const levelResult = await api.confirmStrategySessionLevel(session.id, activeLayer);
      setSession(levelResult.session);
      const next = nextLayerKey(activeLayer);
      if (!next) return; // 最末层：八层走完，留在本层
      if (!(await rejectTransientProposals())) return;
      setActiveLayer(next);
      resetLayerTransients();
      setTaskFeedback("已完成本层，正在自动进入下一层并由 AI 总结者生成事实总结…");
      try {
        const gen = await api.generateStrategySessionChildren(session.id, next);
        setSession(gen.session);
        await refreshDecisions(session.id);
        setTaskFeedback(null);
      } catch {
        // 下一层材料不足等：已切入该层，由材料横幅引导补充后再总结，不阻塞流转
        setTaskFeedback(null);
      }
    } catch (error) {
      setConflictHint(errorMessage(error));
    }
  }

  /* 复位本层瞬态：删除二步 / 调整流 / 「修改后采纳」编辑与已生成的提案预览 / 反问草稿。
     提案预览（proposalReady/proposalPreview/reviseSource）也是本层瞬态——它无 layerKey 不能自我切片，
     切层/生成下一层时若不清会泄漏到别层队列并造成跨层应用，对齐原型 selectLayer（含 setAdjust 复位）。 */
  function resetLayerTransients() {
    setDeleteArm(null);
    setAdjust(null);
    setReviseId(null);
    setReviseText("");
    setReviseSource(null);
    setProposalReady(false);
    setProposalPreview(null);
    setQaDraft({});
    setSupplementText("");
    setSupplementOk(false);
  }

  async function rejectTransientProposals() {
    const pending = [
      adjust?.proposal ? { id: adjust.proposal.id, note: "切换上下文前放弃节点调整提案" } : null,
      proposalPreview ? { id: proposalPreview.id, note: "切换上下文前放弃队列修改提案" } : null,
    ].filter((item): item is { id: string; note: string } => !!item);
    const unique = Array.from(new Map(pending.map((item) => [item.id, item])).values());
    if (unique.length === 0) return true;
    try {
      await Promise.all(unique.map((item) => api.rejectStrategyNodeChangeProposal(item.id, { note: item.note })));
      return true;
    } catch (error) {
      setConflictHint(errorMessage(error));
      return false;
    }
  }

  async function handleSelectLayer(layerKey: StrategyLayerKey) {
    if (layerKey === activeLayer) return;
    if (!(await rejectTransientProposals())) return;
    setActiveLayer(layerKey);
    resetLayerTransients();
  }

  /* 队列「定位」：滚动到对应节点卡并高亮 1.6s（对齐原型 locate）。 */
  function handleLocate(nodeId: string) {
    const el = document.getElementById(`sd-node-${nodeId}`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    setHighlightNodeId(nodeId);
    window.setTimeout(() => setHighlightNodeId((current) => current === nodeId ? null : current), 1600);
  }

  /* 候选节点删除（二步确认）：首点 arm，再点真正删除 → rejectStrategySessionNode。
     对齐原型 deleteNode；真后端把候选节点置 rejected（不在覆盖树呈现）。 */
  async function handleDeleteNode(targetNode: StrategySessionNode) {
    if (deleteArm !== targetNode.id) {
      setDeleteArm(targetNode.id);
      return;
    }
    setConflictHint(null);
    try {
      const result = await api.rejectStrategySessionNode(targetNode.id, {
        version: targetNode.version,
        note: "删除候选节点",
      });
      const updated = result.node;
      if (updated) {
        setSession((current) => current ? sessionWithNode(current, updated) : current);
        setEvidencePanel((current) => current?.nodeId === updated.id ? null : current);
        // 删除即移除候选待决（与节点卡 rejected 后该派生待决消失同步），队列 locate 行随之消失、门控解阻。
        setDecisions((items) => items.filter((item) => !(item.kind === "candidate_node" && item.nodeId === updated.id)));
      }
    } catch (error) {
      setConflictHint(errorMessage(error));
    } finally {
      setDeleteArm(null);
    }
  }

  /* 节点卡内联调整：input（输入意图）→ gen（生成提案中）→ ready（before/after 二次确认）。
     生成走 createStrategyNodeChangeProposal；应用走 acceptStrategyNodeChangeProposal；
     放弃走 rejectStrategyNodeChangeProposal（清理服务端已建提案）。对齐原型三阶段。 */
  function startAdjust(targetNode: StrategySessionNode) {
    setConflictHint(null);
    setAdjust({ nodeId: targetNode.id, text: "", phase: "input", proposal: null });
  }

  async function handleAdjustGen() {
    if (!adjust || !session || !adjust.text.trim()) return;
    const targetNode = session.nodes.find((node) => node.id === adjust.nodeId);
    if (!targetNode) return;
    const instruction = adjust.text.trim();
    setAdjust((current) => current ? { ...current, phase: "gen" } : current);
    try {
      const proposal = await api.createStrategyNodeChangeProposal(targetNode.id, {
        instruction,
        baseVersion: targetNode.version,
      });
      setAdjust((current) => current && current.nodeId === targetNode.id
        ? { ...current, phase: "ready", proposal }
        : current);
    } catch (error) {
      setConflictHint(errorMessage(error));
      setAdjust((current) => current && current.nodeId === targetNode.id
        ? { ...current, text: instruction, phase: "input" }
        : current);
    }
  }

  async function handleAdjustApply() {
    if (!adjust?.proposal || !session) return;
    const proposal = adjust.proposal;
    const targetNode = session.nodes.find((node) => node.id === proposal.nodeId);
    if (!targetNode) {
      setConflictHint("目标节点已不可用，请放弃该提案");
      return;
    }
    setConflictHint(null);
    try {
      const result = await api.acceptStrategyNodeChangeProposal(proposal.id, {
        nodeVersion: targetNode.version,
      });
      const updated = result.node;
      if (updated) setSession((current) => current ? sessionWithNode(current, updated) : current);
      setAdjust(null);
    } catch (error) {
      setConflictHint(errorMessage(error));
    }
  }

  async function handleAdjustCancel() {
    const proposal = adjust?.proposal;
    setAdjust(null);
    if (proposal) {
      try {
        await api.rejectStrategyNodeChangeProposal(proposal.id, { note: "放弃本次调整提案" });
      } catch {
        /* 放弃提案的清理失败不阻塞 UI（提案保持 pending，可在队列再处理） */
      }
    }
  }

  async function handlePreviewPublish() {
    if (!session) return;
    setThresholdBlock(null);
    setPublishPreview(null);
    setPublishResult(null);
    try {
      // 对齐原型：发布预览抽屉始终打开（门槛清单 + 全树），门槛未过时由 footer 发布按钮禁用并红字列阻塞项。
      const preview = await api.previewStrategyPublish(session.id);
      setPublishPreview(preview);
    } catch (error) {
      const message = errorMessage(error);
      const openDecisions = decisions.filter(isOpenDecision);
      const incompleteLevels = levels.filter((level) => level.status !== "confirmed");
      const unconfirmedNodes = session.nodes.filter((node) => node.status !== "confirmed");
      setThresholdBlock(message);
      setPublishPreview({
        sessionId: session.id,
        canPublish: false,
        gates: [
          {
            key: "pending",
            label: "无待决项",
            passed: openDecisions.length === 0,
            detail: openDecisions.length === 0 ? "已清空" : `仍有 ${openDecisions.length} 项待决`,
          },
          {
            key: "levels",
            label: "八层均已完成",
            passed: incompleteLevels.length === 0,
            detail: incompleteLevels.length === 0 ? "已完成" : `仍有 ${incompleteLevels.length} 层未完成`,
          },
          {
            key: "nodes",
            label: "节点均已确认",
            passed: unconfirmedNodes.length === 0,
            detail: unconfirmedNodes.length === 0 ? "已确认" : `仍有 ${unconfirmedNodes.length} 个节点未确认`,
          },
        ],
        markdownPreview: `发布门槛未通过\n\n${message}`,
        tree: session.nodes,
      });
    }
  }

  async function handlePublish() {
    if (!session) return;
    setThresholdBlock(null);
    try {
      const result = await api.publishStrategySession(session.id);
      setPublishPreview(null);
      setPublishResult(`已发布版本 ${result.version}`);
    } catch (error) {
      setThresholdBlock(errorMessage(error));
    }
  }

  /* 内联证据区 toggle：展开则懒加载 baselineItemIds 对应的基线条目（含信号/statement/引用计数）。
     真后端未建成时拉取失败 → 区内空态提示，不内联 mock。 */
  async function toggleEvidence(targetNode: StrategySessionNode) {
    const current = evidence[targetNode.id];
    if (current?.open) {
      setEvidence((map) => ({ ...map, [targetNode.id]: { ...(map[targetNode.id] ?? current), open: false } }));
      return;
    }
    if (current && current.status !== "error") {
      setEvidence((map) => ({ ...map, [targetNode.id]: { ...(map[targetNode.id] ?? current), open: true } }));
      return;
    }
    setEvidence((map) => ({ ...map, [targetNode.id]: { open: true, status: "loading", items: [], error: null } }));
    try {
      const items = await Promise.all(targetNode.baselineItemIds.map((id) => api.getStrategyBaselineItem(id)));
      // 回写时读最新 map 并保留用户当前的 open 意图（加载中途关闭则仍保持关闭，数据已缓存）。
      setEvidence((map) => ({ ...map, [targetNode.id]: { open: map[targetNode.id]?.open ?? true, status: "ready", items, error: null } }));
    } catch (error) {
      const message = errorMessage(error);
      setEvidence((map) => ({ ...map, [targetNode.id]: { open: map[targetNode.id]?.open ?? true, status: "error", items: [], error: message } }));
    }
  }

  /* 逐条「引用原文」（对齐原型 SDEvidence onOpenCitation）：拉取该基线条目引用原文并开抽屉。
     按钮只在管理层渲染（协作者位置为锁态提示），引用裁剪由服务端按身份处理。 */
  async function handleOpenCitation(nodeId: string, baselineItem: StrategyBaselineDetail) {
    setConflictHint(null);
    try {
      const result = await api.getStrategyBaselineEvidence(baselineItem.id);
      setEvidencePanel({ nodeId, itemId: result.itemId, citations: result.citations });
    } catch (error) {
      setConflictHint(errorMessage(error));
    }
  }

  async function handleGenerateChildren() {
    if (!session) return;
    if (!(await rejectTransientProposals())) return;
    setTaskFeedback("正在生成下一层候选，等待任务状态同步");
    try {
      const targetLayer = nextLayerKey(activeLayer) ?? activeLayer;
      const result = await api.generateStrategySessionChildren(session.id, targetLayer);
      setSession(result.session);
      setActiveLayer(targetLayer);
      resetLayerTransients();
      const next = await refreshDecisions(session.id);
      setTaskFeedback(next.length ? "正在生成下一层候选，新的待决项已同步" : "正在生成下一层候选，暂无新增待决项");
    } catch (error) {
      setTaskFeedback(errorMessage(error));
    }
  }

  async function handleSupplement() {
    if (!session || !supplementText.trim()) return;
    const levelKey = layerMaterialDecision ? (effectiveLayerKey(session, layerMaterialDecision) ?? SESSION_ROOT_LAYER) : activeLayer;
    setConflictHint(null);
    try {
      const result = await api.supplementStrategySessionLayer(session.id, levelKey, {
        message: supplementText.trim(),
      });
      setSession(result.session);
      setSupplementText("");
      setSupplementOk(true);
      await refreshDecisions(result.session.id);
    } catch (error) {
      // 失败保留输入供重试（D2：不静默丢）。
      setConflictHint(errorMessage(error));
    }
  }

  if (loading) {
    return (
      <div className="content-inner page-fade strategy-convert-page">
        <ConvertPageHead />
        <div className="sd-skeleton" aria-label="加载中" />
      </div>
    );
  }

  if (loadError || !session) {
    return (
      <div className="content-inner page-fade strategy-convert-page">
        <ConvertPageHead />
        <div className="empty-state">{loadError || "暂时没有转换会话"}</div>
      </div>
    );
  }

  return (
    <div className="content-inner page-fade strategy-convert-page">
      <ConvertPageHead
        right={(
          <>
            <Button variant="primary" icon="file-check-2" onClick={handlePreviewPublish}>发布预览</Button>
            <FeedbackEntry
              context={{
                scene: "战略蒸馏 · 转换工作台",
                did: "8 层两阶段人机协作：AI 总结者总结事实、AI 设计者提出设计，你确认/修正；过门槛后发布顶层战略文档",
                ask: "某层事实的确认口径、设计建议处置或发布门槛",
              }}
            />
          </>
        )}
      />

      {thresholdBlock && (
        <div className="sd-pub-block" data-testid="threshold-block-reason">
          <Icon name="triangle-alert" size={16} />
          <span>{thresholdBlock}</span>
        </div>
      )}
      {conflictHint && (
        <div className="sd-pub-block" data-testid="conflict-retry-hint">
          <Icon name="refresh-cw" size={16} />
          <span>{conflictHint}</span>
        </div>
      )}
      {publishResult && (
        <div className="sd-pub-ok" data-testid="publish-result">
          <Icon name="circle-check" size={16} />
          <span>{publishResult}</span>
        </div>
      )}

      <div className="sd-layout">
        <aside className="sd-lnav" aria-label="8 层覆盖树">
          <div className="sd-lnav-head t-label-caps">8 层覆盖树</div>
          {levels.map((level, index) => {
            const meta = levelMeta[level.status];
            return (
              <button
                key={level.key}
                className={`sd-lnav-row ${activeLayer === level.key ? "cur" : ""} ${meta.cls}`}
                data-testid="stage-indicator"
                onClick={() => handleSelectLayer(level.key)}
                type="button"
              >
                <span className="sd-lnav-num mono">{index + 1}</span>
                <span className="sd-lnav-label">{level.label}</span>
                {pendingCountOfLayer(level.key) > 0 && <span className="sd-lnav-n mono">{pendingCountOfLayer(level.key)}</span>}
                <span className={`sd-lnav-badge ${meta.cls}`}>
                  <Icon name={meta.icon} size={11} className={level.status === "generating" ? "spin" : ""} />
                  {meta.label}
                </span>
                {level.status === "blocked" && <span className="sd-lnav-tip">父层节点确认后解锁</span>}
              </button>
            );
          })}
        </aside>

        <div className="sd-ws">
          {/* 锁定层：父层未完成 → 中部只显示未解锁空态（对齐原型 status==='locked'），不显示阶段条/材料/节点/底部门控。 */}
          {layerPhase === "locked" ? (
            <EmptyState
              glyph="lock"
              title={`第 ${LAYERS.findIndex((layer) => layer.key === activeLayer) + 1} 层（${currentLevel.label}）未解锁`}
              desc="父层节点确认后解锁——上一层完成两阶段协作后，AI 才开始本层的事实总结。"
            />
          ) : (
          <>
          <div className="sd-stagebar">
            <div className={`sd-stage ${layerPhase === "done" || layerPhase === "design" ? "done" : "on"}`}>
              <span className="sd-stage-num mono">①</span>
              <div className="sd-stage-main">
                <span className="sd-stage-t">
                  总结阶段
                  <span className="sd-stage-ai summarizer"><Icon name="scan-text" size={11} />AI 总结者</span>
                  {layerPhase === "summarizing" && <Icon name="loader-2" size={13} color="var(--ai)" className="spin" />}
                </span>
                <span className="sd-stage-s">
                  {layerPhase === "design" || layerPhase === "done"
                    ? <><Icon name="circle-check" size={11} color="var(--success)" />本层事实已确认</>
                    : <><Icon name="wifi-off" size={11} />忠实总结本层战略基线事实，不联网、不做设计</>}
                </span>
              </div>
              {(layerPhase === "done" || layerPhase === "design") && <Icon name="circle-check" size={15} color="var(--success)" />}
            </div>
            <Icon name="chevron-right" size={15} />
            <div className={`sd-stage ${layerPhase === "done" ? "done" : layerPhase === "design" ? "on" : "dim"}`}>
              <span className="sd-stage-num mono">②</span>
              <div className="sd-stage-main">
                <span className="sd-stage-t">
                  设计阶段
                  <span className="sd-stage-ai designer"><Icon name="pen-tool" size={11} />AI 设计者</span>
                </span>
                {layerPhase === "done"
                  ? <span className="sd-stage-s"><Icon name="circle-check" size={11} color="var(--success)" />本层设计已完成</span>
                  : layerPhase === "design"
                    ? <span className="sd-stage-s">提出设计建议与变更，应用前需你确认</span>
                    : <span className="sd-stage-s">事实全部确认后进入</span>}
              </div>
              {layerPhase === "done" && <Icon name="circle-check" size={15} color="var(--success)" />}
            </div>
            {layerPhase === "done" && (
              <span className="sd-stage-donechip"><Icon name="circle-check" size={13} color="var(--success)" />本层已完成</span>
            )}
          </div>

          {taskFeedback && (
            <div className="sd-queue-gen" data-testid="task-running-feedback">
              <Icon name="loader-2" size={14} className="spin" />
              {taskFeedback}
            </div>
          )}

          {layerPhase !== "summarizing" && layerMaterialIssue && (
            <div className="sd-matban" data-testid="supplement-entry" id="sd-matban-supplement">
              <div className="sd-matban-head"><Icon name="triangle-alert" size={15} color="var(--warning)" />本层基线材料不足，AI 不编造节点</div>
              <div className="sd-matban-detail t-caption">补充当前层事实口径后，AI 总结者仅基于补充后的基线重新总结本层（新增事实仍需你确认）。</div>
              <textarea
                className="sd-ta"
                value={supplementText}
                onChange={(event) => {
                  setSupplementText(event.target.value);
                  if (supplementOk) setSupplementOk(false);
                }}
                placeholder="补充战略事实、边界或会议结论..."
              />
              <div className="sd-matban-acts">
                <Button variant="primary" size="sm" icon="rotate-ccw" disabled={!supplementText.trim()} onClick={handleSupplement}>提交补充并重新总结</Button>
              </div>
            </div>
          )}
          {layerPhase !== "summarizing" && supplementOk && (
            <div className="sd-matban ok" data-testid="supplement-ok">
              <Icon name="circle-check" size={14} color="var(--success)" />补充已提交 · AI 总结者已基于补充后的基线重新总结本层，新增事实仍需你确认
            </div>
          )}

          {/* 总结中：中部显示「事实总结中」提示 + 骨架卡占位（对齐原型 status==='summarizing'），AI 生成完才出节点卡。 */}
          {layerPhase === "summarizing" ? (
            <>
              <div className="sd-sum-note"><Icon name="loader-2" size={15} color="var(--ai)" className="spin" />AI 总结者正在总结 · 仅基于本层战略基线事实，不联网</div>
              {[0, 1, 2].map((i) => (
                <Card key={i} style={{ padding: 16, marginBottom: 10 }}>
                  <Skel w="38%" h={18} />
                  <Skel w="100%" h={12} style={{ marginTop: 10 }} />
                  <Skel w="82%" h={12} style={{ marginTop: 6 }} />
                </Card>
              ))}
            </>
          ) : (
          <>
          {(() => {
          const renderNode = (item: StrategySessionNode, sortable: boolean) => {
            /* 子节点（卡片第 7 字段）：由 parentId 关系派生，不另存数据。过滤 rejected 子节点。 */
            const childNames = session.nodes.filter((node) => node.parentId === item.id && node.status !== "rejected").map((node) => node.name);
            const ev = evidence[item.id];
            return (
            <article
              className={`sd-node ${item.status}${highlightNodeId === item.id ? " flash" : ""}${sortable ? " sd-node-drag" : ""}${dragNodeId === item.id ? " dragging" : ""}`}
              key={item.id} id={`sd-node-${item.id}`} data-testid={`strategy-node-card-${item.id}`}
              draggable={sortable || undefined}
              onDragStart={sortable ? () => { dragNodeIdRef.current = item.id; setDragNodeId(item.id); } : undefined}
              onDragOver={sortable ? (event) => event.preventDefault() : undefined}
              onDrop={sortable ? () => handleReorderTo(item.id) : undefined}
              onDragEnd={sortable ? () => { dragNodeIdRef.current = null; setDragNodeId(null); } : undefined}
            >
              <div className="sd-node-top">
                {sortable && <span className="sd-node-grip" title="拖拽排序"><Icon name="grip-vertical" size={15} color="var(--text-400)" /></span>}
                <span className="sd-node-type">{LAYERS.find((layer) => layer.key === item.type)?.label ?? item.type}</span>
                <span className="sd-node-name">{item.name}</span>
                <span className={`sd-node-st ${item.status === "confirmed" ? "conf" : "cand"}`}>
                  <Icon
                    name={item.status === "confirmed" ? "circle-check" : "circle-dot"}
                    size={11}
                    color={item.status === "confirmed" ? "var(--success)" : "var(--warning)"}
                  />
                  {statusText(item)}
                </span>
                {/* 优先级任何时候都可编辑（待确认 / 已确认均可）；仅拖拽排序限定在确认完之后。 */}
                <PrioritySelect value={item.priority} onChange={(p) => handlePriorityChange(item, p)} />
              </div>
              <div className="sd-node-field"><span className="sd-node-k">定义</span><span className="sd-node-v">{item.definition}</span></div>
              <div className="sd-node-field"><span className="sd-node-k">价值判断</span><span className="sd-node-v">{item.valueJudgment}</span></div>
              <div className="sd-node-field"><span className="sd-node-k">价值路径</span><span className="sd-node-v sd-node-path">{item.valuePath.join(" / ")}</span></div>
              <div className="sd-node-field"><span className="sd-node-k">子节点</span><span className="sd-node-v">{childNames.length ? `${childNames.length} 个 · ${childNames.join("、")}` : "—（下层解锁后由事实总结产出）"}</span></div>
              <div className="sd-node-foot">
                <button type="button" className="sd-evi-toggle" onClick={() => toggleEvidence(item)}>
                  <Icon name={ev?.open ? "chevron-up" : "chevron-down"} size={13} color="var(--text-500)" />依据基线条目 {item.baselineItemIds.length} 条
                </button>
                <div className="sd-node-acts">
                  <Button
                    variant="primary"
                    size="sm"
                    icon="check"
                    disabled={item.status !== "candidate"}
                    onClick={() => handleConfirmNode(item)}
                  >
                    确认
                  </Button>
                  {item.status === "candidate" && (
                    deleteArm === item.id
                      ? <Button variant="danger" size="sm" icon="trash-2" onClick={() => handleDeleteNode(item)}>再点一次确认删除</Button>
                      : <Button variant="secondary" size="sm" icon="trash-2" onClick={() => handleDeleteNode(item)}>删除</Button>
                  )}
                  {(item.status === "candidate" || item.status === "confirmed") && adjust?.nodeId !== item.id && (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="pencil-line"
                      onClick={() => startAdjust(item)}
                      title={item.status === "candidate" ? "调整待确认内容（仍走提案二次确认）" : "已确认节点不可直接编辑，调整走提案二次确认"}
                    >
                      调整
                    </Button>
                  )}
                </div>
              </div>
              {ev?.open && (
                <div className="sd-evi" data-testid={`evidence-region-${item.id}`}>
                  <div className="sd-evi-head t-micro"><Icon name="list-tree" size={12} color="var(--text-400)" />依据基线条目 · {item.baselineItemIds.length} 条（AI 总结本节点时引用）</div>
                  {ev.status === "loading" && (
                    <div className="sd-evi-empty t-caption"><Icon name="loader-2" size={12} className="spin" />加载基线条目…</div>
                  )}
                  {ev.status === "error" && (
                    <div className="sd-evi-empty t-caption">{ev.error ?? "基线条目加载失败"}</div>
                  )}
                  {ev.status === "ready" && ev.items.length === 0 && (
                    <div className="sd-evi-empty t-caption">暂无可见的基线条目。</div>
                  )}
                  {ev.status === "ready" && ev.items.map((baselineItem) => (
                    <div className="sd-evi-row" key={baselineItem.id}>
                      <SdSignalPill signal={baselineItem.signalType} />
                      <span className="sd-evi-stmt">{baselineItem.statement}</span>
                      {manager
                        ? <button type="button" className="sd-evi-cite" onClick={() => handleOpenCitation(item.id, baselineItem)}><Icon name="quote" size={12} color="var(--blue-primary)" />引用原文</button>
                        : <span className="sd-evi-lock" data-testid="evidence-drawer-locked"><Icon name="lock" size={12} color="var(--text-400)" />引用原文仅管理层可见</span>}
                    </div>
                  ))}
                </div>
              )}
              {adjust?.nodeId === item.id && (
                <div className="sd-adjust" data-testid={`node-adjust-${item.id}`}>
                  {adjust.phase === "input" && (
                    <>
                      <div className="sd-adjust-head"><Icon name="pencil-line" size={13} color="var(--blue-primary)" />输入自然语言调整意图 · AI 生成变更提案，应用前需你二次确认</div>
                      <textarea
                        className="sd-ta"
                        value={adjust.text}
                        onChange={(event) => setAdjust((current) => current ? { ...current, text: event.target.value } : current)}
                        placeholder="例：把定义边界收窄到只含核心人群，并写清优先级调整理由…"
                      />
                      <div className="sd-adjust-acts">
                        <Button variant="primary" size="sm" icon="sparkles" disabled={!adjust.text.trim()} onClick={handleAdjustGen}>生成变更提案</Button>
                        <Button variant="text" size="sm" onClick={handleAdjustCancel}>取消</Button>
                      </div>
                    </>
                  )}
                  {adjust.phase === "gen" && (
                    <div className="sd-adjust-gen"><Icon name="loader-2" size={15} color="var(--ai)" className="spin" />AI 正在按你的意图生成变更提案…</div>
                  )}
                  {adjust.phase === "ready" && adjust.proposal && (
                    <>
                      <div className="sd-adjust-head"><Icon name="sparkles" size={13} color="var(--ai)" />AI 生成的变更提案 · 你确认应用后才会生效</div>
                      <SdCompare before={adjust.proposal.beforeSnapshot} after={adjust.proposal.afterSnapshot} />
                      <div className="sd-adjust-acts">
                        <Button variant="primary" size="sm" icon="check" onClick={handleAdjustApply}>确认应用</Button>
                        <Button variant="secondary" size="sm" icon="x" onClick={handleAdjustCancel}>放弃</Button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </article>
            );
          };
          if (layerPhase === "confirm") {
            // 总结阶段：待确认事实只读逐条确认（框内滚动）；排序 / 优先级调整放到确认完之后。
            return (
              <div className="sd-confirmbox" data-testid="confirm-box">
                <div className="sd-confirmbox-head">
                  <span className="sd-confirmbox-t"><Icon name="list-checks" size={14} color="var(--text-500)" />待确认事实<span className="mono">{layerCandidateNodes.length}</span></span>
                  <span className="sd-confirmbox-hint">框内滚动 · 可调优先级</span>
                </div>
                <div className="sd-confirmbox-body">
                  {layerCandidateNodes.length === 0
                    ? <div className="sd-layer-empty" data-testid="layer-empty-state"><Icon name="circle-dashed" size={16} /><span>当前层暂无待确认事实，先确认父层或补充材料后再总结。</span></div>
                    : layerCandidateNodes.map((item) => renderNode(item, false))}
                </div>
              </div>
            );
          }
          // 设计 / 完成阶段：事实已全部确认，形成完整集合 → 可拖拽排序 + 调优先级。
          return (
            <div className="sd-confirmbox sd-sortbox" data-testid="confirmed-box">
              <div className="sd-confirmbox-head">
                <span className="sd-confirmbox-t"><Icon name="list-checks" size={14} color="var(--success)" />已确认事实<span className="mono">{orderedConfirmedNodes.length}</span></span>
                <span className="sd-confirmbox-hint"><Icon name="grip-vertical" size={11} />拖拽排序 · 可调优先级</span>
              </div>
              <div className="sd-confirmbox-body">
                {orderedConfirmedNodes.length === 0
                  ? <div className="sd-layer-empty" data-testid="layer-empty-state"><Icon name="circle-dashed" size={16} /><span>当前层暂无已确认事实。</span></div>
                  : orderedConfirmedNodes.map((item) => renderNode(item, true))}
              </div>
            </div>
          );
          })()}

          <div className={`sd-wsfoot ${layerPhase === "done" ? "done" : ""}`}>
            {layerPhase === "confirm" && (
              <span className="sd-wsfoot-note t-caption">
                <Icon name="circle-dot" size={13} color="var(--warning)" />
                逐条确认事实 · 尚有 {layerCandidateNodes.length} 条待确认{layerMaterialIssue ? " 及材料不足" : ""}，全部确认后自动进入设计阶段
              </span>
            )}
            {layerPhase === "design" && (
              <>
                <Button variant="primary" icon={nextLayerKey(activeLayer) === null ? "flag" : "arrow-right"} disabled={!designCleared} onClick={handleCompleteAndAdvance}>
                  {nextLayerKey(activeLayer) === null ? "完成本层" : "完成本层 · 进入下一层"}
                </Button>
                <span className="sd-wsfoot-note t-caption">
                  {designCleared
                    ? (nextLayerKey(activeLayer) === null ? "设计已处理完 · 八层已走完，可发布" : "设计已处理完 · 完成后自动进入下一层")
                    : `右侧尚有 ${layerPendingCount} 项设计决策待处理`}
                </span>
              </>
            )}
            {layerPhase === "done" && (
              <>
                <Icon name="circle-check" size={15} color="var(--success)" />
                <span className="t-caption" style={{ color: "var(--success)", fontWeight: 600 }}>本层已完成 · 节点已并入覆盖树</span>
              </>
            )}
          </div>
          </>
          )}
          </>
          )}
        </div>

        <aside className="sd-queue" aria-label="决策队列">
          <div className="sd-queue-head">
            <span className="t"><Icon name="inbox" size={15} color="var(--blue-primary)" />设计决策</span>
            {(layerPhase === "design" || layerPhase === "done")
              ? <span className="sd-stage-ai designer"><Icon name="pen-tool" size={11} />AI 设计者</span>
              : <span className="sd-queue-sub t-micro">第 {LAYERS.findIndex((layer) => layer.key === activeLayer) + 1} 层 · {currentLevel.label}</span>}
            <span className="sd-queue-n mono">{layerPendingCount}</span>
          </div>
          {/* 队列按层相位分流：总结与设计完全分开——设计决策仅在设计阶段出现；锁定/总结中/总结阶段各自空态。 */}
          {layerPhase === "locked" ? (
            <div className="sd-queue-empty t-caption">本层未解锁，暂无设计决策。</div>
          ) : layerPhase === "summarizing" ? (
            <div className="sd-queue-body">
              <div className="sd-queue-gen"><Icon name="loader-2" size={14} color="var(--ai)" className="spin" />AI 总结者正在基于本层战略基线总结事实…</div>
            </div>
          ) : layerPhase === "confirm" ? (
            <div className="sd-queue-body">
              <div className="sd-queue-empty t-caption">总结阶段 · 先在左侧确认事实；设计决策将在设计阶段由 AI 设计者给出。</div>
            </div>
          ) : (
            <div className="sd-queue-body">
              {proposalReady && <div className="sd-queue-done" data-testid="proposal-ready-badge"><Icon name="circle-check" size={16} />AI 已按你的修改生成结果，待你审阅后决定是否采纳</div>}
              {proposalPreview && (
                <div className="sd-qcard sd-proposal-preview">
                  <div className="sd-qcard-top">
                    <span className="sd-kind"><Icon name="git-compare-arrows" size={11} />before/after</span>
                    <span className="sd-qcard-t">{proposalPreview.instruction}</span>
                  </div>
                  <SdCompare before={proposalPreview.beforeSnapshot} after={proposalPreview.afterSnapshot} />
                  <div className="sd-qcard-acts">
                    <Button variant="primary" size="sm" icon="check" onClick={handleApplyProposal}>采纳此修改</Button>
                    <Button variant="secondary" size="sm" icon="x" onClick={handleDropProposal}>放弃</Button>
                  </div>
                </div>
              )}
              {layerPendingCount === 0 && !proposalPreview && (
                <div className="sd-queue-done"><Icon name="circle-check" size={16} color="var(--success)" />本层完成 · 全部待决已处理</div>
              )}
              {QUEUE_GROUPS.map((group) => {
                // 队列按当前层切片（对齐原型 SDQueue：laySg/layPr/layQs/layMt 均 filter(layerIdx === cur)）。
                // 有效层口径与左栏/门控同源：design_suggestion 真后端 layerKey=null，按 nodeId→节点类型归层；
                // 仍无层的会话级决策 ?? SESSION_ROOT_LAYER 稳定归到根层一处显示，绝不被静默丢出队列。
                const groupItems = decisions.filter((decision) => decision.kind === group.kind && (effectiveLayerKey(session, decision) ?? SESSION_ROOT_LAYER) === activeLayer);
                const handledOfKind = layerHandled.filter((item) => item.kind === group.kind);
                if (groupItems.length === 0 && handledOfKind.length === 0) return null;
                const openCount = groupItems.filter(isOpenDecision).length;
                return (
                  <div className="sd-qgroup" key={group.kind}>
                    <div className="sd-qgroup-head">{group.no} {group.label} <span className="mono">{openCount}</span></div>
                    {groupItems.map((decision) => {
                      const targetNode = nodeForDecision(session, decision);

                      /* ① 候选节点：locate-only 细行（对齐原型 SDQueue ①）。确认/删除/调整都在节点卡上，
                         队列里只提供「定位」跳到对应节点卡，避免重复处置入口。 */
                      if (decision.kind === "candidate_node") {
                        return (
                          <button
                            type="button"
                            className="sd-qitem"
                            key={decision.id}
                            data-testid={`decision-queue-item-${decision.id}`}
                            onClick={() => decision.nodeId && handleLocate(decision.nodeId)}
                          >
                            <Icon name="circle-dot" size={13} color="var(--warning)" />
                            <span className="sd-qitem-t">{targetNode?.name ?? decision.title}</span>
                            <span className="sd-qitem-cta">定位<Icon name="arrow-right" size={12} color="var(--text-400)" /></span>
                          </button>
                        );
                      }

                      /* ⑤ 材料不足：细行 +「去补充」CTA 滚动到补充横幅（对齐原型 sd-qitem.mat），不走采纳/驳回——
                         材料不足的解决路径是补充横幅，不是把任务采纳/驳回。 */
                      if (decision.kind === "material_insufficiency") {
                        return (
                          <button
                            type="button"
                            className="sd-qitem mat"
                            key={decision.id}
                            data-testid={`decision-queue-item-${decision.id}`}
                            onClick={() => {
                              const el = document.getElementById("sd-matban-supplement");
                              if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ behavior: "smooth", block: "center" });
                            }}
                          >
                            <Icon name="triangle-alert" size={13} color="var(--warning)" />
                            <span className="sd-qitem-t">{decision.title}</span>
                            <span className="sd-qitem-cta">去补充<Icon name="arrow-right" size={12} color="var(--text-400)" /></span>
                          </button>
                        );
                      }

                      /* ④ 设计反问：textarea +「提交回答」/ 已回答态（对齐原型 ④），不提供采纳/驳回——
                         反问是 AI 向人提问，人写下判断后写入会话留痕供 AI 修订。 */
                      if (decision.kind === "design_question") {
                        const answer = qaAnswers[decision.id];
                        return (
                          <div className="sd-qcard design_question" key={decision.id} data-testid={`decision-queue-item-${decision.id}`}>
                            <div className="sd-qcard-top">
                              <span className="sd-kind" style={{ color: "var(--ai)", background: "var(--ai-soft)" }}><Icon name="circle-help" size={11} color="var(--ai)" />反问</span>
                              <span className="sd-qcard-t">{decision.title}</span>
                            </div>
                            <div className="sd-qcard-reason t-caption">{decision.summary}</div>
                            {answer ? (
                              <div className="sd-qa-done">
                                <div className="t-micro" style={{ color: "var(--text-400)" }}>你的回答 · 已写入会话留痕</div>
                                <div className="sd-qa-ans t-caption">{answer}</div>
                              </div>
                            ) : (
                              <>
                                <textarea
                                  className="sd-ta"
                                  value={qaDraft[decision.id] ?? ""}
                                  onChange={(event) => {
                                    const value = event.target.value;
                                    setQaDraft((current) => ({ ...current, [decision.id]: value }));
                                  }}
                                  placeholder="写下你的判断与依据，AI 将据此修订设计建议…"
                                />
                                <div className="sd-qcard-acts">
                                  <Button variant="primary" size="sm" icon="send" disabled={!(qaDraft[decision.id] ?? "").trim()} onClick={() => handleAnswerQuestion(decision)}>提交回答</Button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      }

                      /* ② 设计建议 / ③ 节点变更提案：决策卡。建议=采纳/驳回/修改后采纳；提案=确认应用/放弃（提案本身即 after，无修改后采纳，也不带定位）。 */
                      const isProposal = decision.kind === "node_change_proposal";
                      const suggestionMeta = decision.kind === "design_suggestion" && decision.suggestionKind
                        ? SUGGEST_KIND_META[decision.suggestionKind]
                        : null;
                      return (
                        <div className={`sd-qcard ${decision.kind}`} key={decision.id} data-testid={`decision-queue-item-${decision.id}`}>
                          <div data-testid="decision-queue-item">
                            <div className="sd-qcard-top">
                              {suggestionMeta
                                ? <span className="sd-kind" style={{ color: suggestionMeta.c, background: suggestionMeta.bg }}><Icon name={suggestionMeta.icon} size={11} color={suggestionMeta.c} />{suggestionMeta.label}</span>
                                : <span className={`sd-kind ${group.cls}`}><Icon name={group.icon} size={11} />{group.label}</span>}
                              <span className="sd-qcard-t">{decision.title}</span>
                            </div>
                            <div className="sd-qcard-reason t-caption">{decision.summary}</div>
                            {/* ③ 节点变更提案：内联 before/after 二次确认（对齐原型 SDCompare）。后端 emit 提案决策时带快照。 */}
                            {isProposal && decision.beforeSnapshot && decision.afterSnapshot && (
                              <SdCompare before={decision.beforeSnapshot} after={decision.afterSnapshot} />
                            )}
                            {/* 缺 before/after（真后端 pending 序列化暂未带快照=已登记契约缺口）→ 降级态，不给盲「确认应用」。 */}
                            {isProposal && !(decision.beforeSnapshot && decision.afterSnapshot) && (
                              <div className="sd-qcard-degraded t-caption" data-testid={`proposal-no-snapshot-${decision.id}`}>
                                <Icon name="triangle-alert" size={12} color="var(--warning)" />变更对照（调整前/调整后）暂不可用，确认应用前需先补全提案详情。
                              </div>
                            )}
                            {isProposal && !targetNode && (
                              <div className="sd-qcard-degraded t-caption" data-testid={`proposal-no-target-${decision.id}`}>
                                <Icon name="triangle-alert" size={12} color="var(--warning)" />目标节点已不可用，请放弃该提案。
                              </div>
                            )}
                            {decision.nodeId && <div className="sd-qcard-meta t-micro">影响节点：{targetNode?.name ?? decision.nodeId}</div>}
                          </div>

                          {reviseId === decision.id && (
                            <div className="sd-qedit">
                              <textarea className="sd-ta" value={reviseText} onChange={(event) => setReviseText(event.target.value)} />
                              <div className="sd-qcard-acts">
                                <Button variant="primary" size="sm" icon="sparkles" disabled={!reviseText.trim()} onClick={() => handleRevise(decision)}>让 AI 修改</Button>
                                <Button variant="text" size="sm" onClick={() => setReviseId(null)}>取消</Button>
                              </div>
                            </div>
                          )}

                          {reviseId !== decision.id && (
                            <div className="sd-qcard-acts">
                              <Button
                                variant="primary"
                                size="sm"
                                icon="check"
                                disabled={isProposal && (!(decision.beforeSnapshot && decision.afterSnapshot) || !targetNode)}
                                onClick={() => handleAccept(decision)}
                              >
                                {isProposal ? "确认应用" : "采纳"}
                              </Button>
                              <Button variant="secondary" size="sm" icon="x" onClick={() => handleReject(decision)}>{isProposal ? "放弃" : "拒绝"}</Button>
                              {/* 门控用已解析的 targetNode 而非裸 decision.nodeId：nodeId 指向已驳回/失效节点时 targetNode 为 null，
                                  此时不渲染「修改后采纳」——否则点击后 handleRevise 因取不到 targetNode 静默不动，是死按钮。 */}
                              {!isProposal && targetNode && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  icon="pencil-line"
                                  onClick={() => {
                                    setReviseId(decision.id);
                                    setReviseText("");
                                  }}
                                >
                                  修改
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {handledOfKind.map((item) => {
                      const meta = HANDLED_OUTCOME_META[item.outcome];
                      return (
                        <div className="sd-qitem handled" key={`handled-${item.id}`} data-testid={`handled-decision-${item.id}`}>
                          <Icon name={meta.negative ? "x" : "check"} size={13} color={meta.negative ? "var(--text-400)" : "var(--success)"} />
                          <span className="sd-qitem-t">{item.title}</span>
                          <span className="sd-qhandled">{meta.label}</span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>

      <CitationDrawer panel={evidencePanel} onClose={() => setEvidencePanel(null)} />
      <PublishPreviewDrawer preview={publishPreview} onClose={() => setPublishPreview(null)} onPublish={handlePublish} />
    </div>
  );
}


Object.assign(window, { StrategyConvertPage });
})();
