/* ============================================================
   规则治理 · 数据层（pages_rules_data.jsx）
   ------------------------------------------------------------
   文件定位：
     「规则」是全站 AI 自治运行的**硬约束**，是技能（skill）的**上位**——
     技能 = 某个 AI 员工"怎么把活干漂亮"（软、可自主进化、按员工归属）；
     规则 = 全公司"必须 / 不许"（硬、确定性、需管理者确认），不依赖 AI 自觉，
     而是落在流程的闸门 / 校验 / 准则上强制生效。规则可约束（绑定）多个技能，
     但规则本身不是技能。
   数据来源：本文件全部为 mock。⚠后端契约 处需对接「规则中枢 / 治理服务」。
   【评审合并】独立「规则治理」页已并入经验资产库：规则＝经验资产的强制型子集，
   统一在经验资产库维护与呈现（enforce 字段区分约束强度），任意 AI 节点 RAG 检索
   均可命中。⚠后端契约（合并后）：规则与经验资产同库同表，本文件的 RULES 仅为
   原型 mock；真实实现统一 GET /api/exp-assets（含 enforce/targets/gate）。
   页面契约：
     · 上游：知识库决策显性化、AI 自主进化、管理者手工设定 → 写入规则中枢；
     · 下游：被经验资产库（pages_b7_knowledge.jsx 的 eaAssetFromRule 适配器）投影为
             资产卡片渲染；rulesForSkill 反查被 Skill 工作台（pages_ai_staff*.jsx）消费
             做“受规则约束”引用；
     · 数据流：规则的 mode（作用方式）决定它在底层 Agent 框架（LangGraph）里如何生效——
             gate_human → interrupt() 人审闸门；block_auto → 图条件边上的确定性校验；
             soft → 随调用注入节点 prompt 的策略配置。三者互不冲突、各司其职。
     · 加载顺序：本文件须排在 pages_b8_rules.jsx 与 pages_ai_staff.jsx 之前。
   ============================================================ */

/* ------------------------------------------------------------
   @typedef RuleMode  规则的「作用方式」——决定它如何强制生效（说人话 + 技术映射）
   @typedef RuleTarget  规则的「作用对象」——它具体绑在哪个闸门 / 哪类技能上
   @typedef GovRule  一条生效规则
   ------------------------------------------------------------
   @typedef {Object} RuleTarget
   @property {('gate'|'skill')} kind   gate=流程闸门 / skill=AI 技能（方法论）
   @property {string}  label           展示名（说人话）
   @property {string=} skillId         kind=skill 时，对应技能 id（与员工 skillBase 的 id 对齐）  // ⚠后端契约
   @property {string=} staff           kind=skill 时，所属 AI 员工名

   @typedef {Object} GovRule
   @property {string}  id        规则号（如 'R-ACCEPT-CRIT'）                       // ⚠后端契约 主键
   @property {string}  ico       lucide 图标名
   @property {string}  t         规则名（说人话）
   @property {string}  s         规则正文（唯一出处，技能侧只引用不复制）
   @property {('gate_human'|'block_auto'|'soft')} mode  作用方式，取值见 RULE_MODE
   @property {('global'|'portfolio'|'project')}   scope 作用范围，取值见 RULE_SCOPE
   @property {RuleTarget[]} targets  作用对象（闸门 / 受约束技能）
   @property {('human'|'decision'|'auto')} source  来源：人工设定 / 决策显性化 / AI 自主进化
   @property {string}  srcText   来源说明
   @property {string=} srcRoute  来源可跳转的路由 id（如 'knowledge'）
   @property {string=} by        设定 / 确认人
   @property {string=} when      生效日期
   @property {Object=} gate      仅 gate_human：{ when 触发条件, route 处置去处, routeLabel }  // ⚠后端契约 interrupt 闸门
   @property {boolean=} pending  true=待管理者确认才全域生效
   @property {string=} pendingWhy    待确认的原因（说人话）
   @property {string=} pendingSince  提交时间
   @property {boolean=} system   true=系统底座、不可关闭（如留痕不可篡改）
*/

/* 作用方式枚举 —— 面向管理者用「说人话」，dev 字段给底层框架映射（不在主界面暴露黑话）。 */
const RULE_MODE = {
  gate_human: {
    label: '必须人来批', short: '人审闸门',
    desc: '命中后流程会停下，必须由管理者授权才能继续。',
    icon: 'gavel', c: 'var(--warning)', bg: 'var(--warning-bg)',
    dev: '底层：在 Agent 流程上触发一次"暂停等人"（interrupt 闸门），人处置后再放行。', // ⚠后端契约
  },
  block_auto: {
    label: '不合规就拦', short: '自动校验',
    desc: '系统自动判定，不满足就退回 / 不放行，无需惊动人。',
    icon: 'shield-x', c: 'var(--blue-primary)', bg: 'var(--blue-tint)',
    dev: '底层：流程节点之间的一道确定性校验（条件边），不过就拦下或改道。',
  },
  soft: {
    label: 'AI 须遵照', short: '工作准则',
    desc: '写进 AI 的工作准则，每次调用都照着办并留痕，但不硬性拦截。',
    icon: 'compass', c: 'var(--ai)', bg: 'var(--ai-soft)',
    dev: '底层：作为策略配置注入相关节点的提示词，随调用生效（改规则即改行为，不必逐个改技能）。',
  },
};

/* 作用范围枚举。 */
const RULE_SCOPE = {
  global:    { label: '全域统一', icon: 'globe',        c: 'var(--text-700)' },
  portfolio: { label: '项目集内', icon: 'folder-kanban', c: 'var(--text-700)' },
  project:   { label: '单项目',   icon: 'box',          c: 'var(--text-700)' },
};

/* 来源枚举（原 RU_RULE_SRC）。 */
const RULE_SOURCE = {
  human:    { label: '人工设定',    icon: 'user-cog',  c: 'var(--text-500)',     bg: 'var(--neutral-bg)' },
  decision: { label: '决策显性化',  icon: 'lightbulb', c: 'var(--blue-primary)', bg: 'var(--blue-tint)' },
  auto:     { label: 'AI 自主进化', icon: 'sparkles',  c: 'var(--ai)',           bg: 'var(--ai-soft)' },
};

/* ------------------------------------------------------------
   生效规则全集
   ------------------------------------------------------------
   每条规则显式声明三件事（回答"它作用于什么 / 怎么作用 / 作用多大范围"）：
     mode 作用方式 · targets 作用对象 · scope 作用范围。
   targets 里 kind=skill 的项，skillId 与 AI 员工 skillBase 对齐 —— 这是"规则约束技能"
   的唯一绑定来源，技能侧通过 rulesForSkill 反查后只做引用，不再复制规则正文。 */
const RULES = [
  {
    id: 'R-CHARTER', ico: 'clipboard-check', t: '统一立项门槛',
    s: '候选方向须通过战略对齐、可行性与算力配额三项校验方可立项。',
    mode: 'block_auto', scope: 'global',
    targets: [{ kind: 'gate', label: '自动立项 · 立项门槛校验' }],
    source: 'human', srcText: '管理者设定 · 制度固化', by: '管理者', when: '2026-03-01',
  },
  {
    id: 'R-DECOMP', ico: 'git-fork', t: '理想化状态自上而下拆解',
    s: '目标须由理想化状态逐级拆解，每级可追溯、可验收，不漂移。',
    mode: 'soft', scope: 'global',
    targets: [
      { kind: 'skill', label: '理想化状态建模', skillId: 'SK-IDEAL', staff: 'AI 项目负责人' },
      { kind: 'skill', label: '目标分级拆解', skillId: 'SK-DECOMP', staff: 'AI 项目负责人' },
    ],
    source: 'human', srcText: '管理者设定 · 制度固化', by: '管理者', when: '2026-03-01',
  },
  {
    id: 'R-ACCEPT-CRIT', ico: 'scan-text', t: '目标须带可量化验收口径',
    s: '任何进入执行编排的目标，必须在拆解阶段即附可量化验收口径，否则不予放行。',
    mode: 'block_auto', scope: 'global',
    targets: [
      { kind: 'skill', label: '目标分级拆解', skillId: 'SK-DECOMP', staff: 'AI 项目负责人' },
      { kind: 'skill', label: '逐环审核', skillId: 'SK-LOOP', staff: 'AI 验收官' },
    ],
    source: 'decision', srcText: '由一次管理决策显性化 · 知识库 DEC-2026-0061', srcRoute: 'knowledge', by: '张明', when: '2026-06-02',
  },
  {
    id: 'R-ACCEPT-LOOP', ico: 'circle-check', t: '逐级验收闭环',
    s: '每级目标自下而上逐环验收，附可量化证据，未达标即退回。',
    mode: 'block_auto', scope: 'global',
    targets: [
      { kind: 'skill', label: '逐环审核', skillId: 'SK-LOOP', staff: 'AI 验收官' },
      { kind: 'skill', label: '验收判定', skillId: 'SK-VERDICT', staff: 'AI 验收官' },
    ],
    source: 'human', srcText: '管理者设定 · 制度固化', by: '管理者', when: '2026-03-01',
  },
  {
    id: 'R-COST', ico: 'receipt', t: '大额成本审批',
    s: '单次算力 / 采购成本超阈值（¥50,000）须经管理者授权并全程留痕。',
    mode: 'gate_human', scope: 'global',
    gate: { when: '单次成本 > ¥50,000', route: 'awaiting', routeLabel: '介入工作台' },
    targets: [
      { kind: 'gate', label: '介入工作台 · 大额成本闸门' },
      { kind: 'skill', label: '卡点识别', skillId: 'SK-BLOCK', staff: 'AI 风控官' },
    ],
    source: 'human', srcText: '管理者设定 · 制度固化', by: '管理者', when: '2026-03-01',
  },
  {
    id: 'R-CLOSURE', ico: 'octagon-alert', t: '强制结项双重确认',
    s: '强制结项须经管理者审批与负责人确认双重签署方可生效。',
    mode: 'gate_human', scope: 'global',
    gate: { when: '触发强制结项条件', route: 'closure', routeLabel: '结项审批' },
    targets: [
      { kind: 'gate', label: '结项审批 · 强制结项闸门' },
      { kind: 'skill', label: '越级上报', skillId: 'SK-ESCAL', staff: 'AI 风控官' },
    ],
    source: 'human', srcText: '管理者设定 · 制度固化', by: '管理者', when: '2026-03-01',
  },
  {
    id: 'R-RISK-TREND', ico: 'trending-down', t: '风险分级趋势降权',
    s: '风险分级须结合趋势：短时波动降权，仅持续恶化才升级越报。',
    mode: 'soft', scope: 'global',
    targets: [{ kind: 'skill', label: '风险分级', skillId: 'SK-RISK', staff: 'AI 风控官' }],
    source: 'auto', srcText: 'AI 风控官自主进化 · 风险分级 v2.3', srcRoute: 'ai-staff',
    pending: true, pendingSince: '2 小时前',
    pendingWhy: 'AI 风控官据「关注级误报过多、淹没真实风险」自主进化出该规则（v2.3）。它会改变全局风险分级的判定方式，须你确认后方可全域生效。',
  },
  {
    id: 'R-TRANSFER', ico: 'recycle', t: '结项能力须做可迁移性标注',
    s: '强制结项时须对能力组件做「可迁移 / 归档 / 终止」三态标注，可迁移部分转入复用池。',
    mode: 'block_auto', scope: 'global',
    targets: [{ kind: 'gate', label: '结项审批 · 能力归纳校验' }],
    source: 'decision', srcText: '由一次管理决策显性化 · 知识库 DEC-2026-0047', srcRoute: 'knowledge',
    pending: true, pendingSince: '1 天前',
    pendingWhy: '由管理者在一次强制结项中的决策显性化而来（知识库 DEC-2026-0047），拟作为强制结项的默认校验，须你确认后方可全域生效。',
  },
  {
    id: 'R-AUDIT', ico: 'lock', t: '留痕不可篡改',
    s: '所有动作 append-only 写入，唯一事实来源，仅可追加、不可删改。',
    mode: 'block_auto', scope: 'global', system: true,
    targets: [
      { kind: 'gate', label: '全局留痕 · append-only 写入' },
      { kind: 'skill', label: 'append-only 留痕', skillId: 'SK-AUDIT', staff: 'AI 风控官' },
    ],
    source: 'human', srcText: '系统固化 · 不可关闭', by: '系统', when: '—',
  },
];

/* ------------------------------------------------------------
   纯函数选择器（从 RULES 派生，不持有平行状态）
   ------------------------------------------------------------ */

/* 待确认规则：pending 且未被本地确认 / 驳回。state = { ratified:{id:true}, dismissed:{id:true} } */
function pendingRules(state) {
  const { ratified = {}, dismissed = {} } = state || {};
  return RULES.filter(r => r.pending && !ratified[r.id] && !dismissed[r.id]);
}

/* 已确认生效规则数（非 pending、或已被本地确认）。 */
function ratifiedCount(state) {
  const { ratified = {} } = state || {};
  return RULES.filter(r => !r.pending || ratified[r.id]).length;
}

/* 按作用方式分组，返回 [{ mode, meta, items }]，空组省略。 */
function rulesByMode() {
  return Object.keys(RULE_MODE).map(mode => ({
    mode, meta: RULE_MODE[mode], items: RULES.filter(r => r.mode === mode),
  })).filter(g => g.items.length);
}

/* 反查：某技能 id 受哪些规则约束 —— 被 AI 员工档案抽屉消费，做"受规则约束"引用，
   从而保证规则正文只在规则侧写一次，技能侧不复制。 */
function rulesForSkill(skillId) {
  if (!skillId) return [];
  return RULES.filter(r => (r.targets || []).some(t => t.kind === 'skill' && t.skillId === skillId));
}

/* 导出（靠 window 跨文件共享，见 ARCHITECTURE.md）。 */
Object.assign(window, {
  RULES, RULE_MODE, RULE_SCOPE, RULE_SOURCE,
  pendingRules, ratifiedCount, rulesByMode, rulesForSkill,
});
