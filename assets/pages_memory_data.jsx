/* ============================================================
   DS-02 · 项目记忆库 — 数据文件（只放数据与纯函数，不放 UI）
   ------------------------------------------------------------
   定位：p-memory（pages_memory.jsx）的唯一数据来源。
   数据流：UI 只消费本文件导出的模型 / 枚举 / 选择器，不在 UI 里写死业务数据。
   页面契约（上游·下游·后端契约点）：
     · 上游 = 项目内各运行环节（立项审批 / 目标拆解 / 验收 / 卡点 / 成本审批 / 复盘 / 结项）
       自动写入运行记录；人与 AI 节点写入笔记。
     · 下游 = 目标树节点（NODE_MAP 反查溯源）、平台知识库（结项 / 复盘经验沉淀的去处）。
     · 职责边界（本次重构的核心逻辑）：
         - 记忆库 = 项目专属、全生命周期：①运行记录（系统/AI 自动写入的运行动作流水，只读）
           ②笔记（进度记录 / 复盘 / 随手记，人与 AI 共写、可编辑）。
         - 「结项」不再是记忆库的笔记分类：结项纪要与可复用经验统一沉淀在平台知识库
           （管理工作台 · 知识库，KB_ENTRIES），记忆库只保留「结项动作发生过」的运行记录，
           二者各管各的、不重复存储。
   后端契约点（⚠ 真实开发替换 mock）：
     ⚠ GET  /api/projects/{pid}/runlog?stage=        拉取运行记录（append-only，只读）
     ⚠ GET  /api/projects/{pid}/memory?category=     拉取某分类笔记
     ⚠ PUT  /api/projects/{pid}/memory/{id}  body={body_markdown}   保存编辑
     ⚠ POST /api/projects/{pid}/memory       body={category,body_markdown}  新建（BE-20）
   ============================================================ */

/**
 * @typedef {Object} ProjectMemoryNote 项目记忆笔记（可编辑 markdown，第二大脑）
 * @property {string}  id            笔记唯一 id
 * @property {string}  project_pid   所属项目编号（⚠后端契约：按 pid 隔离）
 * @property {'progress_record'|'review'|'note'} category
 *           分类：进度记录 / 复盘 / 随手记（canon 固定枚举；「结项」已移除——结项经验归平台知识库）
 * @property {string}  body_markdown 笔记正文（markdown 源文；首行作标题）
 * @property {?Object} source_ref    可追溯来源：指向**既有目标树图节点**（复用 NODE_MAP 的真实节点 id，
 *           不另造平行节点）或运行实体；人工随手记可为 null。
 *           { node:string 复用 GOAL_TREE/NODE_MAP 的节点 id, label:string 兜底节点名,
 *             run?:string 运行实体 run_id, when:string }
 * @property {'human'|'ai-node'} author  作者：人工 / AI 节点（ai-node 必带 node 名）
 * @property {string}  author_node   author='ai-node' 时的节点中文名（人工为空串）
 * @property {string}  timestamp     ISO 时间戳
 */

/**
 * @typedef {Object} RunRecord 运行记录（全生命周期运行动作流水 · 系统/AI 自动写入 · 只读）
 * @property {string}  id          记录唯一 id（R-xxx）
 * @property {string}  project_pid 所属项目编号（⚠后端契约：按 pid 隔离，append-only 不可改写）
 * @property {'init'|'exec'|'accept'|'close'} stage
 *           生命周期阶段：立项与规划 / 执行推进 / 验收与复盘 / 收尾归档
 * @property {'system'|'ai-node'|'human'} actor  动作发起方：系统 / AI 节点 / 人工
 * @property {string}  actor_name  发起方名称（system 为空串，渲染为「系统」）
 * @property {string}  action      动作标题（业务语言一句话）
 * @property {string}  detail      动作说明（一两句，含结果与去向）
 * @property {?string} node        关联目标树节点 id（复用 NODE_MAP，可跳 p-tree）
 * @property {?string} note        本次运行写入的笔记 id（可跳记忆库笔记）
 * @property {boolean} [kb]        true = 本动作产生的经验已沉淀至平台知识库（可跳 knowledge）
 * @property {string}  ts          ISO 时间戳
 */

/**
 * @typedef {Object} DistilledMemory 项目记忆（AI 主动从运行记录 / 笔记中提炼的可加载上下文）
 * @property {string}  id            记忆唯一 id（D-xx）
 * @property {string}  project_pid   所属项目编号（⚠后端契约：按 pid 隔离）
 * @property {'fact'|'constraint'|'decision'|'lesson'} kind
 *           记忆类型：事实与口径 / 约束与依赖 / 决策与偏好 / 教训与方法
 * @property {string}  statement     记忆正文（一句可直接注入 AI 上下文的提炼）
 * @property {string}  detail        适用说明（什么环节、怎么用）
 * @property {Array<{type:'run'|'note', id:string}>} sources
 *           提炼来源：指向运行记录 / 笔记的真实 id（可跳转溯源，不另造平行数据）
 * @property {string}  distilled_by  沉淀方（AI 节点中文名；记忆由 AI 主动沉淀，人只做修正/停用）
 * @property {string}  distilled_at  沉淀时间 ISO
 * @property {'active'|'paused'|'revising'} status
 *           状态：生效中（会被加载进 AI 上下文）/ 已停用 / 修正后 AI 重沉淀中
 * @property {Object}  usage         反哺数据：{ total30 近 30 天被加载次数,
 *           byScene: [{scene:'规划'|'审核'|'验收'|'执行', hits}],
 *           last: {when, who AI 节点, what 用途一句话} }
 */

/* ---------- 枚举 · 笔记分类（canon 固定；「结项」已移除） ---------- */
const MEM_CATS = [
  { id: 'progress_record', label: '进度记录', icon: 'activity',   desc: 'AI 节点运行时自动写入的阶段进展' },
  { id: 'review',          label: '复盘',     icon: 'rotate-ccw', desc: '人工沉淀的经验与反思' },
  { id: 'note',            label: '随手记',   icon: 'pen-line',   desc: '人与 AI 都能写的零散记录' },
];
const MEM_CAT_MAP = MEM_CATS.reduce((m, c) => (m[c.id] = c, m), {});

/* ---------- 枚举 · 生命周期阶段（运行记录的过滤维度） ---------- */
const RUN_STAGES = [
  { id: 'init',   label: '立项与规划', icon: 'compass',       c: 'var(--blue-primary)' },
  { id: 'exec',   label: '执行推进',   icon: 'play',          c: 'var(--ai)' },
  { id: 'accept', label: '验收与复盘', icon: 'shield-check',  c: 'var(--success)' },
  { id: 'close',  label: '收尾归档',   icon: 'package-check', c: 'var(--text-500)' },
];
const RUN_STAGE_MAP = RUN_STAGES.reduce((m, s) => (m[s.id] = s, m), {});

/* ---------- 枚举 · 动作发起方视觉元数据 ---------- */
const RUN_ACTORS = {
  system:    { label: '系统', icon: 'cog',         cls: 'is-sys' },
  'ai-node': { label: 'AI',   icon: 'sparkles',    cls: 'is-ai' },
  human:     { label: '人工', icon: 'user-round',  cls: 'is-human' },
};

/* ---------- 枚举 · 项目记忆类型（AI 沉淀的四类可加载记忆） ---------- */
const MEM_KINDS = [
  { id: 'fact',       label: '事实与口径', icon: 'clipboard-check', c: 'var(--blue-primary)', bg: 'var(--blue-tint)' },
  { id: 'constraint', label: '约束与依赖', icon: 'shield-alert',    c: 'var(--warning)',      bg: 'var(--warning-bg)' },
  { id: 'decision',   label: '决策与偏好', icon: 'scale',           c: 'var(--ai)',           bg: 'var(--ai-soft)' },
  { id: 'lesson',     label: '教训与方法', icon: 'lightbulb',       c: 'var(--success)',      bg: 'var(--success-bg)' },
];
const MEM_KIND_MAP = MEM_KINDS.reduce((m, k) => (m[k.id] = k, m), {});

/* ============================================================
   mock · 项目记忆（AI 主动沉淀 · 记忆库的价值层）
   每条都从下方运行记录 / 笔记的真实条目提炼（sources 可溯源），
   usage 是它被加载进 AI 上下文的反哺证据（规划 / 审核 / 验收 / 执行）。
   ⚠后端契约：
     ⚠ GET  /api/projects/{pid}/memory/distilled          拉取生效记忆
     ⚠ POST /api/projects/{pid}/memory/distilled/{id}/correct  body={feedback}  人工修正 → AI 重沉淀
     ⚠ PUT  /api/projects/{pid}/memory/distilled/{id}/status   body={status}    停用/恢复
     ⚠ RAG 加载契约：AI 执行项目内任意事务时，检索 status='active' 的记忆按相关性注入上下文，
       每次加载回写 usage 计数与 last 用途。
   ============================================================ */
const PROJECT_DISTILLED = [
  { id: 'D-01', project_pid: 'PRJ-2026-0137', kind: 'fact', status: 'active',
    statement: '履约时效验收口径：P90 ≤ 4h（连续 7 日），与运力团队已对齐，月底评估是否收紧至 P95。',
    detail: '验收节点核对周 / 阶段目标达成、规划节点设定下游目标阈值时，一律以此口径为准。',
    sources: [{ type: 'note', id: 'M-0002' }, { type: 'run', id: 'R-015' }],
    distilled_by: '项目负责人', distilled_at: '2026-06-06T12:02',
    usage: { total30: 11, byScene: [{ scene: '验收', hits: 6 }, { scene: '规划', hits: 3 }, { scene: '审核', hits: 2 }],
      last: { when: '2026-06-07 18:40', who: '阶段验收节点', what: '核对时效达成是否满足验收口径' } } },
  { id: 'D-02', project_pid: 'PRJ-2026-0137', kind: 'constraint', status: 'active',
    statement: '关键外部数据依赖必须双源冗余：路况 / 运力单点已两次故障（5/14 限流、5/27 证书过期）。',
    detail: '规划涉及外部数据源的事务时默认要求第二源与 SLA；审核时对单源方案一律打回。',
    sources: [{ type: 'run', id: 'R-004' }, { type: 'run', id: 'R-007' }, { type: 'note', id: 'M-0005' }],
    distilled_by: '项目负责人', distilled_at: '2026-05-31T08:10',
    usage: { total30: 7, byScene: [{ scene: '规划', hits: 4 }, { scene: '审核', hits: 3 }],
      last: { when: '2026-06-06 16:45', who: '数据接入节点', what: '双源切流验证方案设计时加载本约束' } } },
  { id: 'D-03', project_pid: 'PRJ-2026-0137', kind: 'decision', status: 'active',
    statement: '高风险上线节奏：20% → 50% → 80% 三档灰度、每档观察满 48 小时、秒级回滚开关先行。',
    detail: '后续算法 / 策略类上线的排期规划直接复用此节奏，不再逐次重新论证。',
    sources: [{ type: 'note', id: 'M-0004' }, { type: 'run', id: 'R-008' }],
    distilled_by: '项目负责人', distilled_at: '2026-05-29T10:40',
    usage: { total30: 8, byScene: [{ scene: '规划', hits: 5 }, { scene: '执行', hits: 3 }],
      last: { when: '2026-06-05 09:30', who: '调度算法节点', what: '拟定灰度放量至 80% 的执行方案' } } },
  { id: 'D-04', project_pid: 'PRJ-2026-0137', kind: 'fact', status: 'active',
    statement: '三条阶段目标验收口径：时效 P90 ≤ 4h / 单均成本降 12% / 异常自愈率 ≥ 90%。',
    detail: '验收与审核环节对阶段产出结论时，逐条对照本口径；口径变更须经逾环审核。',
    sources: [{ type: 'note', id: 'M-0006' }, { type: 'run', id: 'R-012' }],
    distilled_by: '目标拆解节点', distilled_at: '2026-06-03T09:15',
    usage: { total30: 10, byScene: [{ scene: '验收', hits: 8 }, { scene: '审核', hits: 2 }],
      last: { when: '2026-06-07 18:38', who: '阶段验收节点', what: '逐条核对阶段目标达成进度' } } },
  { id: 'D-05', project_pid: 'PRJ-2026-0137', kind: 'lesson', status: 'active',
    statement: '西南大区第三方运力 API 偶发超时与数据新鲜度下滑疑似同源，涉及该区的结论输出须附复核。',
    detail: '审核 / 验收环节遇到西南大区相关指标，默认降低置信并提示人工复核。',
    sources: [{ type: 'note', id: 'M-0003' }, { type: 'note', id: 'M-0007' }, { type: 'run', id: 'R-013' }],
    distilled_by: '风险扫描节点', distilled_at: '2026-06-05T04:00',
    usage: { total30: 3, byScene: [{ scene: '审核', hits: 2 }, { scene: '验收', hits: 1 }],
      last: { when: '2026-06-07 18:39', who: '阶段验收节点', what: '西南大区时效数据标注待复核' } } },
  { id: 'D-06', project_pid: 'PRJ-2026-0137', kind: 'constraint', status: 'active',
    statement: '路况源采购（¥1,820,000）尚在大额成本审批中，相关排期不得按「已到位」假设规划。',
    detail: '规划与执行环节涉及路况源的事务，须按审批未决状态准备降级方案；审批落地后本记忆由 AI 自动更新。',
    sources: [{ type: 'run', id: 'R-009' }],
    distilled_by: '项目负责人', distilled_at: '2026-05-30T18:00',
    usage: { total30: 3, byScene: [{ scene: '规划', hits: 2 }, { scene: '执行', hits: 1 }],
      last: { when: '2026-06-04 14:20', who: '数据接入节点', what: '本期排期草案中标注路况源为待决依赖' } } },
  /* AI 员工执行表现（原「AI 员工执行」页的改进建议，按产品口径沉淀为项目记忆，供派单时加载） */
  { id: 'D-07', project_pid: 'PRJ-2026-0137', kind: 'lesson', status: 'active',
    statement: 'AI 员工承接边界：模板 / 标注类事务抽检准确率 98%+，可放量直派；涉对外承诺与赔付口径的文案，一律转人工复核。',
    detail: '执行事务池派单时加载本记忆：类型匹配的模板类事务自动派给 AI 员工；命中「对外承诺 / 赔付」关键词的事务默认人工接单。',
    sources: [{ type: 'run', id: 'R-017' }],
    distilled_by: '验收 AI', distilled_at: '2026-06-08T09:10',
    usage: { total30: 5, byScene: [{ scene: '执行', hits: 4 }, { scene: '规划', hits: 1 }],
      last: { when: '2026-06-08 10:02', who: '项目负责人', what: '事务自动分配时按本边界路由 AI / 人工' } } },
];

/* ============================================================
   mock · 运行记录（按时间正序存放；UI 用选择器倒序取）
   覆盖立项→执行→验收的真实故事线（与笔记 / 目标树 / 知识库同一套事实）；
   收尾阶段刻意为空 = 项目尚未结项，结项动作发生后才会写入。
   ⚠后端契约：GET /api/projects/{pid}/runlog 返回，append-only。
   ============================================================ */
const PROJECT_RUNLOG = [
  { id: 'R-001', project_pid: 'PRJ-2026-0137', stage: 'init', actor: 'system', actor_name: '',
    action: '立项审批通过', ts: '2026-03-23T10:20', node: null, note: null,
    detail: '以「履约调度全面智能化、时效与成本双优」为理想化状态立项，项目编号 PRJ-2026-0137。' },
  { id: 'R-002', project_pid: 'PRJ-2026-0137', stage: 'init', actor: 'ai-node', actor_name: '项目负责人',
    action: '目标书初版生成并展示', ts: '2026-03-24T09:00', node: 'ideal', note: null,
    detail: '三根基（理想化状态 / 核心价值 / 目标用户）并行成稿，经管理者确认展示。' },
  { id: 'R-003', project_pid: 'PRJ-2026-0137', stage: 'init', actor: 'system', actor_name: '',
    action: 'AI 员工调度就位', ts: '2026-03-26T15:40', node: null, note: null,
    detail: '按目标拆解需求调度 5 名 AI 员工进入项目，角色与职责入册。' },
  { id: 'R-004', project_pid: 'PRJ-2026-0137', stage: 'exec', actor: 'system', actor_name: '',
    action: '主路况数据源限流 · 调度暂停 2.5 小时', ts: '2026-05-14T08:05', node: 'phase-a1', note: null,
    detail: '风险自动登记，临时重试策略生效后恢复；单点依赖隐患首次暴露。' },
  { id: 'R-005', project_pid: 'PRJ-2026-0137', stage: 'accept', actor: 'ai-node', actor_name: '验收节点',
    action: '「特征工程优化」验收通过', ts: '2026-05-22T16:00', node: 'task-5', note: null,
    detail: '异常检测模型召回与时效指标达标，事务关闭。' },
  { id: 'R-006', project_pid: 'PRJ-2026-0137', stage: 'accept', actor: 'ai-node', actor_name: '验收节点',
    action: '「灰度策略配置」验收通过', ts: '2026-05-26T14:20', node: 'task-3', note: null,
    detail: '灰度放量策略与回滚阈值配置完成，支持按区域 / 时段灰度。' },
  { id: 'R-007', project_pid: 'PRJ-2026-0137', stage: 'exec', actor: 'system', actor_name: '',
    action: '路况数据源证书过期 · 再次中断', ts: '2026-05-27T07:50', node: 'phase-a1', note: null,
    detail: '同一单点二次故障，自动标记卡点并上抛介入工作台。' },
  { id: 'R-008', project_pid: 'PRJ-2026-0137', stage: 'exec', actor: 'human', actor_name: '管理者',
    action: '「调度算法灰度上线」展示通过', ts: '2026-05-28T10:10', node: 'task-3', note: null,
    detail: '20% → 50% 放量节奏与秒级回滚开关经管理者确认。' },
  { id: 'R-009', project_pid: 'PRJ-2026-0137', stage: 'exec', actor: 'system', actor_name: '',
    action: '路况源采购触发大额成本审批', ts: '2026-05-30T17:30', node: 'task-1', note: null,
    detail: '采购金额 ¥1,820,000 超过阈值，进入管理者审批队列。' },
  { id: 'R-010', project_pid: 'PRJ-2026-0137', stage: 'accept', actor: 'human', actor_name: '管理者',
    action: '双源冗余复盘完成', ts: '2026-05-30T21:05', node: 'phase-a1', note: 'M-0005', kb: true,
    detail: '两次单点故障复盘成文，「双源冗余」方法论已沉淀至平台知识库。' },
  { id: 'R-011', project_pid: 'PRJ-2026-0137', stage: 'accept', actor: 'ai-node', actor_name: '验收节点',
    action: '「履约时效 < 4h」第 2 次验收未通过', ts: '2026-06-01T09:40', node: 'phase-a1', note: null,
    detail: '实时数据管道时延超标，标记卡点并上抛介入工作台。' },
  { id: 'R-012', project_pid: 'PRJ-2026-0137', stage: 'init', actor: 'ai-node', actor_name: '目标拆解节点',
    action: '阶段目标拆解落库', ts: '2026-06-03T09:12', node: 'ideal', note: 'M-0006',
    detail: '中短期目标拆解为三条阶段结项目标，每条均带可量化验收口径。' },
  { id: 'R-013', project_pid: 'PRJ-2026-0137', stage: 'exec', actor: 'ai-node', actor_name: '风险扫描节点',
    action: '夜间风险扫描发现待确认信号', ts: '2026-06-05T03:20', node: 'task-2', note: 'M-0003',
    detail: '西南大区运力数据新鲜度连续 3 个采样点下滑，留记待人工复核。' },
  { id: 'R-014', project_pid: 'PRJ-2026-0137', stage: 'exec', actor: 'system', actor_name: '',
    action: '区域运力实时数据双源接入完成', ts: '2026-06-06T16:45', node: 'task-2', note: null,
    detail: '第二数据源切流验证通过，单源故障不再阻断调度。' },
  { id: 'R-015', project_pid: 'PRJ-2026-0137', stage: 'accept', actor: 'ai-node', actor_name: '阶段验收节点',
    action: '阶段进度评估完成 · 推进度 78% → 86%', ts: '2026-06-07T18:40', node: 'phase-a1', note: 'M-0007',
    detail: '灰度放量推进至 50%，时效 P90 稳定 3.4h；阶段进展已写入进度记录。' },
  { id: 'R-016', project_pid: 'PRJ-2026-0137', stage: 'exec', actor: 'ai-node', actor_name: '项目负责人',
    action: '项目记忆沉淀更新 · 新增 1 条、复核 2 条', ts: '2026-06-07T18:52', node: null, note: null,
    detail: '从阶段进度评估与双源接入记录中提炼时效口径与依赖约束，已对后续任务生效。' },
  { id: 'R-017', project_pid: 'PRJ-2026-0137', stage: 'exec', actor: 'ai-node', actor_name: '验收 AI',
    action: 'AI 员工执行表现沉淀至项目记忆', ts: '2026-06-08T09:10', node: null, note: null,
    detail: '汇总执行事务池近 30 日 AI 员工承接记录：模板类事务抽检准确率 98%+，涉对外承诺文案 2 次转人工；已提炼为项目记忆供后续派单加载。' },
];

/* ============================================================
   mock · 记忆笔记（三分类；原「结项纪要」笔记已删——结项经验归平台知识库）
   ⚠后端契约：GET /api/projects/{pid}/memory?category= 返回。
   ============================================================ */
const PROJECT_MEMORY = [
  {
    id: 'M-0007', project_pid: 'PRJ-2026-0137', category: 'progress_record', author: 'ai-node', author_node: '阶段验收节点',
    source_ref: { node: 'phase-a1', label: '履约时效 < 4h', run: 'run-2f9c1', when: '2026-06-07' }, timestamp: '2026-06-07T18:40',
    body_markdown:
`# 履约时效推进记录

「履约时效 < 4h」阶段目标推进度由 **78% → 86%**，由阶段验收节点自动写入。

## 关键进展
- 区域运力实时数据源完成 **双源接入**，单源故障不再阻断调度。
- 灰度放量比例从 20% 提升至 50%，时效 P90 稳定在 3.4h。
- 异常自愈策略包覆盖 6 类新增异常，自愈率 **91.4%**。

## 仍存在的卡点
> 西南大区第三方运力 API 偶发超时，已触发降权处理，待下周复核是否升级。

下一步计划把灰度放量推到 80%，并补齐时效回滚开关的演练。`,
  },
  {
    id: 'M-0006', project_pid: 'PRJ-2026-0137', category: 'progress_record', author: 'ai-node', author_node: '目标拆解节点',
    source_ref: { node: 'ideal', label: '履约调度全面智能化', run: 'run-2c01a', when: '2026-06-03' }, timestamp: '2026-06-03T09:12',
    body_markdown:
`# 阶段目标拆解落库

「成本与时效双优」中短期目标已拆解为三条阶段结项目标，由目标拆解节点写入记忆库备查。

1. 履约时效 < 4h（验收口径：连续 7 日 P90 ≤ 4h）
2. 单均调度成本下降 12%（验收口径：环比月度均值）
3. 异常自愈率 ≥ 90%（验收口径：自愈成功 / 触发总数）

每条叶子目标均**已带可量化验收口径**——遵循知识库规则「进入执行的目标必须附验收口径」。`,
  },
  {
    id: 'M-0005', project_pid: 'PRJ-2026-0137', category: 'review', author: 'human', author_node: '',
    source_ref: { node: 'phase-a1', label: '履约时效 < 4h', run: 'run-19ad7', when: '2026-05-29' }, timestamp: '2026-05-30T21:05',
    body_markdown:
`# 双源冗余复盘 · 为什么我们栽了两次

连续两次因第三方运力 API 单点联通失败而卡点，这条教训值得写下来。

## 当时发生了什么
- 5/14：主数据源限流，调度暂停 2.5 小时。
- 5/27：同一数据源证书过期，再次中断。

两次都是**同一个单点**，第一次没有彻底解决，只是临时重试绕过。

## 我的判断
> 关键外部依赖必须在立项阶段就要求双源冗余，不能等出事了才补。临时重试是止痛药，不是解药。

已把这条沉淀进知识库的「双源冗余」方法论，后续中台类项目立项默认带上。`,
  },
  {
    id: 'M-0004', project_pid: 'PRJ-2026-0137', category: 'review', author: 'human', author_node: '',
    source_ref: null, timestamp: '2026-05-22T16:30',
    body_markdown:
`# 灰度放量节奏 · 一点心得

这次算法上线没有翻车，关键在于**没有贪快**。

- 20% → 50% → 80% 三档放量，每档观察满 48 小时再推进。
- 秒级回滚开关从第一天就接好，演练过两次。

下次再有高风险上线，直接照这个节奏走就行，不用每次重新讨论。`,
  },
  {
    id: 'M-0003', project_pid: 'PRJ-2026-0137', category: 'note', author: 'ai-node', author_node: '风险扫描节点',
    source_ref: { node: 'task-2', label: '实时数据管道搭建', run: 'run-0b3e8', when: '2026-06-05' }, timestamp: '2026-06-05T03:20',
    body_markdown:
`# 夜间风险扫描 · 一条待确认信号

凌晨例行扫描发现：西南大区运力数据**新鲜度**指标连续 3 个采样点下滑。

- 尚未达到关注级阈值，暂不升级。
- 趋势疑似与该区 API 偶发超时相关。

留记一笔，建议白班人工复核是否与履约时效卡点同源。`,
  },
  {
    id: 'M-0002', project_pid: 'PRJ-2026-0137', category: 'note', author: 'human', author_node: '',
    source_ref: null, timestamp: '2026-06-06T11:48',
    body_markdown:
`# 随手记 · 和运力团队对齐的几件事

今天碰了下运力团队，记几个待办，免得忘：

- 证书到期监控要加到他们的值班看板，别再靠我们这边报警。
- 下周三之前给到第二数据源的正式 SLA。
- 时效口径双方先用 \`P90 ≤ 4h\`，月底再评估要不要收紧到 P95。`,
  },
];

/* ============================================================
   纯函数选择器（从数据派生，不持有平行状态）
   ============================================================ */
/* 笔记 · category 过滤：返回某分类下笔记，按时间倒序。cat='all' 返回全部。 */
function memFilterByCat(notes, cat) {
  const list = cat === 'all' ? notes.slice() : notes.filter(n => n.category === cat);
  return list.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
}
/* 笔记 · 每分类条目数（左栏徽章）。 */
function memCountByCat(notes) {
  return MEM_CATS.reduce((m, c) => (m[c.id] = notes.filter(n => n.category === c.id).length, m), {});
}
/* 笔记 · dirty 判定：编辑态草稿与原文不一致即为「有未保存改动」。 */
function memIsDirty(draft, note) { return !!note && draft !== note.body_markdown; }
/* 笔记 · 视图两态机 read ↔ edit（segmented control 驱动）。 */
function memViewReduce(state, action) {
  if (action === 'toEdit') return 'edit';
  if (action === 'toRead') return 'read';
  return state;
}
/* 运行记录 · stage 过滤：按生命周期阶段筛选，时间倒序（最新在前）。stage='all' 返回全部。 */
function runFilterByStage(records, stage) {
  const list = stage === 'all' ? records.slice() : records.filter(r => r.stage === stage);
  return list.sort((a, b) => (a.ts < b.ts ? 1 : -1));
}
/* 运行记录 · 每阶段条目数（过滤 chips 徽章）。 */
function runCountByStage(records) {
  return RUN_STAGES.reduce((m, s) => (m[s.id] = records.filter(r => r.stage === s.id).length, m), {});
}
/* 项目记忆 · kind 过滤：按类型筛选，生效中在前、同状态按沉淀时间倒序。kind='all' 返回全部。 */
function distFilterByKind(items, kind) {
  const list = kind === 'all' ? items.slice() : items.filter(d => d.kind === kind);
  const rank = { active: 0, revising: 1, paused: 2 };
  return list.sort((a, b) => (rank[a.status] - rank[b.status]) || (a.distilled_at < b.distilled_at ? 1 : -1));
}
/* 项目记忆 · 每类型条目数（过滤 chips 徽章）。 */
function distCountByKind(items) {
  return MEM_KINDS.reduce((m, k) => (m[k.id] = items.filter(d => d.kind === k.id).length, m), {});
}

/* window 导出（本项目靠 window 跨 babel 文件共享，见 ARCHITECTURE.md） */
Object.assign(window, {
  MEM_CATS, MEM_CAT_MAP, RUN_STAGES, RUN_STAGE_MAP, RUN_ACTORS,
  MEM_KINDS, MEM_KIND_MAP, PROJECT_DISTILLED,
  PROJECT_MEMORY, PROJECT_RUNLOG,
  memFilterByCat, memCountByCat, memIsDirty, memViewReduce,
  runFilterByStage, runCountByStage, distFilterByKind, distCountByKind,
});
