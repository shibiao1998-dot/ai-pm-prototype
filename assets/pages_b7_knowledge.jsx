/* ============================================================
   批 7 · 页面 7.3 · 经验资产库（issue #419 原生移植）
   ------------------------------------------------------------
   取代旧「知识库」页（KnowledgeStandalone）。统一实体「经验资产」：
     · 类型 kind：结项经验 closure / 专家知识 expert / 规则 rule
     · 作用域 scope：平台全局 platform / 指定项目集 program
     · 来源 source：结项提炼 closure / 人工决策理由提炼 decision / 专家人工录入 manual
               / 管理者制度设定 policy / AI 自主进化 evolve
     · 状态 status：待管理层确认 pending / 已生效 active / 已停用 retired
     · 被检索赋能统计 usage：三消费点 拆解 decompose / 执行 execute / 卡点 stuck
   ------------------------------------------------------------
   【评审合并】规则治理（原 pages_b8_rules.jsx 独立页）已并入本库，合并逻辑：
     ① 统一实体：规则本质上也是经验资产（专家经验 / 全局制度），统一维护在经验
        资产库；系统任意 AI 节点做 RAG 检索时都可能命中这些内容。
     ② 新增维度「约束强度 enforce」区分资产如何生效（而非用两个页面区分）：
        · advisory 仅参考（默认）：检索注入上下文，AI 参考不强制（结项经验/专家知识）
        · soft AI 须遵照：注入相关节点提示词，随调用生效并留痕，不硬拦
        · block_auto 不合规就拦：流程节点间确定性校验，不过即拦/退回
        · gate_human 必须人来批：命中即暂停等人，管理者授权后放行
     ③ 数据不双写：强制型规则仍以 pages_rules_data.jsx 的 RULES 为唯一出处（其
        rulesForSkill 反查被 Skill 工作台消费），本页用 eaAssetFromRule 适配器把
        RULES 投影为资产卡片；重复条目（同一规则两处存）用 EA_GOV_DEDUPE 去重，
        保留 EA 侧富内容并补上 enforce/targets。
     ④ 入口收敛：侧栏「规则治理」已移除；路由 'rules' 保留为别名指向本页（介入
        工作台等处「关联规则 / 送治理确认」跳转不断链）；window.__openRuleId 直达
        对应资产详情抽屉。待确认规则变更（原规则治理待确认区）归入本页 pending
        状态 + 确认/驳回门（AssetDetailDrawer），与候选规则确认队列并存。
     ⚠后端契约（合并后）：规则中枢与经验资产同库同表，GET /api/exp-assets 统一返回
        （含 enforce/targets/gate 字段）；PATCH /api/exp-assets/{id}/status 确认/驳回/停用；
        enforce ≠ advisory 的资产变更需同步下发至闸门/提示词注入管道（原规则中枢职责）。
   ------------------------------------------------------------
   四处界面：① 主页 ② 资产详情抽屉 ③ 候选规则确认队列（大抽屉） ④ 专家知识录入抽屉。
   复用真组件：components.jsx（Icon/Button/Card/Drawer/EmptyState/Toast）+
               doc_kit.jsx（DocDoc/DocBanner/DocSec/DocPara/DocMeta/DocList/DocLog）+
               shell.jsx（Breadcrumb）。数据 mock（本文件内联）。
   全局前缀 EA_* / ExpAssets* 防撞名；无 rest 解构（避免 Babel 顶层 _excluded 冲突）。
   ============================================================ */

/* ---------- 元数据映射 ---------- */
const EA_KIND_META = {
  closure: { label: '结项经验', icon: 'package-check', c: 'var(--closure)', bg: 'var(--closure-bg)' },
  expert:  { label: '专家知识', icon: 'graduation-cap', c: '#0F766E', bg: '#E4F5F1' },
  /* 规则：含决策理由提炼的决策规则与制度设定的全局规则（评审合并：原规则治理并入） */
  rule:    { label: '规则', icon: 'scan-text', c: 'var(--blue-primary)', bg: 'var(--blue-tint)' },
};
const EA_SCOPE_META = {
  platform: { label: '平台全局', icon: 'globe' },
  program:  { label: '指定项目集', icon: 'layout-grid' },
};
const EA_STATUS_META = {
  pending: { label: '待管理层确认', icon: 'hourglass', c: '#B45309', bg: '#FEF3E2' },
  active:  { label: '已生效', icon: 'badge-check', c: '#15803D', bg: '#E6F4EA' },
  retired: { label: '已停用', icon: 'ban', c: 'var(--text-400)', bg: 'var(--canvas)' },
};
const EA_SOURCE_META = {
  closure:  { label: '项目结项提炼', icon: 'package-check' },
  decision: { label: '人工决策理由提炼', icon: 'gavel' },
  manual:   { label: '专家人工录入', icon: 'pen-line' },
  /* 评审合并新增两类来源（原规则治理 RULE_SOURCE 的 human / auto） */
  policy:   { label: '管理者制度设定', icon: 'user-cog' },
  evolve:   { label: 'AI 自主进化', icon: 'sparkles' },
};

/* ---------- 约束强度（评审合并新增维度） ----------
   区分资产如何生效；label 面向管理者说人话，dev 注释给底层映射：
     advisory  → 检索注入上下文（RAG），AI 参考不强制
     soft      → 策略配置注入相关节点提示词，随调用生效并留痕
     block_auto→ 流程节点间确定性校验（条件边），不过即拦
     gate_human→ 人审闸门（interrupt），管理者授权后放行 */
const EA_ENFORCE_META = {
  advisory:   { label: '仅参考',    icon: 'book-open', c: 'var(--text-500)',     bg: 'var(--neutral-bg)', desc: '检索命中后作为上下文注入，AI 参考不强制。' },
  soft:       { label: 'AI 须遵照', icon: 'compass',   c: 'var(--ai)',           bg: 'var(--ai-soft)',    desc: '写进 AI 工作准则，每次调用都照着办并留痕，不硬性拦截。' },
  block_auto: { label: '不合规就拦', icon: 'shield-x', c: 'var(--blue-primary)', bg: 'var(--blue-tint)',  desc: '系统自动判定，不满足就退回 / 不放行，无需惊动人。' },
  gate_human: { label: '必须人来批', icon: 'gavel',    c: 'var(--warning)',      bg: 'var(--warning-bg)', desc: '命中后流程停下，必须由管理者授权才能继续。' },
};

/* ---------- 资产 mock 数据（三类型 × 两作用域 × 三状态样例） ---------- */
const EA_ASSETS = [
  /* —— 结项经验（平台全局，已生效） —— */
  {
    id: 'EA-2026-0137', kind: 'closure', scope: 'platform', scopeName: '平台全局',
    source: 'closure', status: 'active',
    title: '中台类项目应以理想化状态为锚自上而下逐级拆解、逐级验收闭环',
    summary: '「智能履约调度中台」正常结项提炼：五级拆解配合自下而上逐级验收，目标不漂移、进度可追溯；关键外部依赖须立项即双源冗余。',
    body: [
      '项目以「履约调度全面智能化、时效与成本双优」为理想化状态立项，历时 11 周达成两条中短期目标与三条阶段目标，理想化状态推进度 92%，正常结项。',
      '过程中第三方运力 API 联通连续失败暴露单点依赖风险，触发理想化状态复盘并沉淀「双源冗余」方法论。结项时 AI 从项目记忆库中筛出可泛化条目，提炼为本条经验，经管理层确认入库。',
    ],
    points: [
      '理想化状态 → 中短期 → 阶段 → 周 → 事务的五级拆解，配合自下而上逐级验收，目标不漂移。',
      '关键外部数据依赖应在立项阶段即要求双源冗余，避免单点联通失败阻断核心目标。',
      '灰度放量 + 秒级回滚是高风险算法上线的稳妥范式，可直接复用。',
    ],
    trace: [
      { when: '2026-06-14', main: '来自「智能履约调度中台」(210137) 正常结项，AI 从记忆库可泛化条目提炼', tail: '结项提炼' },
      { when: '2026-06-14', main: '管理层张明确认入库，作用域设为平台全局', tail: '确认生效' },
    ],
    date: '2026-06-14', ver: 'v1.1',
    usage: { decompose: 18, execute: 4, stuck: 2 },
    cited: [
      { when: '2026-06-20', point: '拆解', main: '立项「智能定价试验台」拆解时注入本条，采用「灰度 + 回滚」范式' },
      { when: '2026-06-18', point: '拆解', main: '「客服知识中枢重构」中短期目标拆解引用「双源冗余」' },
    ],
    confirmedBy: '张明 · 高级项目管理', confirmedAt: '2026-06-14',
  },
  /* —— 专家知识（指定项目集，已生效） —— */
  {
    id: 'EA-2026-0142', kind: 'expert', scope: 'program', scopeName: '运营增长项目集',
    source: 'manual', status: 'active',
    title: '运营方向项目拆解须先定「北极星—输入指标」再拆动作，勿直接拆渠道',
    summary: '运营增长项目集专家录入：AI 为本项目集做目标拆解时，须先锚定北极星指标与其可归因的输入指标，再据输入指标反拆动作，避免一上来按渠道罗列任务。',
    body: [
      '运营方向的通病是把「多渠道铺量」当成目标本身，导致资源分散、无法归因。领域经验是：先确定唯一北极星指标（如周活跃留存），再拆出 2–3 个可直接归因的输入指标，最后才据输入指标反拆具体动作。',
      '本条由运营增长项目集负责人录入，供 AI 为该项目集下项目做中短期/阶段/事务拆解时注入，使拆解产出符合运营领域实际，而非套用通用工程拆法。',
    ],
    points: [
      '先定北极星指标 → 再拆可归因输入指标 → 最后据输入指标反拆动作。',
      '单一项目周期内输入指标不超过 3 个，超过即说明北极星未收敛。',
      '渠道是动作层，不是目标层；不得把「做某渠道」直接当作阶段目标。',
    ],
    trace: [
      { when: '2026-06-22', main: '由「运营增长项目集」负责人林浩人工录入', tail: '专家录入' },
      { when: '2026-06-22', main: '管理层李航确认入库，作用域限定运营增长项目集', tail: '确认生效' },
    ],
    date: '2026-06-22', ver: 'v1.0',
    usage: { decompose: 27, execute: 1, stuck: 0 },
    cited: [
      { when: '2026-06-28', point: '拆解', main: '「私域复购提升」阶段目标拆解注入本条，先定周复购率为北极星' },
      { when: '2026-06-25', point: '拆解', main: '「新客首单转化」中短期拆解据本条收敛输入指标至 2 个' },
    ],
    confirmedBy: '李航 · 管理者', confirmedAt: '2026-06-22',
  },
  /* —— 决策规则（平台全局，已生效） —— */
  {
    id: 'EA-2026-0061', kind: 'rule', scope: 'platform', scopeName: '平台全局',
    source: 'decision', status: 'active',
    /* 评审合并：本条即原规则治理 R-ACCEPT-CRIT（同一规则去重，见 EA_GOV_DEDUPE）——
       除检索参考外，还以确定性校验强制生效于下列技能 */
    enforce: 'block_auto', governance: true,
    targets: [
      { kind: 'skill', label: '目标分级拆解', skillId: 'SK-DECOMP', staff: 'AI 项目负责人' },
      { kind: 'skill', label: '逐环审核', skillId: 'SK-LOOP', staff: 'AI 验收官' },
    ],
    title: '进入执行的目标，必须在拆解阶段即附可量化验收口径',
    summary: '来自「逐环审核」一次人工决策理由提炼：管理者连续退回缺验收口径的目标并批注理由，AI 即时提炼为决策规则，卡点处置时先查本规则。',
    body: [
      '管理者在「逐环审核」中连续三次退回缺少可量化验收口径的目标，决策理由填写：「这种目标到验收时一定各执一词、来回返工，把可验收性从末端前移到拆解源头。」',
      'AI 据该理由即时提炼候选规则「情形 + 判断 + 理由」，挂待确认区；管理层确认后生效。此后介入 AI 遇同类卡点先检索本规则，命中即按规则自处理并引用出处。',
    ],
    points: [
      '情形：目标进入执行编排前缺可量化验收口径。',
      '判断：不予放行，退回拆解阶段补齐口径。',
      '理由：把可验收性从验收末端前移到拆解源头，让分歧在最便宜的阶段暴露。',
    ],
    trace: [
      { when: '2026-06-01', main: '来自「逐环审核」张明一次退回决策，AI 从其决策理由即时提炼', tail: '决策提炼' },
      { when: '2026-06-01', main: '管理层批量确认时通过本条，作用域平台全局', tail: '确认生效' },
    ],
    date: '2026-06-01', ver: 'v1.1',
    usage: { decompose: 12, execute: 6, stuck: 24 },
    cited: [
      { when: '2026-06-29', point: '卡点', main: '介入 AI 在「智能定价试验台」卡点命中本规则，自动退回并标注出处 EA-2026-0061' },
      { when: '2026-06-27', point: '执行', main: 'A2A 事务代表 Agent 引用本条回答外部 AI 关于验收口径的追问' },
    ],
    confirmedBy: '张明 · 高级项目管理', confirmedAt: '2026-06-01',
  },
  /* —— 决策规则（平台全局，已生效，风险分级） —— */
  {
    id: 'EA-2026-0058', kind: 'rule', scope: 'platform', scopeName: '平台全局',
    source: 'decision', status: 'active',
    /* 评审合并：对应原规则治理 R-RISK-TREND v1.0（其 v2.3 自主进化变更仍以待确认资产单独挂卡） */
    enforce: 'soft', governance: true,
    targets: [{ kind: 'skill', label: '风险分级', skillId: 'SK-RISK', staff: 'AI 风控官' }],
    title: '风险分级须结合趋势：短时波动降权，仅持续恶化才升级越报',
    summary: '来自「规则与留痕」一次人工决策：风控负责人下调关注级敏感度并填理由，AI 提炼为决策规则，供卡点处置检索。',
    body: [
      '风控负责人反馈「关注级预警过多、淹没了真实风险」，手动下调 AI 风控官关注级触发敏感度，决策理由：「预警的价值在于信噪比，把每个波动都升级等于没有预警。」',
      'AI 提炼候选规则并经管理层确认。卡点处置时介入 AI 先查本规则，对短时波动降权、仅持续恶化才上浮。',
    ],
    points: [
      '情形：同类风险出现短时波动预警。',
      '判断：降权处理，不升级；仅持续恶化才越级上报。',
      '理由：风险是过程量非瞬时量，趋势比单点更能反映真实恶化。',
    ],
    trace: [
      { when: '2026-05-25', main: '来自「规则与留痕」王彬一次阈值调整决策，AI 从理由提炼', tail: '决策提炼' },
      { when: '2026-05-25', main: '管理层确认入库，作用域平台全局', tail: '确认生效' },
    ],
    date: '2026-05-25', ver: 'v1.0',
    usage: { decompose: 0, execute: 3, stuck: 49 },
    cited: [
      { when: '2026-06-30', point: '卡点', main: '介入 AI 命中本规则，对「智能履约调度」短时波动降权、未上浮' },
    ],
    confirmedBy: '王彬 · 风控负责人', confirmedAt: '2026-05-25',
  },
  /* —— 结项经验（平台全局，强制结项，已生效） —— */
  {
    id: 'EA-2026-0151', kind: 'closure', scope: 'platform', scopeName: '平台全局',
    source: 'closure', status: 'active',
    title: '强制结项须区分「方向终止」与「能力可迁移」，产出不归零',
    summary: '「智能外呼增长助手」战略收缩强制结项提炼：话术合规与意向识别能力已转入自助服务场景复用；越早止损沉没成本越低。',
    body: [
      '顶层战略切换为「自助化优先」，主动外呼增长方向收缩，平台被动触发强制结项。AI 分析当前阶段全部产出后，标注话术引擎与意向识别模型为「可复用」、效果看板为「归档」、线路采购为「终止」。',
      '结项时 AI 提炼「方向终止 ≠ 能力归零」为可泛化经验，经管理层审批 + 负责人确认入库。',
    ],
    points: [
      '强制结项时区分「方向终止」与「能力可迁移」，可迁移部分转入复用池。',
      '战略级方向收缩越早触发止损，沉没成本越低。',
    ],
    trace: [
      { when: '2026-06-14', main: '来自「智能外呼增长助手」(210151) 强制结项，AI 提炼', tail: '结项提炼' },
      { when: '2026-06-14', main: '管理层审批 + 负责人确认入库', tail: '确认生效' },
    ],
    date: '2026-06-14', ver: 'v1.0',
    usage: { decompose: 6, execute: 0, stuck: 3 },
    cited: [
      { when: '2026-06-18', point: '拆解', main: '「智能客服自助引擎」立项引用可迁移话术合规能力' },
    ],
    confirmedBy: '李航 · 管理者', confirmedAt: '2026-06-14',
  },
  /* —— 专家知识（指定项目集，待确认，展示确认门） —— */
  {
    id: 'EA-2026-0166', kind: 'expert', scope: 'program', scopeName: '供应链数字化项目集',
    source: 'manual', status: 'pending',
    title: '供应链类项目立项须先做「关键单点依赖」清单，早于目标拆解',
    summary: '供应链数字化项目集专家录入，等待管理层确认：先识别关键单点依赖（运力/仓储/海关口岸），据此设计冗余，再进入目标拆解。',
    body: [
      '供应链领域项目的失败多源于对单点依赖估计不足（如单一运力商、单一口岸）。领域经验是立项阶段即产出「关键单点依赖」清单并设计冗余方案，再进入目标拆解。',
      '本条由供应链数字化项目集负责人录入，当前待管理层确认。确认后 AI 为该项目集拆解时将注入本条。',
    ],
    points: [
      '立项即产出关键单点依赖清单（运力 / 仓储 / 海关口岸 / 关键系统对接）。',
      '每个单点依赖须有冗余或降级方案，否则不进入目标拆解。',
    ],
    trace: [
      { when: '2026-07-01', main: '由「供应链数字化项目集」负责人录入，等待管理层确认', tail: '专家录入' },
    ],
    date: '2026-07-01', ver: 'v1.0（草案）',
    usage: { decompose: 0, execute: 0, stuck: 0 },
    cited: [],
  },
  /* —— 决策规则（指定项目集，已停用，展示停用态） —— */
  {
    id: 'EA-2026-0033', kind: 'rule', scope: 'program', scopeName: '运营增长项目集',
    source: 'decision', status: 'retired',
    title: '（已停用）外呼类事务默认走人工话术复核',
    summary: '早期决策规则，随外呼增长方向战略收缩已停用；保留留痕供审计，不再参与检索。',
    body: [
      '本规则来自外呼增长方向早期一次人工决策。随该方向战略收缩（见 EA-2026-0151），规则已由管理层停用，不再参与拆解/执行/卡点检索。',
      '停用而非删除：保留溯源留痕，便于审计「当时为何这么判、后来为何停用」。',
    ],
    points: [
      '情形：外呼类事务编排（已废弃场景）。',
      '判断：默认插入人工话术复核步骤。',
      '停用理由：外呼增长方向战略收缩，场景不再存在。',
    ],
    trace: [
      { when: '2026-04-10', main: '来自外呼增长方向一次人工决策，AI 提炼', tail: '决策提炼' },
      { when: '2026-06-16', main: '管理层李航停用，理由：方向战略收缩、场景消失', tail: '停用' },
    ],
    date: '2026-04-10', ver: 'v1.0（已停用）',
    usage: { decompose: 0, execute: 0, stuck: 0 },
    cited: [],
  },
];

/* ---------- 候选规则确认队列 mock（D4 核心新流程） ----------
   AI 从每次人工决策的「一句理由」即时提炼的候选规则（情形 + 判断 + 理由）→ 挂待确认区 →
   管理层逐条确认（入库生效）/ 驳回（必填驳回理由，不入库）。 */
const EA_CANDIDATES = [
  {
    id: 'CR-2026-0091',
    rule: '意见拍板采纳前，须核对采纳理由是否覆盖被驳回意见的核心分歧点',
    scene: '意见池 · 拍板采纳', who: '张明', whoRole: '高级项目管理', when: '2026-07-02 14:22',
    action: '在意见池拍板中采纳 A 方案、驳回 B 方案',
    reason: 'B 方案担心的回滚成本 A 方案已用灰度覆盖，采纳时必须把这点讲清楚，否则执行方会反复。',
    situation: '意见池存在多个竞争方案，管理者拍板采纳其一、驳回其余。',
    judgement: '采纳时须在理由中显式回应被驳回方案的核心分歧点，否则提示补充。',
    rationale: '拍板不回应分歧点，执行方会在执行中反复重提，决策等于没做完。',
    suggestScope: 'platform', suggestScopeName: '平台全局', suggestKind: 'rule', confidence: '高',
  },
  {
    id: 'CR-2026-0090',
    rule: '卡点处置终止某事务前，须确认其产出是否为下游事务的前置输入',
    scene: '介入工作台 · 卡点处置', who: '王彬', whoRole: '风控负责人', when: '2026-07-02 11:05',
    action: '在卡点处置中终止一个持续超期的采购事务',
    reason: '这个采购的清单是后面三个执行事务的输入，直接终止会连带卡住下游，得先改派不能终止。',
    situation: '卡点处置拟终止某事务，但该事务产出被下游多个事务依赖。',
    judgement: '不得直接终止，先评估下游依赖，改派或降级而非终止。',
    rationale: '终止有下游依赖的事务会引发连锁卡点，代价远大于单点超期。',
    suggestScope: 'platform', suggestScopeName: '平台全局', suggestKind: 'rule', confidence: '高',
  },
  {
    id: 'CR-2026-0089',
    rule: '运营项目终止确认时，须区分「渠道停投」与「已验证方法沉淀」',
    scene: '结项 · 强制结项确认', who: '李航', whoRole: '管理者', when: '2026-07-01 17:40',
    action: '确认一个运营增长子项目的强制结项',
    reason: '渠道虽然停投，但这个项目跑出来的私域裂变话术是验证过的，得沉淀成专家知识别丢了。',
    situation: '运营方向项目因渠道停投被强制结项，但过程中产出了已验证的方法。',
    judgement: '结项确认时须标注可沉淀的已验证方法，转专家知识候选，不随渠道停投一起作废。',
    rationale: '渠道是动作层、方法是资产层，两者价值独立，不应连带作废。',
    suggestScope: 'program', suggestScopeName: '运营增长项目集', suggestKind: 'rule', confidence: '中',
  },
  {
    id: 'CR-2026-0088',
    rule: '（低置信）例会中被口头否决的方案也应留一句理由',
    scene: '介入工作台 · 意见处置', who: '王彬', whoRole: '风控负责人', when: '2026-07-01 09:12',
    action: '驳回一条 AI 员工提出的加速上线建议',
    reason: '太急了。',
    situation: '管理者驳回 AI 建议，但决策理由过于简短。',
    judgement: '提示补充更具体的驳回理由后再提炼规则。',
    rationale: '「太急了」信息量不足，无法提炼出可复用的判断依据。',
    suggestScope: 'platform', suggestScopeName: '平台全局', suggestKind: 'rule', confidence: '低',
  },
];

/* ---------- 三消费点接入说明（静态展示） ---------- */
const EA_CONSUME_POINTS = [
  {
    id: 'decompose', icon: 'git-fork', c: 'var(--closure)', bg: 'var(--closure-bg)',
    label: '① 立项 / 目标拆解',
    desc: '注入作用域内的专家知识 + 结项经验作为参考上下文，使 AI 拆中短期 / 阶段 / 事务时符合领域实际、不重踩旧坑。',
    note: '仅检索管理层确认过的小库，不开全项目 RAG 进拆解。',
  },
  {
    id: 'execute', icon: 'network', c: 'var(--ai)', bg: 'var(--ai-soft)',
    label: '② 事务执行（A2A）',
    desc: 'A2A 事务代表 Agent 回答对方 AI 提问时，经验资产库作为四级补齐来源之一，外部执行的答疑有平台沉淀背书。',
    note: '引用出处随答复一并留痕。',
  },
  {
    id: 'stuck', icon: 'life-buoy', c: 'var(--blue-primary)', bg: 'var(--blue-tint)',
    label: '③ 卡点处置',
    desc: '介入 AI 遇卡点先检索决策规则，命中即按规则自处理并标注引用出处；未命中才上浮给人，同类问题不再重复找人。',
    note: '自处理每次都留痕（用了哪条规则、出处是哪次决策），可审计、可追。',
  },
];

/* ---------- 顶部横幅（原型方案稿标识）已删除——评审：功能页不放提示类内容。
   背景以注释存留：本页为经验资产库（issue #419，取代原「知识库」mock 页）。 ---------- */

/* ---------- 规则治理并入（评审合并）：RULES → 经验资产适配层 ----------
   数据不双写：强制型规则的唯一出处仍是 pages_rules_data.jsx 的 RULES（rulesForSkill
   反查被 Skill 工作台消费，保持不变）；本适配层只在渲染时把 RULES 投影为资产卡片。
   ⚠后端契约：真实实现中规则与经验资产同库同表（统一资产表 + enforce/targets/gate
   字段），无需本适配层；适配器仅为原型侧两份 mock 合流而存在。 */

/* 同一规则两处存的去重表：RULES id → 已承载其内容的 EA 资产 id（EA 侧保留富内容 +
   enforce/targets，RULES 侧条目不再重复投影） */
const EA_GOV_DEDUPE = { 'R-ACCEPT-CRIT': 'EA-2026-0061' };

/* GovRule → 经验资产形状（纯函数）：
   · kind 统一为 rule；enforce 直接取规则 mode（soft/block_auto/gate_human）
   · source 映射：human→policy 管理者制度设定 / decision→decision / auto→evolve
   · pending 规则 → status='pending'，走本页确认/驳回门（原规则治理待确认区职责并入）
   · 强制型资产不走检索注入，usage 置零，卡片/抽屉改呈现「绑定生效」 */
function eaAssetFromRule(r) {
  const srcMap = { human: 'policy', decision: 'decision', auto: 'evolve' };
  const src = srcMap[r.source] || 'policy';
  const em = EA_ENFORCE_META[r.mode] || EA_ENFORCE_META.advisory;
  return {
    id: r.id, kind: 'rule', governance: true, system: r.system,
    scope: r.scope === 'global' ? 'platform' : 'program',
    scopeName: r.scope === 'global' ? '平台全局' : '项目集',
    source: src, status: r.pending ? 'pending' : 'active',
    enforce: r.mode, targets: r.targets || [], gate: r.gate,
    title: r.t, summary: r.s,
    body: [
      r.s,
      r.pending && r.pendingWhy ? r.pendingWhy : `作用方式：${em.label}——${em.desc}`,
    ],
    points: (r.targets || []).map(t => (t.kind === 'gate' ? '作用闸门：' : `约束技能（${t.staff}）：`) + t.label),
    trace: [
      { when: (r.when && r.when !== '—') ? r.when : (r.pendingSince || '—'), main: r.srcText, tail: EA_SOURCE_META[src].label },
    ].concat(r.pending ? [] : [{ when: r.when || '—', main: `${r.by || '管理层'}确认生效，作用范围${r.scope === 'global' ? '平台全局' : '项目集内'}`, tail: '确认生效' }]),
    date: (r.when && r.when !== '—') ? r.when : '2026-07-01',
    ver: r.pending ? 'v1.0（草案）' : 'v1.0',
    usage: { decompose: 0, execute: 0, stuck: 0 }, cited: [],
    confirmedBy: r.pending ? undefined : (r.by || '管理层'),
    confirmedAt: r.pending ? undefined : r.when,
  };
}

/* 惰性取并入资产：脚本加载顺序上 pages_rules_data.jsx 在本文件之后，故在组件挂载时
   （所有脚本已就绪）再读 window.RULES，不在模块求值时读 */
function eaGovAssets() {
  return (window.RULES || []).filter(r => !EA_GOV_DEDUPE[r.id]).map(eaAssetFromRule);
}

/* ---------- 类型/来源/状态徽标 ---------- */
function EAKindBadge({ kind }) {
  const m = EA_KIND_META[kind];
  return <span className="ea-badge" style={{ color: m.c, background: m.bg }}><Icon name={m.icon} size={12} color={m.c} />{m.label}</span>;
}
function EAScopeBadge({ scope, name }) {
  const m = EA_SCOPE_META[scope];
  return <span className="ea-scope"><Icon name={m.icon} size={11} color="var(--text-400)" />{scope === 'program' ? name : m.label}</span>;
}
function EAStatusBadge({ status }) {
  const m = EA_STATUS_META[status];
  return <span className="ea-status" style={{ color: m.c, background: m.bg }}><Icon name={m.icon} size={11} color={m.c} />{m.label}</span>;
}
/* 约束强度徽标（评审合并）：仅参考为默认态不挂徽标，强制型（soft/block_auto/gate_human）才挂 */
function EAEnforceBadge({ enforce }) {
  const m = EA_ENFORCE_META[enforce || 'advisory'];
  return <span className="ea-enforce" style={{ color: m.c, background: m.bg }}><Icon name={m.icon} size={11} color={m.c} />{m.label}</span>;
}

/* ============================================================
   ② 资产详情抽屉
   ============================================================ */
function AssetDetailDrawer({ asset, onClose, onConfirm, onReject, onToast }) {
  const [rejecting, setRejecting] = React.useState(false);
  const [reason, setReason] = React.useState('');
  React.useEffect(() => { setRejecting(false); setReason(''); }, [asset]);
  React.useEffect(() => { refreshIcons(); });
  if (!asset) return <Drawer open={false} onClose={onClose} />;
  const km = EA_KIND_META[asset.kind];
  const sm = EA_SOURCE_META[asset.source];
  const em = EA_ENFORCE_META[asset.enforce || 'advisory'];
  // 强制型资产（评审合并：原规则治理条目）：另渲染作用对象区，生效方式区替代检索统计
  const isGov = !!(asset.enforce && asset.enforce !== 'advisory');
  const hasTargets = (asset.targets || []).length > 0;
  // 章节编号：插入「作用对象」后顺序后移
  const noTargets = '04', noTrace = hasTargets ? '05' : '04', noUsage = hasTargets ? '06' : '05', noCited = hasTargets ? '07' : '06';
  const usageTotal = asset.usage.decompose + asset.usage.execute + asset.usage.stuck;

  const footer = asset.status === 'pending' ? (
    rejecting ? (
      <div className="ea-reject-box">
        <label className="ea-reject-label"><Icon name="message-square-warning" size={13} color="var(--danger)" />驳回理由（必填）</label>
        <textarea className="ea-reject-input" value={reason} onChange={e => setReason(e.target.value)}
          placeholder="说明为何不予入库，例如：适用范围过窄 / 与已有规则冲突 / 理由证据不足…" rows={2} />
        <div className="ea-reject-actions">
          <Button variant="secondary" onClick={() => { setRejecting(false); setReason(''); }}>取消</Button>
          <Button variant="danger" icon="x-circle" disabled={!reason.trim()}
            onClick={() => { onReject(asset.id); onToast(`已驳回「${asset.id}」，未入库（留痕保留）`); }}>确认驳回</Button>
        </div>
      </div>
    ) : (
      <div className="ea-foot-row">
        <span className="t-micro" style={{ color: 'var(--text-400)', flex: 1 }}>
          <Icon name="hourglass" size={12} color="#B45309" style={{ verticalAlign: '-2px', marginRight: 4 }} />
          本条待管理层确认，确认后方可被三消费点检索。
        </span>
        <Button variant="secondary" icon="x" onClick={() => setRejecting(true)}>驳回</Button>
        <Button variant="primary" icon="badge-check"
          onClick={() => { onConfirm(asset.id); onToast(`已确认「${asset.id}」入库生效`); }}>确认入库</Button>
      </div>
    )
  ) : (
    <div className="ea-foot-row">
      <span className="t-micro" style={{ color: 'var(--text-400)', flex: 1 }}>
        {asset.status === 'active'
          ? <>已生效 · {asset.confirmedBy} 于 {asset.confirmedAt} 确认 · {isGov ? '绑定强制生效' : `近 30 日被检索 ${usageTotal} 次`}</>
          : <>本条已停用，不参与检索；留痕保留供审计。</>}
      </span>
      {asset.status === 'active' && !asset.system && <Button variant="secondary" icon="ban" onClick={() => onToast('已停用（演示）· 留痕保留')}>停用</Button>}
      {asset.system && <span className="t-micro" style={{ color: 'var(--text-400)' }}><Icon name="lock" size={12} color="var(--text-400)" style={{ verticalAlign: '-2px', marginRight: 3 }} />系统底座 · 不可停用</span>}
    </div>
  );

  return (
    <Drawer open={!!asset} onClose={onClose} width={640}
      title={asset.title}
      sub={`${asset.id} · ${km.label} · ${asset.scope === 'program' ? asset.scopeName : '平台全局'}`}
      icon={{ name: km.icon, color: km.c }}
      headRight={<span className="ea-drawer-status"><EAStatusBadge status={asset.status} /></span>}
      footer={footer}>
      <DocDoc>
        <DocBanner tone={asset.status === 'active' ? 'success' : asset.status === 'pending' ? 'warning' : 'ai'}
          icon={asset.status === 'active' ? 'badge-check' : asset.status === 'pending' ? 'hourglass' : 'archive'}>
          {asset.status === 'active' && <>本条经管理层确认已生效，作为{asset.scope === 'program' ? `「${asset.scopeName}」范围内` : '平台全局'}的可复用经验资产，在拆解 / 执行 / 卡点三点被检索赋能。</>}
          {asset.status === 'pending' && <>本条为{sm.label}产生的待确认资产，需管理层确认后方可入库生效、参与检索。</>}
          {asset.status === 'retired' && <>本条已停用，不再参与检索。溯源留痕完整保留，供审计追溯「当时为何这么判、后来为何停用」。</>}
        </DocBanner>

        <DocSec no="01" title="资产概要 · 类型与作用域" icon="file-badge">
          <DocMeta items={[
            { k: '资产编号', v: <span className="mono">{asset.id}</span> },
            { k: '类型', v: <span style={{ color: km.c, fontWeight: 600 }}>{km.label}</span> },
            { k: '作用域', v: <span>{asset.scope === 'program' ? <><Icon name="layout-grid" size={12} color="var(--text-400)" style={{ verticalAlign: '-2px', marginRight: 4 }} />{asset.scopeName}</> : <><Icon name="globe" size={12} color="var(--text-400)" style={{ verticalAlign: '-2px', marginRight: 4 }} />平台全局</>}</span> },
            { k: '来源', v: <><Icon name={sm.icon} size={12} color="var(--text-400)" style={{ verticalAlign: '-2px', marginRight: 4 }} />{sm.label}</> },
            /* 约束强度（评审合并）：仅参考 / AI 须遵照 / 不合规就拦 / 必须人来批 */
            { k: '约束强度', v: <span style={{ color: em.c, fontWeight: 600 }}><Icon name={em.icon} size={12} color={em.c} style={{ verticalAlign: '-2px', marginRight: 4 }} />{em.label}</span> },
            { k: '状态', v: <EAStatusBadge status={asset.status} /> },
            { k: '当前版本', v: <span className="mono">{asset.ver}</span> },
            { k: '沉淀时间', v: <span className="mono">{asset.date}</span> },
            { k: '确认人', v: asset.confirmedBy || <span style={{ color: 'var(--text-400)' }}>—（未确认）</span> },
          ]} />
        </DocSec>

        <DocSec no="02" title="正文" icon="file-text">
          {asset.body.map((p, i) => <DocPara key={i}>{p}</DocPara>)}
        </DocSec>

        <DocSec no="03" title={asset.kind === 'rule' ? '规则要点（情形 · 判断 · 理由）' : '关键经验条目'} icon="list-checks">
          <DocList items={asset.points} icon="check-circle-2" tone="success" />
        </DocSec>

        {/* 作用对象（评审合并：强制型资产绑定的闸门/技能，原规则治理抽屉职责） */}
        {hasTargets && (
          <DocSec no={noTargets} title="作用对象 · 绑定闸门与技能" icon="link">
            <div className="ea-targets">
              {asset.targets.map((t, i) => (
                <div className="ea-target" key={i}>
                  <Icon name={t.kind === 'gate' ? 'door-closed' : 'puzzle'} size={14} color={t.kind === 'gate' ? 'var(--warning)' : 'var(--ai)'} />
                  <span className="ea-target-label">{t.label}</span>
                  <span className="ea-target-tag">{t.kind === 'gate' ? '流程闸门' : `技能 · ${t.staff}`}</span>
                </div>
              ))}
              {asset.gate && (
                <div className="ea-target is-gate">
                  <Icon name="hand" size={14} color="var(--danger)" />
                  <span className="ea-target-label">触发条件：{asset.gate.when} → 人工处置于「{asset.gate.routeLabel}」</span>
                </div>
              )}
            </div>
          </DocSec>
        )}

        <DocSec no={noTrace} title="来源留痕 · 溯源" icon="git-commit-horizontal">
          <div className="ea-trace">
            {asset.trace.map((t, i) => (
              <div className="ea-trace-row" key={i}>
                <span className="ea-trace-dot" />
                <div className="ea-trace-main">
                  <div className="ea-trace-head"><span className="ea-trace-tail">{t.tail}</span><span className="ea-trace-when mono">{t.when}</span></div>
                  <div className="ea-trace-txt">{t.main}</div>
                </div>
              </div>
            ))}
          </div>
        </DocSec>

        <DocSec no={noUsage} title={isGov ? '生效方式' : '被检索赋能 · 三消费点'} icon="zap">
          {isGov ? (
            /* 强制型：不依赖检索命中，由规则中枢下发绑定生效（⚠后端契约：enforce ≠ advisory
               的资产变更需同步下发至闸门 / 提示词注入管道） */
            <p className="cd-para">本条为强制型资产（{em.label}）：不依赖检索命中，而是绑定在上述闸门 / 技能上强制生效——{em.desc}同时仍可被任意 AI 节点 RAG 检索到，作为判断依据引用。</p>
          ) : (
            <React.Fragment>
          <div className="ea-usage">
            {[['decompose', '拆解', 'git-fork', 'var(--closure)'], ['execute', '执行', 'network', 'var(--ai)'], ['stuck', '卡点', 'life-buoy', 'var(--blue-primary)']].map(cell => {
              const k = cell[0], label = cell[1], icon = cell[2], c = cell[3];
              return (
                <div className="ea-usage-cell" key={k}>
                  <span className="ea-usage-ico" style={{ background: 'var(--canvas)' }}><Icon name={icon} size={16} color={c} /></span>
                  <div className="ea-usage-num mono" style={{ color: c }}>{asset.usage[k]}</div>
                  <div className="ea-usage-lab">{label}注入 / 命中</div>
                </div>
              );
            })}
          </div>
          <p className="t-micro" style={{ color: 'var(--text-400)', marginTop: 10 }}>
            <Icon name="info" size={12} color="var(--text-400)" style={{ verticalAlign: '-2px', marginRight: 4 }} />
            近 30 日统计。升级自现状「RAG 赋能 N 个技能」，细分为拆解 / 执行 / 卡点三个接入点。
          </p>
            </React.Fragment>
          )}
        </DocSec>

        <DocSec no={noCited} title="被检索引用记录" icon="quote">
          {asset.cited.length > 0 ? (
            <DocLog rows={asset.cited.map(c => ({ when: c.when, main: c.main, tail: c.point }))} />
          ) : (
            <p className="cd-para" style={{ color: 'var(--text-400)' }}>尚未被检索引用（待确认 / 停用条目不参与检索）。</p>
          )}
        </DocSec>
      </DocDoc>
    </Drawer>
  );
}

/* ============================================================
   ③ 候选规则确认队列（大抽屉 · D4 核心新流程）
   ============================================================ */
function CandidateQueueDrawer({ open, onClose, onToast }) {
  const [states, setStates] = React.useState({});
  const [rejectId, setRejectId] = React.useState(null);
  const [reason, setReason] = React.useState('');
  React.useEffect(() => { if (open) { setStates({}); setRejectId(null); setReason(''); } }, [open]);
  React.useEffect(() => { refreshIcons(); });

  const stat = (id) => states[id] || 'pending';
  const pendingCount = EA_CANDIDATES.filter(c => stat(c.id) === 'pending').length;
  const confirmedCount = EA_CANDIDATES.filter(c => stat(c.id) === 'confirmed').length;
  const rejectedCount = EA_CANDIDATES.filter(c => stat(c.id) === 'rejected').length;

  const confirm = (c) => { setStates(s => ({ ...s, [c.id]: 'confirmed' })); onToast(`已确认「${c.id}」→ 入库生效为决策规则`); };
  const doReject = (c) => {
    setStates(s => ({ ...s, [c.id]: 'rejected' })); onToast(`已驳回「${c.id}」，不入库（留痕保留）`);
    setRejectId(null); setReason('');
  };

  return (
    <Drawer open={open} onClose={onClose} width={760}
      title="候选规则确认队列"
      sub="AI 从人工决策理由即时提炼 · 管理层逐条确认 / 驳回 · 确认后入库生效"
      icon={{ name: 'inbox', color: 'var(--blue-primary)' }}
      headRight={<span className="ea-q-counts">
        <span className="ea-q-count pend"><b>{pendingCount}</b> 待确认</span>
        <span className="ea-q-count ok"><b>{confirmedCount}</b> 已入库</span>
        <span className="ea-q-count no"><b>{rejectedCount}</b> 已驳回</span>
      </span>}
      footer={
        <div className="ea-foot-row">
          <span className="t-micro" style={{ color: 'var(--text-400)', flex: 1 }}>
            <Icon name="shield-check" size={12} color="var(--blue-primary)" style={{ verticalAlign: '-2px', marginRight: 4 }} />
            确认门：候选规则须逐条经管理层确认方入库；驳回须填理由。质量门靠人把关。
          </span>
          <Button variant="secondary" onClick={onClose}>关闭</Button>
        </div>
      }>
      <div className="ea-q-intro">
        <Icon name="sparkles" size={15} color="var(--ai)" />
        <div>
          <div className="ea-q-intro-t">每次人工决策后，AI 依据必填的「一句决策理由」即时提炼候选规则（情形 · 判断 · 理由）挂到此队列。</div>
          <div className="ea-q-intro-s">修复现状「采纳不要求理由」的洞：决策即沉淀，不依赖事后补录。低置信条目提示补充理由后再提炼。</div>
        </div>
      </div>

      {pendingCount === 0 && (
        <Card style={{ marginTop: 12, marginBottom: 12 }}>
          <EmptyState glyph="check-check" title="队列已清空" desc="当前无待确认候选规则。管理者在工作台产生新的人工决策后，AI 会自动提炼新条目挂到这里。" />
        </Card>
      )}

      <div className="ea-q-list">
        {EA_CANDIDATES.map(c => {
          const st = stat(c.id);
          const low = c.confidence === '低';
          return (
            <div className={`ea-cand${st !== 'pending' ? ' is-' + st : ''}`} key={c.id}>
              <div className="ea-cand-top">
                <span className="ea-cand-ico"><Icon name="scan-text" size={16} color="var(--blue-primary)" /></span>
                <div className="ea-cand-titles">
                  <div className="ea-cand-rule">{c.rule}</div>
                  <div className="ea-cand-meta"><span className="mono">{c.id}</span> · {c.scene} · {c.who}（{c.whoRole}）· <span className="mono">{c.when}</span></div>
                </div>
                <span className={`ea-conf ea-conf-${c.confidence === '高' ? 'hi' : c.confidence === '中' ? 'mid' : 'lo'}`}>置信 {c.confidence}</span>
                {st === 'confirmed' && <span className="ea-cand-flag ok"><Icon name="badge-check" size={13} color="#15803D" />已入库</span>}
                {st === 'rejected' && <span className="ea-cand-flag no"><Icon name="x-circle" size={13} color="var(--danger)" />已驳回</span>}
              </div>

              <div className="ea-cand-src">
                <div className="ea-cand-src-row"><span className="ea-cand-k">人工动作</span><span className="ea-cand-v">{c.action}</span></div>
                <div className="ea-cand-src-row reason"><span className="ea-cand-k"><Icon name="quote" size={11} color="#B45309" />决策理由</span><span className="ea-cand-v">{c.reason}</span></div>
              </div>

              <div className="ea-cand-derived">
                <div className="ea-cand-derived-head"><Icon name="sparkles" size={12} color="var(--ai)" />AI 提炼的候选规则</div>
                <div className="ea-cand-triple">
                  <div className="ea-cand-tri"><span className="ea-cand-tri-k">情形</span><span className="ea-cand-tri-v">{c.situation}</span></div>
                  <div className="ea-cand-tri"><span className="ea-cand-tri-k">判断</span><span className="ea-cand-tri-v">{c.judgement}</span></div>
                  <div className="ea-cand-tri"><span className="ea-cand-tri-k">理由</span><span className="ea-cand-tri-v">{c.rationale}</span></div>
                </div>
                <div className="ea-cand-suggest">
                  <span className="ea-cand-sugg-tag"><Icon name="scan-text" size={11} color="var(--blue-primary)" />建议类型 · 决策规则</span>
                  <span className="ea-cand-sugg-tag"><Icon name={c.suggestScope === 'program' ? 'layout-grid' : 'globe'} size={11} color="var(--text-400)" />建议作用域 · {c.suggestScope === 'program' ? c.suggestScopeName : '平台全局'}</span>
                </div>
              </div>

              {low && st === 'pending' && (
                <div className="ea-cand-warn"><Icon name="triangle-alert" size={13} color="#B45309" />决策理由过于简短，AI 置信低。建议退回补充更具体的理由后再提炼；确认前请审慎。</div>
              )}

              {st === 'pending' && rejectId !== c.id && (
                <div className="ea-cand-actions">
                  <Button variant="secondary" icon="x" onClick={() => { setRejectId(c.id); setReason(''); }}>驳回</Button>
                  <Button variant="primary" icon="badge-check" onClick={() => confirm(c)}>确认入库</Button>
                </div>
              )}
              {st === 'pending' && rejectId === c.id && (
                <div className="ea-reject-box in-cand">
                  <label className="ea-reject-label"><Icon name="message-square-warning" size={13} color="var(--danger)" />驳回理由（必填）</label>
                  <textarea className="ea-reject-input" value={reason} onChange={e => setReason(e.target.value)}
                    placeholder="说明为何不予入库，例如：理由过于笼统 / 与 EA-2026-0061 重复 / 情形边界不清…" rows={2} />
                  <div className="ea-reject-actions">
                    <Button variant="secondary" onClick={() => { setRejectId(null); setReason(''); }}>取消</Button>
                    <Button variant="danger" icon="x-circle" disabled={!reason.trim()} onClick={() => doReject(c)}>确认驳回</Button>
                  </div>
                </div>
              )}
              {st === 'confirmed' && <div className="ea-cand-done ok"><Icon name="check-circle-2" size={13} color="#15803D" />已作为决策规则入库生效，进入{c.suggestScope === 'program' ? `「${c.suggestScopeName}」` : '平台全局'}检索范围。</div>}
              {st === 'rejected' && <div className="ea-cand-done no"><Icon name="archive" size={13} color="var(--text-400)" />未入库；驳回动作与理由已留痕，供后续审计。</div>}
            </div>
          );
        })}
      </div>
    </Drawer>
  );
}

/* ============================================================
   ④ 专家知识录入抽屉（项目集维度录入入口）
   ============================================================ */
function ExpertEntryDrawer({ open, onClose, onToast }) {
  const [scope, setScope] = React.useState('运营增长项目集');
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');
  React.useEffect(() => { if (open) { setScope('运营增长项目集'); setTitle(''); setBody(''); } }, [open]);
  React.useEffect(() => { refreshIcons(); });
  const canSubmit = title.trim() && body.trim();
  return (
    <Drawer open={open} onClose={onClose} width={560}
      title="录入专家知识" sub="按项目集维度录入领域知识 · 提交后进入待确认区，管理层确认后生效"
      icon={{ name: 'graduation-cap', color: '#0F766E' }}
      footer={
        <div className="ea-foot-row">
          <span className="t-micro" style={{ color: 'var(--text-400)', flex: 1 }}>提交后状态为「待管理层确认」。</span>
          <Button variant="secondary" onClick={onClose}>取消</Button>
          <Button variant="primary" icon="send" disabled={!canSubmit}
            onClick={() => { onToast('已提交专家知识，进入待确认区（演示）'); onClose(); }}>提交待确认</Button>
        </div>
      }>
      <div className="ea-form">
        <div className="ea-field">
          <label className="ea-field-k">作用域项目集<span className="req">*</span></label>
          <select className="ea-field-select" value={scope} onChange={e => setScope(e.target.value)}>
            <option>运营增长项目集</option>
            <option>供应链数字化项目集</option>
            <option>客服智能化项目集</option>
          </select>
          <div className="ea-field-hint"><Icon name="info" size={11} color="var(--text-400)" />专家知识按项目集限定作用域，仅注入该项目集下项目的拆解。</div>
        </div>
        <div className="ea-field">
          <label className="ea-field-k">知识标题<span className="req">*</span></label>
          <input className="ea-field-input" value={title} onChange={e => setTitle(e.target.value)} placeholder="一句话概括这条领域经验，例如：运营方向须先定北极星再拆动作" />
        </div>
        <div className="ea-field">
          <label className="ea-field-k">正文<span className="req">*</span></label>
          <textarea className="ea-field-textarea" value={body} onChange={e => setBody(e.target.value)} rows={6} placeholder="展开描述这条领域知识：适用什么情形、AI 拆解时应如何据此调整…" />
        </div>
        <div className="ea-form-note"><Icon name="shield-check" size={13} color="var(--blue-primary)" />录入 → 待管理层确认 → 生效可检索。作用域内 AI 拆解时自动注入。</div>
      </div>
    </Drawer>
  );
}

/* ============================================================
   三消费点说明区（EAConsumePoints）已删除——评审：机制说明不放前端页面，以注释存留：
   经确认生效的资产，通过独立 scope 检索注入三个接入点（目标拆解 / 事务执行四级补齐 /
   卡点裁处辅助，明细见数据 EA_CONSUME_POINTS）；与在跑项目数据隔离，不开全项目 RAG。
   ============================================================ */

/* ============================================================
   ① 经验资产库主页内容体
   ============================================================ */
const EA_KIND_FILTERS = [
  { id: 'all', label: '全部类型' },
  { id: 'closure', label: '结项经验' },
  { id: 'expert', label: '专家知识' },
  { id: 'rule', label: '规则' },
];
const EA_SCOPE_FILTERS = [
  { id: 'all', label: '全部作用域' },
  { id: 'platform', label: '平台全局' },
  { id: 'program', label: '项目集' },
];
const EA_STATUS_FILTERS = [
  { id: 'all', label: '全部状态' },
  { id: 'active', label: '已生效' },
  { id: 'pending', label: '待确认' },
  { id: 'retired', label: '已停用' },
];
/* 约束强度筛选（评审合并）：一个筛选即可看到原「规则治理」全部强制型条目 */
const EA_ENFORCE_FILTERS = [
  { id: 'all', label: '全部强度' },
  { id: 'advisory', label: '仅参考' },
  { id: 'soft', label: 'AI 须遵照' },
  { id: 'block_auto', label: '不合规就拦' },
  { id: 'gate_human', label: '必须人来批' },
];

function ExperienceAssets({ onNavigate }) {
  // 合并后的完整资产集：EA 种子 + 规则中枢投影（eaGovAssets 惰性读 window.RULES，见适配层注释）
  const [assets, setAssets] = React.useState(() => EA_ASSETS.concat(eaGovAssets()));
  const [q, setQ] = React.useState('');
  const [kind, setKind] = React.useState('all');
  const [scope, setScope] = React.useState('all');
  const [status, setStatus] = React.useState('all');
  const [enforceF, setEnforceF] = React.useState('all');   // 约束强度筛选（评审合并）
  const [active, setActive] = React.useState(null);
  const [queueOpen, setQueueOpen] = React.useState(false);
  const [entryOpen, setEntryOpen] = React.useState(false);
  const [toast, setToast] = React.useState(null);
  React.useEffect(() => { refreshIcons(); });
  // 外部直达（一次性句柄，承接原规则治理入口）：介入工作台等处点「关联规则」时
  // 先把规则 id 放到 window.__openRuleId，这里挂载时消费一次并清空（去重条目自动映射到 EA 编号）
  React.useEffect(() => {
    const id = window.__openRuleId;
    if (id) {
      const mapped = EA_GOV_DEDUPE[id] || id;
      const a = (EA_ASSETS.concat(eaGovAssets())).find(x => x.id === mapped);
      if (a) setActive(a);
      window.__openRuleId = null;
    }
  }, []);
  const showToast = (msg) => setToast({ msg });

  // 状态变更后同步详情抽屉
  const syncActive = (id, patch) => {
    setAssets(list => list.map(a => a.id === id ? { ...a, ...patch } : a));
    setActive(a => a && a.id === id ? { ...a, ...patch } : a);
  };
  const confirmAsset = (id) => syncActive(id, { status: 'active', confirmedBy: '当前管理层（演示）', confirmedAt: '2026-07-03' });
  const rejectAsset = (id) => { syncActive(id, { status: 'retired' }); setActive(null); };

  const ql = q.trim().toLowerCase();
  const filtered = assets.filter(a => {
    if (kind !== 'all' && a.kind !== kind) return false;
    if (scope !== 'all' && a.scope !== scope) return false;
    if (status !== 'all' && a.status !== status) return false;
    if (enforceF !== 'all' && (a.enforce || 'advisory') !== enforceF) return false;   // 未标注即仅参考
    if (ql) { const s = (a.title + a.id + a.summary + a.scopeName + a.points.join('')).toLowerCase(); if (!s.includes(ql)) return false; }
    return true;
  });
  const pendingTotal = assets.filter(a => a.status === 'pending').length;
  const candPending = EA_CANDIDATES.length; // 队列内自管理，主页只提示原始数

  const clearAll = () => { setQ(''); setKind('all'); setScope('all'); setStatus('all'); setEnforceF('all'); };

  return (
    <div className="content-inner page-fade">
      {/* 方案稿横幅已删除（评审） */}

      <Breadcrumb items={[{ label: '管理工作台' }, { label: '治理' }, { label: '经验资产库' }]} />

      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico" style={{ background: 'var(--blue-tint)' }}><Icon name="library-big" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">经验资产库</h1>
            {/* 页头副标题口号已删除（评审：页头只用模块名） */}
          </div>
        </div>
        <div className="page-head-right">
          <Button variant="secondary" icon="graduation-cap" onClick={() => setEntryOpen(true)}>录入专家知识</Button>
          <Button variant="primary" icon="inbox" onClick={() => setQueueOpen(true)}>
            候选规则确认队列{candPending > 0 && <span className="ea-btn-badge">{candPending}</span>}
          </Button>
        </div>
      </div>

      {/* 顶部说明条（ea-intro）已删除——评审：功能页不放定位/分工说明。内容以注释存留：
          三类可复用资产统一沉淀（结项经验 · AI 提炼 / 专家知识 · 人工录入 / 决策规则 · 决策理由提炼），
          经管理层确认后在拆解/执行/卡点被检索赋能。待确认入口由页头「候选规则确认队列」与状态筛选承接。 */}

      <div className="kb-toolbar">
        <div className="kb-search">
          <Icon name="search" size={17} color="var(--text-400)" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="检索经验资产 / 编号 / 关键词…" />
          {q && <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => setQ('')}><Icon name="x" size={15} color="var(--text-400)" /></button>}
        </div>
      </div>
      <div className="ea-filters-row">
        <div className="ea-filter-group">
          <span className="ea-filter-label">类型</span>
          <div className="kb-filters">{EA_KIND_FILTERS.map(f => <button key={f.id} className="kb-filter-btn" data-on={kind === f.id} onClick={() => setKind(f.id)}>{f.label}</button>)}</div>
        </div>
        <div className="ea-filter-group">
          <span className="ea-filter-label">作用域</span>
          <div className="kb-filters">{EA_SCOPE_FILTERS.map(f => <button key={f.id} className="kb-filter-btn" data-on={scope === f.id} onClick={() => setScope(f.id)}>{f.label}</button>)}</div>
        </div>
        <div className="ea-filter-group">
          <span className="ea-filter-label">状态</span>
          <div className="kb-filters">{EA_STATUS_FILTERS.map(f => <button key={f.id} className="kb-filter-btn" data-on={status === f.id} onClick={() => setStatus(f.id)}>{f.label}</button>)}</div>
        </div>
        {/* 约束强度（评审合并）：仅参考 = 检索参考型；其余三档 = 原规则治理的强制型条目 */}
        <div className="ea-filter-group">
          <span className="ea-filter-label">约束强度</span>
          <div className="kb-filters">{EA_ENFORCE_FILTERS.map(f => <button key={f.id} className="kb-filter-btn" data-on={enforceF === f.id} onClick={() => setEnforceF(f.id)}>{f.label}</button>)}</div>
        </div>
      </div>

      <div className="kb-count">共 <span className="mono">{filtered.length}</span> 条经验资产
        {kind !== 'all' && <> · {EA_KIND_META[kind].label}</>}
        {scope !== 'all' && <> · {EA_SCOPE_META[scope].label}</>}
        {status !== 'all' && <> · {EA_STATUS_META[status].label}</>}
        {enforceF !== 'all' && <> · {EA_ENFORCE_META[enforceF].label}</>}
        {q && <> · 匹配「{q}」</>}
      </div>

      {filtered.length === 0 ? (
        <Card style={{ marginTop: 4 }}>
          <EmptyState glyph="library" title="暂无匹配的经验资产"
            desc="换个筛选或关键词试试。项目结项、项目集专家录入、人工决策提炼后，相关资产会经确认沉淀到这里。"
            action={<Button variant="secondary" icon="rotate-ccw" onClick={clearAll}>清除筛选</Button>} />
        </Card>
      ) : (
        <div className="kb-grid ea-grid">
          {filtered.map(a => {
            const km = EA_KIND_META[a.kind];
            return (
              <button className={`kb-item ea-item${a.status === 'retired' ? ' is-retired' : ''}`} key={a.id} onClick={() => setActive(a)}>
                <div className="kb-item-top">
                  <span className="kb-item-ico" style={{ background: km.bg }}><Icon name={km.icon} size={19} color={km.c} /></span>
                  <div className="kb-item-titles">
                    <div className="kb-item-name">{a.title}</div>
                    <div className="kb-item-id">{a.id} · {EA_SOURCE_META[a.source].label}</div>
                  </div>
                  <EAKindBadge kind={a.kind} />
                </div>
                <div className="kb-item-exp">{a.summary}</div>
                <div className="ea-item-badges">
                  <EAScopeBadge scope={a.scope} name={a.scopeName} />
                  {/* 强制型资产挂约束强度徽标（仅参考为默认态不挂，避免满屏徽标） */}
                  {a.enforce && a.enforce !== 'advisory' && <EAEnforceBadge enforce={a.enforce} />}
                  <EAStatusBadge status={a.status} />
                </div>
                <div className="kb-item-foot">
                  <span className="kb-item-date"><Icon name="calendar" size={12} color="var(--text-400)" />{a.date}</span>
                  {a.status === 'active' ? (
                    a.governance ? (
                      /* 强制型：不走检索注入，绑定在闸门/技能上生效 */
                      <span className="ea-usage-foot"><Icon name="shield-check" size={12} color="var(--blue-primary)" />绑定 {a.targets.length} 处闸门/技能强制生效</span>
                    ) : (
                      <span className="ea-usage-foot">
                        <Icon name="zap" size={12} color="var(--ai)" />
                        赋能 拆解{a.usage.decompose}·执行{a.usage.execute}·卡点{a.usage.stuck}
                      </span>
                    )
                  ) : a.status === 'pending' ? (
                    <span className="ea-foot-pending"><Icon name="hourglass" size={12} color="#B45309" />待确认后生效</span>
                  ) : (
                    <span className="ea-foot-retired"><Icon name="ban" size={12} color="var(--text-400)" />不参与检索</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 三消费点说明区已删除（评审，说明见 EAConsumePoints 处注释） */}

      <AssetDetailDrawer asset={active} onClose={() => setActive(null)} onConfirm={confirmAsset} onReject={rejectAsset} onToast={showToast} />
      <CandidateQueueDrawer open={queueOpen} onClose={() => setQueueOpen(false)} onToast={showToast} />
      <ExpertEntryDrawer open={entryOpen} onClose={() => setEntryOpen(false)} onToast={showToast} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

/* KnowledgeStandalone — 保留原入口名（app.jsx 路由 'knowledge' 引用），
   现渲染经验资产库（issue #419）。 */
function KnowledgeStandalone({ onNavigate }) {
  return <ExperienceAssets onNavigate={onNavigate} />;
}

Object.assign(window, {
  KnowledgeStandalone, ExperienceAssets,
  EA_ASSETS, EA_CANDIDATES, EA_CONSUME_POINTS,
  EA_KIND_META, EA_SCOPE_META, EA_STATUS_META, EA_SOURCE_META,
});
