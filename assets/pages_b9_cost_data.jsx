/* ============================================================
   批 9 · 算力总看板 — 数据层（pages_b9_cost_data.jsx）
   ------------------------------------------------------------
   定位：算力总看板（route='cost-board'）三个 Tab 共享的「唯一数据源 + 纯函数选择器」。
         本文件只放数据与派生逻辑，不含任何 UI；UI 在 pages_b9_observ.jsx /
         pages_b9_costboard.jsx 中消费这里导出的模型与选择器。

   页面契约
   ------------------------------------------------------------
   ① 上游数据来源：
        · window.PROJECTS / window.PORTFOLIOS / window.PF_NAME  —— 项目与项目集主数据（pages_projects.jsx）
        · window.STAFF / window.FLOW_STAGES                     —— AI 员工花名册与五环节（pages_b8_staff_data.jsx）
      （故本文件必须在以上两者之后、observ/costboard 之前加载。）
   ② 下游消费：
        · cbDimRows()      → 成本概览「多维拆解」（按项目 / 按环节节点 / 按 AI 员工 / 按技能调用）
        · cbTracesForPf()  → 全链路追踪（立项链路，按项目集过滤）
        · cbCallsForPf()   → 调用明细（按项目集过滤）
   ③ 全局控制流：算力总看板顶部「项目集 pf + 时间范围 days」是【常显】控件，
        三个 Tab 都消费同一组 (pf, days)；本层所有选择器都接受 (pf, days) 派生。
   ④ 后端契约点（mock 待替换，逐项见 ⚠后端契约 标注）：
        ⚠ GET /api/cost/summary?pf=&from=&to=                 概览核心数 + 趋势
        ⚠ GET /api/cost/breakdown?dim=&pf=&from=&to=          多维拆解（proj/node/staff/skill）
        ⚠ GET /api/cost/init-traces?pf=                       立项链路（站内图识别→立项）
        ⚠ GET /api/cost/calls?pf=&from=&to=                   调用流水
   ============================================================ */

/* ============================================================
   一、数据模型（@typedef）
   ------------------------------------------------------------
   @typedef {'service'|'fulfill'|'growth'|'data'|'__new__'} PfId
       项目集 id。'__new__' = 本周期内被 AI 判定为「全新战略方向」、尚未归入既有项目集的新建链路。

   @typedef {'mgr'|'strategy'|'auto'|'intervene'} TriggerSrc
       触发源：管理者意图 / 战略意图 / 自动任务 / 介入处置。

   @typedef {'proj'|'node'|'staff'|'skill'} CostDim
       成本概览的拆解维度：按项目 / 按环节节点 / 按 AI 员工 / 按技能调用。

   @typedef {Object} TraceCall            单次模型调用（经公司网关逐次采集）
   @property {string} name                调用名称（业务语言）
   @property {string} model               模型档位
   @property {number} ms                  耗时（毫秒）
   @property {number} tin                 输入 Token
   @property {number} tout                输出 Token
   @property {number} cin                 输入费用（元）
   @property {number} cout                输出费用（元）

   @typedef {Object} TraceStage           立项链路中的一个阶段（串行）
   @property {string} name                阶段名（业务语言）
   @property {string} agent               承接该阶段的 AI 员工
   @property {TraceCall[]} calls          该阶段的单次调用集合

   @typedef {Object} InitTrace            一条「立项链路」= 一个项目从站内图识别到完成基本信息的全过程
   @property {string} id                  链路号
   @property {PfId}   pf                  归属项目集（用于按项目集过滤）
   @property {TriggerSrc} src             触发源
   @property {'done'|'run'} status        状态：已完成 / 进行中
   @property {string} title / sub         标题 / 阶段串说明
   @property {string} project / when / span
   @property {TraceStage[]} stages        阶段（固定为立项五阶段：站内图识别→归属判定→备选池打分→自动立项→完成项目基本信息）
   @property {{project:string,pid:string,note:string}} handoff
       ⚠关键语义：立项完成后链路即【终止】。项目进入执行，后续算力成本不再计入本链路，
       而是计入该项目自身的「项目使用费用」（route='p-cost'）。handoff 即这条边界的交接说明。

   @typedef {Object} CallRecord           调用明细扁平流水行
   @property {string} id / time
   @property {PfId} pf                    归属项目集
   @property {TriggerSrc} src
   @property {string} task / agent / model
   @property {number} ms/tin/tout/cin/cout
   @property {'done'|'run'} status

   @typedef {Object} DimRow               多维拆解的一行（统一结构，便于 UI 复用同一套条形）
   @property {string} key                 唯一键（项目 pid / 节点 id / 员工 id / 技能 id）
   @property {string} name                主名称
   @property {string} sub                 副信息（id · 负责人 / 环节 · 定位 …）
   @property {number} cost                所选周期 × 项目集下的算力成本（元）
   @property {number} runs                运行次数
   @property {('blue'|'warning'|'danger')} tone  条形色调
   @property {Object} [drill]             下钻目标（项目维度→进项目工作区；其余维度→AI 员工页）
   ============================================================ */

/* ============================================================
   二、固定枚举 / 元数据
   ============================================================ */

/* 触发源元数据：图标 / 语义色 / 底色。UI 从此渲染，不散落硬编码。 */
const OB_SRC = {
  mgr:      { label: '管理者意图', icon: 'pen-line',    c: 'var(--blue-primary)', bg: 'var(--blue-tint)' },
  strategy: { label: '战略意图',   icon: 'compass',     c: 'var(--info)',         bg: 'var(--info-bg)' },
  auto:     { label: '自动任务',   icon: 'bot',         c: 'var(--ai)',           bg: 'var(--ai-soft)' },
  intervene:{ label: '介入处置',   icon: 'list-checks', c: 'var(--warning)',      bg: 'var(--warning-bg)' },
};

/* 成本概览「多维拆解」维度元数据。label/icon 决定切换器外观；hint 在表头副标题展示。 */
const CB_DIMS = [
  { id: 'proj',  label: '按项目',     icon: 'box',          hint: '各项目消耗的算力成本（点击下钻进项目费用）' },
  { id: 'node',  label: '按环节节点', icon: 'workflow',     hint: '战略→规划→执行→验收→治理 五环节的算力分布' },
  { id: 'staff', label: '按 AI 员工', icon: 'bot',          hint: '每位 AI 员工经网关产生的算力成本（点击看员工）' },
  { id: 'skill', label: '按技能调用', icon: 'sparkles',     hint: 'AI 员工调用的各项 Skill 的算力消耗排行' },
];

/* 五环节的算力权重（之和=1）。执行环节最重，战略最轻——符合「立项一次、执行长跑」的成本结构。
   ⚠后端契约: 真实由 GET /api/cost/breakdown?dim=node 聚合，此处为示意权重。 */
const CB_NODE_WEIGHT = { 战略: 0.07, 规划: 0.17, 执行: 0.47, 验收: 0.17, 治理: 0.12 };

/* 系统级单日实际算力（约数，全平台）。周期成本 = 单日 × 天数 × 项目集占比。
   ⚠后端契约: GET /api/cost/summary 返回真实区间聚合。 */
const CB_PER = { cost: 48210, runs: 19384 };

/* ============================================================
   三、立项链路数据（OB_TRACES）
   ------------------------------------------------------------
   每条 = 一个项目「出生」的全过程：站内图识别 → 归属判定 → 备选池六维打分 → 自动立项 → 完成项目基本信息。
   立项费用是【一次性、低额】的（每条仅数元）；与之对照，项目执行期的算力是持续大额的，
   计入各项目的「项目使用费用」（见每条 handoff）。⚠ 全部为 mock，接口已预留。
   ============================================================ */
const OB_TRACES = [
  {
    id: 'TRC-2026-0602-11', pf: 'service', src: 'strategy', status: 'done',
    title: '智能客服自助引擎 · 立项链路',
    sub: '站内图识别 →  归属「客户服务自助化」 →  备选池六维打分 88 →  自动立项 →  完成项目基本信息',
    project: '智能客服自助引擎', when: '2026-06-02 06:30', span: '06:30 → 06:33',
    stages: [
      { name: '站内图识别', agent: 'AI 战略分析师', calls: [
        { name: '站内战略图意图抽取', model: '推理-Pro 256k', ms: 2200, tin: 3400, tout: 880, cin: 0.20, cout: 0.41 },
        { name: '命中「自助化优先」主轴 · 路由', model: '推理-Flash', ms: 760, tin: 2600, tout: 360, cin: 0.06, cout: 0.07 },
      ] },
      { name: '归属判定 · 比对项目集', agent: 'AI 战略分析师', calls: [
        { name: '与 4 个项目集北极星比对', model: '推理-Pro 256k', ms: 1800, tin: 5200, tout: 760, cin: 0.31, cout: 0.36 },
        { name: '判定归属「客户服务自助化」', model: '推理-Flash', ms: 540, tin: 2400, tout: 300, cin: 0.05, cout: 0.06 },
      ] },
      { name: '备选池六维打分', agent: 'AI 机会评估官', calls: [
        { name: '外部市场调研（联网）', model: '推理-Pro 256k', ms: 5200, tin: 9400, tout: 1800, cin: 0.56, cout: 0.85 },
        { name: '六维加权打分 → 88', model: '推理-Flash', ms: 1400, tin: 4800, tout: 900, cin: 0.12, cout: 0.18 },
      ] },
      { name: '自动立项', agent: 'AI 项目负责人', calls: [
        { name: '立项章程与目标书生成', model: '推理-Pro 256k', ms: 3400, tin: 6200, tout: 3100, cin: 0.37, cout: 1.46 },
      ] },
      { name: '完成项目基本信息', agent: 'AI 项目负责人', calls: [
        { name: '北极星 / 边界 / 负责人确认', model: '推理-Flash', ms: 900, tin: 3200, tout: 700, cin: 0.08, cout: 0.13 },
        { name: '首版目标树拆解', model: '推理-Pro 256k', ms: 2900, tin: 5400, tout: 2600, cin: 0.32, cout: 1.22 },
      ] },
    ],
    handoff: { project: '智能客服自助引擎', pid: 'PRJ-2026-0042', note: '立项完成，项目进入执行。后续算力成本不再计入本链路，按事务计入该项目的「项目使用费用」。' },
  },
  {
    id: 'TRC-2026-0602-12', pf: 'growth', src: 'mgr', status: 'done',
    title: '智能定价试验台 · 立项链路',
    sub: '站内图识别 →  归属「增长与营销」 →  备选池六维打分 83 →  自动立项 →  完成项目基本信息',
    project: '智能定价试验台', when: '2026-06-02 10:14', span: '10:14 → 10:16',
    stages: [
      { name: '站内图识别', agent: 'AI 战略分析师', calls: [
        { name: '管理者想法录入 · 意图抽取', model: '推理-Pro 256k', ms: 2000, tin: 3100, tout: 820, cin: 0.18, cout: 0.39 },
      ] },
      { name: '归属判定 · 比对项目集', agent: 'AI 战略分析师', calls: [
        { name: '与项目集边界比对 · 归属增长', model: '推理-Pro 256k', ms: 1700, tin: 4900, tout: 720, cin: 0.29, cout: 0.34 },
      ] },
      { name: '备选池六维打分', agent: 'AI 机会评估官', calls: [
        { name: '机会三维量化 + ROI 预估', model: '推理-Pro 256k', ms: 3600, tin: 7200, tout: 1500, cin: 0.43, cout: 0.70 },
        { name: '六维加权打分 → 83', model: '推理-Flash', ms: 1300, tin: 4500, tout: 860, cin: 0.11, cout: 0.17 },
      ] },
      { name: '自动立项', agent: 'AI 项目负责人', calls: [
        { name: '立项章程与目标书生成', model: '推理-Pro 256k', ms: 3100, tin: 5800, tout: 2900, cin: 0.35, cout: 1.36 },
      ] },
      { name: '完成项目基本信息', agent: 'AI 项目负责人', calls: [
        { name: '北极星 / 边界 / 负责人确认', model: '推理-Flash', ms: 860, tin: 3000, tout: 660, cin: 0.07, cout: 0.12 },
        { name: '首版目标树拆解', model: '推理-Pro 256k', ms: 2700, tin: 5100, tout: 2400, cin: 0.30, cout: 1.13 },
      ] },
    ],
    handoff: { project: '智能定价试验台', pid: 'PRJ-2026-0043', note: '立项完成，项目进入执行。后续算力成本不再计入本链路，按事务计入该项目的「项目使用费用」。' },
  },
  {
    id: 'TRC-2026-0531-08', pf: 'fulfill', src: 'strategy', status: 'done',
    title: '智能履约调度中台 · 立项链路',
    sub: '站内图识别 →  归属「履约与供应链」 →  备选池六维打分 90 →  自动立项 →  完成项目基本信息',
    project: '智能履约调度中台', when: '2026-05-31 09:20', span: '09:20 → 09:23',
    stages: [
      { name: '站内图识别', agent: 'AI 战略分析师', calls: [
        { name: '站内战略图意图抽取', model: '推理-Pro 256k', ms: 2300, tin: 3600, tout: 900, cin: 0.21, cout: 0.42 },
        { name: '命中「履约智能化」主轴 · 路由', model: '推理-Flash', ms: 700, tin: 2500, tout: 340, cin: 0.06, cout: 0.06 },
      ] },
      { name: '归属判定 · 比对项目集', agent: 'AI 战略分析师', calls: [
        { name: '与项目集北极星比对 · 归属履约', model: '推理-Pro 256k', ms: 1900, tin: 5400, tout: 780, cin: 0.32, cout: 0.37 },
      ] },
      { name: '备选池六维打分', agent: 'AI 机会评估官', calls: [
        { name: '六维加权打分 → 90', model: '推理-Pro 256k', ms: 3200, tin: 6600, tout: 1400, cin: 0.39, cout: 0.66 },
      ] },
      { name: '自动立项', agent: 'AI 项目负责人', calls: [
        { name: '立项章程与目标书生成', model: '推理-Pro 256k', ms: 3500, tin: 6400, tout: 3200, cin: 0.38, cout: 1.50 },
      ] },
      { name: '完成项目基本信息', agent: 'AI 项目负责人', calls: [
        { name: '北极星 / 边界 / 负责人确认', model: '推理-Flash', ms: 920, tin: 3300, tout: 720, cin: 0.08, cout: 0.13 },
        { name: '首版目标树拆解', model: '推理-Pro 256k', ms: 3100, tin: 5800, tout: 2900, cin: 0.35, cout: 1.36 },
      ] },
    ],
    handoff: { project: '智能履约调度中台', pid: 'PRJ-2026-0137', note: '立项完成，项目已进入执行 v2.3。执行期算力（数据接入 / 调度扩容 / 自愈迭代…）计入该项目的「项目使用费用」。' },
  },
  {
    id: 'TRC-2026-0529-04', pf: 'data', src: 'auto', status: 'done',
    title: '供应商对账自动化 · 立项链路',
    sub: '站内图识别 →  归属「数据与财务中台」 →  备选池六维打分 81 →  自动立项 →  完成项目基本信息',
    project: '供应商对账自动化', when: '2026-05-29 15:40', span: '15:40 → 15:42',
    stages: [
      { name: '站内图识别', agent: 'AI 战略分析师', calls: [
        { name: '站内战略图意图抽取', model: '推理-Pro 256k', ms: 2100, tin: 3300, tout: 840, cin: 0.19, cout: 0.39 },
      ] },
      { name: '归属判定 · 比对项目集', agent: 'AI 战略分析师', calls: [
        { name: '归属「数据与财务中台」判定', model: '推理-Flash', ms: 620, tin: 2700, tout: 380, cin: 0.06, cout: 0.07 },
      ] },
      { name: '备选池六维打分', agent: 'AI 机会评估官', calls: [
        { name: '六维加权打分 → 81', model: '推理-Pro 256k', ms: 3000, tin: 6200, tout: 1300, cin: 0.37, cout: 0.61 },
      ] },
      { name: '自动立项', agent: 'AI 项目负责人', calls: [
        { name: '立项章程与目标书生成', model: '推理-Pro 256k', ms: 3000, tin: 5600, tout: 2800, cin: 0.34, cout: 1.31 },
      ] },
      { name: '完成项目基本信息', agent: 'AI 项目负责人', calls: [
        { name: '首版目标树拆解', model: '推理-Pro 256k', ms: 2600, tin: 4900, tout: 2300, cin: 0.29, cout: 1.08 },
      ] },
    ],
    handoff: { project: '供应商对账自动化', pid: 'PRJ-2026-0162', note: '立项完成，项目进入执行。后续算力成本按事务计入该项目的「项目使用费用」。' },
  },
  {
    id: 'TRC-2026-0603-07', pf: '__new__', src: 'mgr', status: 'run',
    title: '门店导购新领域 · 立项链路（新建项目集）',
    sub: '站内图识别 →  判定为全新战略方向 →  新建项目集 →  备选池六维打分 →  自动立项（进行中）',
    project: '智能门店导购（新建项目集）', when: '2026-06-03 14:06', span: '14:06 → 进行中',
    stages: [
      { name: '站内图识别', agent: 'AI 战略分析师', calls: [
        { name: '管理者想法录入 · 意图抽取', model: '推理-Pro 256k', ms: 2200, tin: 3400, tout: 880, cin: 0.20, cout: 0.41 },
        { name: '上传文件解析与摘要', model: '长文-128k', ms: 3100, tin: 11800, tout: 1200, cin: 0.59, cout: 0.56 },
      ] },
      { name: '归属判定 · 比对项目集', agent: 'AI 战略分析师', calls: [
        { name: '与 4 个项目集均不匹配 · 判定新领域', model: '推理-Pro 256k', ms: 1800, tin: 5200, tout: 760, cin: 0.31, cout: 0.36 },
        { name: '新建项目集草拟（北极星 / 边界）', model: '推理-Pro 256k', ms: 2600, tin: 4100, tout: 2050, cin: 0.25, cout: 0.96 },
      ] },
      { name: '备选池六维打分', agent: 'AI 机会评估官', calls: [
        { name: '外部市场调研（联网）', model: '推理-Pro 256k', ms: 5200, tin: 9400, tout: 1800, cin: 0.56, cout: 0.85 },
        { name: '六维加权打分', model: '推理-Flash', ms: 1400, tin: 4800, tout: 900, cin: 0.12, cout: 0.18 },
      ] },
      { name: '自动立项', agent: 'AI 项目负责人', calls: [
        { name: '立项章程与目标书生成（进行中）', model: '推理-Pro 256k', ms: 3400, tin: 6200, tout: 3100, cin: 0.37, cout: 1.46 },
      ] },
    ],
    handoff: null,  // 进行中：尚未完成立项，无交接
  },
];

/* ============================================================
   四、调用明细数据（OB_CALLS · 扁平流水）
   ------------------------------------------------------------
   既覆盖立项链路上的调用，也覆盖项目执行 / 介入处置 / 治理留痕等系统级调用——
   体现「成本概览取整个系统运行的算力」。pf 用于按项目集过滤。⚠ 示意数据。
   ============================================================ */
const OB_CALLS = [
  { id: 'CALL-9f2a', time: '06-03 09:48:12', pf: 'fulfill', src: 'auto',      task: '实时指标异常识别',     agent: 'AI 风控官',     model: '推理-Flash',    ms: 900,  tin: 2800,  tout: 420,  cin: 0.07, cout: 0.08, status: 'done' },
  { id: 'CALL-9f31', time: '06-03 09:48:21', pf: 'fulfill', src: 'auto',      task: '多源日志根因定位',     agent: 'AI 风控官',     model: '推理-Pro 256k', ms: 3600, tin: 8200,  tout: 1500, cin: 0.49, cout: 0.70, status: 'done' },
  { id: 'CALL-9f3d', time: '06-03 09:49:05', pf: 'fulfill', src: 'auto',      task: '候选自愈动作编排',     agent: 'AI 异常自愈官', model: '推理-Pro 256k', ms: 2400, tin: 4600,  tout: 1700, cin: 0.27, cout: 0.80, status: 'run' },
  { id: 'CALL-8c10', time: '06-03 08:12:40', pf: 'fulfill', src: 'intervene', task: '卡点影响面评估',       agent: 'AI 执行官',     model: '推理-Pro 256k', ms: 2800, tin: 5100,  tout: 1300, cin: 0.30, cout: 0.61, status: 'done' },
  { id: 'CALL-8b94', time: '06-03 07:55:02', pf: 'service', src: 'auto',      task: '周计划事务自动编排',   agent: 'AI 项目负责人', model: '推理-Flash',    ms: 1500, tin: 4200,  tout: 980,  cin: 0.11, cout: 0.19, status: 'done' },
  { id: 'CALL-7a22', time: '06-03 06:30:08', pf: 'service', src: 'strategy',  task: '站内战略图意图抽取',   agent: 'AI 战略分析师', model: '推理-Pro 256k', ms: 2200, tin: 3400,  tout: 880,  cin: 0.20, cout: 0.41, status: 'done' },
  { id: 'CALL-7a55', time: '06-03 06:31:44', pf: 'service', src: 'strategy',  task: '外部市场调研（联网）', agent: 'AI 机会评估官', model: '推理-Pro 256k', ms: 5200, tin: 9400,  tout: 1800, cin: 0.56, cout: 0.85, status: 'done' },
  { id: 'CALL-7a90', time: '06-03 06:32:50', pf: 'service', src: 'strategy',  task: '立项章程与目标书生成', agent: 'AI 项目负责人', model: '推理-Pro 256k', ms: 3400, tin: 6200,  tout: 3100, cin: 0.37, cout: 1.46, status: 'done' },
  { id: 'CALL-6d2b', time: '06-03 05:18:02', pf: 'growth',  src: 'mgr',       task: '母项目目标改写',       agent: 'AI 项目负责人', model: '推理-Pro 256k', ms: 2700, tin: 4900,  tout: 1900, cin: 0.29, cout: 0.89, status: 'done' },
  { id: 'CALL-6d3f', time: '06-03 05:18:40', pf: 'growth',  src: 'mgr',       task: '候选六维重新打分',     agent: 'AI 机会评估官', model: '推理-Flash',    ms: 1600, tin: 5200,  tout: 1000, cin: 0.13, cout: 0.20, status: 'done' },
  { id: 'CALL-5e77', time: '06-03 02:00:03', pf: 'data',    src: 'auto',      task: '验收证据自动核验',     agent: 'AI 验收官',     model: '推理-Pro 256k', ms: 3000, tin: 6800,  tout: 1400, cin: 0.40, cout: 0.66, status: 'done' },
  { id: 'CALL-5e80', time: '06-03 02:00:55', pf: 'data',    src: 'auto',      task: '风险卡点识别与留痕',   agent: 'AI 留痕审计官', model: '推理-Flash',    ms: 1100, tin: 3600,  tout: 700,  cin: 0.09, cout: 0.14, status: 'done' },
  { id: 'CALL-4c12', time: '06-02 22:10:30', pf: 'fulfill', src: 'auto',      task: '工具调用 · 路况双源对账', agent: 'AI 工具调用官', model: '推理-Pro 256k', ms: 2600, tin: 4400,  tout: 1500, cin: 0.26, cout: 0.70, status: 'done' },
  { id: 'CALL-4c20', time: '06-02 21:40:11', pf: 'growth',  src: 'auto',      task: '偏差归因 · 转化未达标', agent: 'AI 偏差归因官', model: '推理-Pro 256k', ms: 2100, tin: 4800,  tout: 1200, cin: 0.28, cout: 0.56, status: 'done' },
  { id: 'CALL-3b07', time: '06-02 14:06:08', pf: '__new__', src: 'mgr',       task: '门店导购想法 · 意图抽取', agent: 'AI 战略分析师', model: '推理-Pro 256k', ms: 2200, tin: 3400,  tout: 880,  cin: 0.20, cout: 0.41, status: 'done' },
];

/* ============================================================
   五、纯函数选择器
   ============================================================ */

/* ---- 格式化 ---- */
const obFmtCost = (n) => '¥' + (n >= 100 ? n.toFixed(1) : n.toFixed(2));
const obFmtMs   = (ms) => ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + ' s';
const obFmtTok  = (n) => n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n);
const obSum     = (arr, k) => arr.reduce((s, x) => s + x[k], 0);

/* ---- 链路聚合：calls → 阶段 → 整条 ---- */
function obStageAgg(stage) {
  const c = stage.calls;
  return { ms: obSum(c, 'ms'), tin: obSum(c, 'tin'), tout: obSum(c, 'tout'), cin: obSum(c, 'cin'), cout: obSum(c, 'cout') };
}
function obTraceAgg(trace) {
  const aggs = trace.stages.map(obStageAgg);
  return {
    ms: obSum(aggs, 'ms'), tin: obSum(aggs, 'tin'), tout: obSum(aggs, 'tout'),
    cin: obSum(aggs, 'cin'), cout: obSum(aggs, 'cout'),
    calls: trace.stages.reduce((s, st) => s + st.calls.length, 0),
  };
}

/* ---- 项目集过滤的统一口径 ----
   pf==='all' → 全部；否则按归属过滤。立项链路 / 调用流水共用。 */
function cbTracesForPf(pf) {
  return pf === 'all' ? OB_TRACES : OB_TRACES.filter(t => t.pf === pf);
}
function cbCallsForPf(pf) {
  return pf === 'all' ? OB_CALLS : OB_CALLS.filter(c => c.pf === pf);
}

/* ---- 项目集占比 / 项目子集（与 9.1 概览同源派生）----
   ratio = 该项目集算力成本占全平台之比；用于把系统级单日数缩放到项目集口径。
   ⚠后端契约: 真实由后端按 pf 聚合，无需前端按 cost 反推。 */
function cbPfProjects(pf) {
  const all = window.PROJECTS || [];
  return pf === 'all' ? all : all.filter(p => p.portfolio === pf);
}
function cbPfRatio(pf) {
  const all = window.PROJECTS || [];
  const sum = all.reduce((s, p) => s + p.cost, 0) || 1;
  if (pf === 'all') return 1;
  return cbPfProjects(pf).reduce((s, p) => s + p.cost, 0) / sum;
}

/* ---- 概览核心数（系统级算力，按 pf×天数 缩放）---- */
function cbSummary(pf, days) {
  const ratio = cbPfRatio(pf);
  return {
    cost: Math.round(CB_PER.cost * days * ratio),
    runs: Math.round(CB_PER.runs * days * ratio),
    ratio,
  };
}

/* runs 与 cost 同口径派生（保证两数自洽）。 */
function cbRunsOf(cost, totalCost, totalRuns) {
  if (!totalCost) return 0;
  return Math.round(totalRuns * (cost / totalCost));
}

/* ---- 多维拆解：返回统一的 DimRow[]（已按 cost 降序）----
   dim: 'proj' | 'node' | 'staff' | 'skill'
   口径：先算所选周期×项目集的系统级总额（totalCost/totalRuns），再按各维度权重切分，
        因此四个维度的合计始终等于同一个总额——「整个系统运行产生的算力」被完整、无重复地分摊。
   ⚠后端契约: GET /api/cost/breakdown?dim=&pf=&from=&to= */
function cbDimRows(dim, pf, days) {
  const { cost: totalCost, runs: totalRuns } = cbSummary(pf, days);
  const tone = (h) => h === '卡点' ? 'danger' : h === '关注' ? 'warning' : 'blue';

  if (dim === 'proj') {
    const projs = cbPfProjects(pf);
    const sum = projs.reduce((s, p) => s + p.cost, 0) || 1;
    return projs
      .map(p => {
        const cost = Math.max(100, Math.round(totalCost * (p.cost / sum)));
        return {
          key: p.pid, name: p.name, sub: `${p.pid} · ${p.owner}`,
          cost, runs: cbRunsOf(cost, totalCost, totalRuns),
          tone: tone(p.health), drill: { kind: 'project', project: p },
        };
      })
      .sort((a, b) => b.cost - a.cost);
  }

  if (dim === 'node') {
    const stages = window.FLOW_STAGES || [];
    return stages
      .map(st => {
        const w = CB_NODE_WEIGHT[st.id] || 0;
        const cost = Math.round(totalCost * w);
        return {
          key: st.id, name: `${st.id} · ${st.k}`, sub: st.t,
          cost, runs: cbRunsOf(cost, totalCost, totalRuns),
          tone: 'blue', icon: st.icon,
        };
      })
      .sort((a, b) => b.cost - a.cost);
  }

  if (dim === 'staff') {
    const staff = window.STAFF || [];
    // 员工权重 = 其技能库 30 日调用量之和；按权重把总额分摊到各员工。
    const wOf = (s) => (s.skillBase || []).reduce((t, sk) => t + (sk.calls30 || 0), 0) || 1;
    const sumW = staff.reduce((t, s) => t + wOf(s), 0) || 1;
    return staff
      .map(s => {
        const cost = Math.round(totalCost * (wOf(s) / sumW));
        return {
          key: s.id, name: s.name, sub: `${s.role}`,
          cost, runs: cbRunsOf(cost, totalCost, totalRuns),
          tone: 'blue', icon: s.icon, drill: { kind: 'staff', id: s.id },
        };
      })
      .sort((a, b) => b.cost - a.cost);
  }

  if (dim === 'skill') {
    const staff = window.STAFF || [];
    // 拍平所有员工的技能库，按 30 日调用量分摊总额；取前 10。
    const skills = [];
    staff.forEach(s => (s.skillBase || []).forEach(sk => skills.push({ ...sk, owner: s.name })));
    const sumW = skills.reduce((t, sk) => t + (sk.calls30 || 0), 0) || 1;
    return skills
      .map(sk => {
        const cost = Math.round(totalCost * ((sk.calls30 || 0) / sumW));
        return {
          key: sk.id, name: sk.name, sub: `${sk.owner} · 30 日 ${sk.calls30 || 0} 次`,
          cost, runs: cbRunsOf(cost, totalCost, totalRuns),
          tone: 'blue', icon: 'sparkles', drill: { kind: 'skill', id: sk.id },
        };
      })
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 10);
  }

  return [];
}

/* 导出到 window（本项目跨文件共享约定，见 ARCHITECTURE.md）。 */
Object.assign(window, {
  OB_SRC, CB_DIMS, CB_NODE_WEIGHT, CB_PER, OB_TRACES, OB_CALLS,
  obFmtCost, obFmtMs, obFmtTok, obSum, obStageAgg, obTraceAgg,
  cbTracesForPf, cbCallsForPf, cbPfProjects, cbPfRatio, cbSummary, cbRunsOf, cbDimRows,
});
