/* ============================================================
   DS-11 · 中短期目标 → 子项目 规划链路 + 联动复盘 · 数据层（pages_ds11_planning_data.jsx）
   ------------------------------------------------------------
   文件定位：规划型母项目「中短期目标」与「执行型子项目」之间那道桥的全部 mock 数据 + 纯函数选择器。
            只放数据与派生，不放 UI（UI 在 pages_ds09.jsx 的 MotherWorkbench 内消费）。

   页面契约（上游 · 下游 · 数据流 · 后端契约点）：
     · 上游：母工作台中短期目标行（MOTHER_MID，pages_ds09.jsx）。每条中短期目标 id（m-mid-*）为本文件主键。
     · 下游：
        - 待分派的中短期目标 → 规划抽屉读 PLANNING[midId]（AI 拆解出的候选子项目 + 拆解依据 + 拆解记忆）。
        - 已承载的中短期目标 → 联动复盘抽屉读 REVIEW[midId]（子项目进度回灌 + 复盘结论 + 同步触发三根基）。
     · 数据流：本文件只提供 mock；候选「确认入池」后才进入既有 pages_b2_intent.jsx 备选池做多维分析（score/threshold）。
     · 后端契约点（标 ⚠后端契约）：目标拆解 Skill、候选入池、拆解记忆沉淀、目标进度回灌、复盘触发等接口。

   核心业务逻辑（用户口径）：
     1. 项目负责人 AI 员工用「中短期目标拆解」技能，结合项目全文 + 公司战略，把一条中短期目标预拆解为若干候选子项目。
     2. 母项目负责人逐条确认边界：拆对 → 确认入池、正式开始多维自动化分析；拆错 → 删除并写一句反馈。
     3. 记忆沉淀：删除反馈沉淀进项目集「拆解记忆」，AI 下次拆解前先读取记忆，越拆越准——人机共识在此对齐项目边界。
     4. 联动复盘：子项目进度反馈回灌中短期目标 → 完成复盘 / 进度更新；
        中短期目标一变，同步触发对「理想化状态 / 目标用户 / 核心价值」三根基的复盘。
   ============================================================ */

/* ------------------------------------------------------------
   数据模型（JSDoc @typedef）
   ------------------------------------------------------------ */

/**
 * 前置分析维度（canon 固定五维）。每维 0–100 打分，综合分对阈值。
 * @typedef {Object} PreDim
 * @property {string} k     维度键
 * @property {string} label 中文名
 * @property {string} icon  lucide 图标名
 * @property {string} desc  口径说明
 */

/**
 * AI 拆解出的候选子项目（一条中短期目标 → 预拆解出的候选；待人工确认边界，确认才入备选池）。
 * @typedef {Object} Candidate
 * @property {string} id          候选编号（CAND-*）
 * @property {string} name        候选项目名（AI 预命名）
 * @property {string} domain      预归属领域 operation|rd|business
 * @property {string} definition  项目定义（AI 给出的一段边界 / 范围描述）
 * @property {string} rationale   AI 拆解理由（为什么从这条目标里拆出它）
 */

/**
 * 拆解依据条目（AI 本次拆解读取了哪些上下文）。
 * @typedef {Object} BasisItem
 * @property {string} icon  lucide 图标名
 * @property {string} label 来源名
 * @property {string} note  AI 从该来源提取的要点
 */

/**
 * 拆解记忆条目（项目集级 · 由人历次纠偏沉淀，AI 下次拆解前先读取）。
 * @typedef {Object} MemoryItem
 * @property {string} id    记忆编号
 * @property {string} note  共识 / 边界约束（人话）
 * @property {string} by    沉淀人
 * @property {string} at    沉淀日期
 * @property {string} [from] 来自哪条被删候选（可空）
 */

/**
 * 规划包（挂在一条「待分派」中短期目标上 = AI 对这条目标的一次预拆解结果）。
 * @typedef {Object} PlanningPack
 * @property {string} midTitle     中短期目标文案
 * @property {string} decomposedAt 拆解时间
 * @property {{name:string, by:string}} skill  所用 AI 技能 + 执行的 AI 员工
 * @property {BasisItem[]} basis   拆解依据（项目全文 + 公司战略 + 当前边界）
 * @property {Candidate[]} candidates  AI 预拆解出的候选子项目（待人工确认）
 * @property {MemoryItem[]} memory 项目集拆解记忆（历次人工纠偏沉淀）
 */

/**
 * 联动复盘记录项（子项目进度回灌母项目中短期目标的一次反馈）。
 * @typedef {Object} ReviewFeed
 * @property {string} sub    来源子项目名
 * @property {string} subId  子项目 id
 * @property {number} prog   该子项目当前推进度
 * @property {string} signal 进度信号（一句话）
 * @property {'up'|'flat'|'risk'} trend  趋势
 */

/**
 * 联动复盘包（挂在一条「已承载」中短期目标上）。
 * @typedef {Object} ReviewPack
 * @property {string} midTitle    中短期目标文案
 * @property {number} rollup      子项目汇聚进度
 * @property {string} lastReviewed 最近复盘时间
 * @property {ReviewFeed[]} feeds  子项目进度回灌
 * @property {string} conclusion  复盘结论（推进 / 进度更新）
 * @property {SyncImpact[]} syncImpacts  连带复盘影响（逐项战略目标的 before→after 对比，供人决策是否采纳）
 */

/**
 * 连带复盘影响项（AI 建议对某项战略根基的复盘结论，带 before→after 对比）。
 * @typedef {Object} SyncImpact
 * @property {'ideal'|'value'|'users'} pillar  所属三根基
 * @property {'update'|'confirm'|'flag'} kind  复盘类型：改写战略目标 / 确认达成或维持 / 标记风险待议
 * @property {string} target  被复盘的战略目标（根基 + 原文摘）
 * @property {string} before  复盘前现状
 * @property {string} after   AI 复盘后建议状态
 * @property {string} impact  采纳后的影响（供人判断）
 */

/* ------------------------------------------------------------
   canon 枚举 / 元数据
   ------------------------------------------------------------ */

/* 前置分析五维（UI 从此渲染，不散落硬编码）。这是「确认入池」后才开始的多维分析维度；
   本抽屉只负责到「确认边界 → 入池」，入池后的打分 / 门槛在「项目备选池」页。⚠后端契约：换为后端分析维度配置。 */
const PRE_DIMS = [
  { k: 'strategy', label: '战略契合', icon: 'compass',        desc: '是否承接母项目理想化状态与上层战略主轴' },
  { k: 'clarity',  label: '方向明确', icon: 'target',         desc: '目标边界与达成路径是否清晰可定义' },
  { k: 'reach',    label: '可达成',   icon: 'trending-up',    desc: '在规划周期内达成目标的把握度' },
  { k: 'feasible', label: '项目可行', icon: 'square-check-big',desc: '是否具备以独立项目方式推进的可行性' },
  { k: 'resource', label: '资源就绪', icon: 'package',        desc: '所需 AI 员工 / 算力 / 数据等资源的就绪度' },
];

/* 立项阈值（canon 固定）：入池后多维分析综合评分 ≥ 80 才可能触发立项。 */
const PLAN_THRESHOLD = 80;

/* 三类战略目标（理想化状态 / 核心价值 / 目标用户）→ 标签 / 图标（联动复盘连带复盘用）。 */
const PILLAR_META = {
  ideal: { label: '理想化状态', icon: 'target' },
  value: { label: '核心价值',   icon: 'gem' },
  users: { label: '目标用户',   icon: 'users' },
};

/* ------------------------------------------------------------
   mock：规划包（挂在「待分派」中短期目标 m-mid-d / m-mid-e 上）
   语义：项目负责人 AI 员工用「中短期目标拆解」技能，结合项目全文 + 公司战略，
        预拆解出若干「候选子项目」（名称 / 方向 / 定义 / 拆解理由）。母项目负责人逐条确认：
        确认正确 → 入备选池开始多维分析；拆错 → 删除并写一句反馈，反馈沉淀为「拆解记忆」，
        AI 下次拆解前先读取记忆、越拆越准。本抽屉只负责到「确认边界 → 入池」。
   ⚠后端契约：换为后端「目标拆解 Skill + 候选入池 + 记忆沉淀（向量/规则）」接口。
   ------------------------------------------------------------ */
const PLANNING = {
  // m-mid-d「目标—事务自动联动，进度自动沉淀」
  'm-mid-d': {
    midTitle: '目标—事务自动联动，进度自动沉淀',
    decomposedAt: '2026-06-09 09:12',
    skill: { name: '中短期目标拆解', by: '项目负责人 · AI' },
    basis: [
      { icon: 'scroll-text', label: '母项目立项章程', note: '理想化状态「目标与执行自动咬合、进度无需人工录入」' },
      { icon: 'compass',     label: '公司战略主轴', note: '本季度「数据中台沉淀」优先于能力外溢，强调可追溯、可复用' },
      { icon: 'git-fork',    label: '在跑子项目边界', note: '避让已承载的「区域运力实时调度」，不重复造执行能力' },
    ],
    candidates: [
      { id: 'CAND-0137-D1', name: '目标—事务双向联动引擎', domain: 'rd',
        definition: '事务完成即自动回写目标进度，建立子母目标的继承与归属关系，进度不再人工录入。',
        rationale: '直接承接理想化状态「自动咬合」，是这条中短期目标最核心的执行载体，边界清晰，应独立成项。' },
      { id: 'CAND-0137-D2', name: '进度自动沉淀账本', domain: 'operation',
        definition: '把每次目标进度变化沉淀为可追溯、可上卷的账本，供母项目复盘取数。',
        rationale: '呼应战略主轴「可追溯 / 可复用」，与联动引擎职责正交、不重叠，建议独立推进。' },
      { id: 'CAND-0137-D3', name: '目标风险前置预警', domain: 'rd',
        definition: '基于进度偏差与依赖关系预测目标达成风险，在偏离前给出预警与建议。',
        rationale: '由进度数据自然延伸出的风险视角，价值清晰、可独立交付，从执行能力中抽象成项。' },
      { id: 'CAND-0137-D4', name: '目标继承关系图谱', domain: 'rd',
        definition: '可视化子母目标的继承、拆解与归并关系，供人查看结构。',
        rationale: 'AI 判断结构可视化有独立价值，故单独拆出；（这条偏纯可视化，请你核对是否符合边界）' },
    ],
    memory: [
      { id: 'MEM-D-1', note: '纯可视化 / 看板不要单独拆成项目——除非它承载独立的数据闭环，否则并入对应执行项目。', by: '李航（项目负责人）', at: '2026-05-28' },
      { id: 'MEM-D-2', note: '能被现有 AI 员工技能直接覆盖的辅助能力，不单独立项。', by: '李航（项目负责人）', at: '2026-05-12' },
    ],
  },
  // m-mid-e「调度中台能力沉淀与外溢」——边界未定，AI 有超前拆解，靠人纠偏
  'm-mid-e': {
    midTitle: '调度中台能力沉淀与外溢',
    decomposedAt: '2026-06-09 09:15',
    skill: { name: '中短期目标拆解', by: '项目负责人 · AI' },
    basis: [
      { icon: 'scroll-text',    label: '母项目立项章程', note: '理想化状态「调度能力沉淀为可复用中台并对外溢出」' },
      { icon: 'compass',        label: '公司战略主轴', note: '本季度优先「沉淀」、对「外溢」持审慎态度，需先界定边界' },
      { icon: 'alert-triangle', label: '当前卡点',     note: '能力边界与对外接口标准尚未在各业务线达成一致' },
    ],
    candidates: [
      { id: 'CAND-0137-E1', name: '调度算法能力中台化', domain: 'rd',
        definition: '把调度 / 改派算法沉淀为可复用的中台服务，供多业务线调用。',
        rationale: '沉淀主线的核心载体，边界相对清晰，应优先独立成项。' },
      { id: 'CAND-0137-E2', name: '异常自愈策略外溢', domain: 'operation',
        definition: '把已验证的异常自愈策略开放给其他履约场景复用。',
        rationale: '承接「外溢」方向、场景价值明确；依赖统一接口标准，可作为第二批。' },
      { id: 'CAND-0137-E3', name: '中台对外接口规范', domain: 'rd',
        definition: '定义能力对外开放的统一接口、计量与版本标准。',
        rationale: 'AI 判断这是 E1/E2 的前置依赖，拆为独立项目先行；（边界类工作，请你核对是否该独立立项）' },
      { id: 'CAND-0137-E4', name: '调度能力计费模型', domain: 'business',
        definition: '为能力外溢设计内部计量与计费机制。',
        rationale: '若外溢走向商业化则需计费，AI 据外溢方向提前拆出；（可能超前，请你核对）' },
    ],
    memory: [
      { id: 'MEM-E-1', note: '边界 / 接口标准类工作先在母项目层裁定，不要急着拆成独立子项目。', by: '周明（项目负责人）', at: '2026-06-02' },
      { id: 'MEM-E-2', note: '「外溢 / 商业化」方向在边界明确前不立项，避免过度超前。', by: '周明（项目负责人）', at: '2026-05-20' },
    ],
  },
};

/* ------------------------------------------------------------
   mock：联动复盘包（挂在「已承载」中短期目标 m-mid-a / m-mid-b / m-mid-c 上）
   子项目进度反馈 → 回灌中短期目标复盘 → 同步触发三根基复盘。
   ⚠后端契约：换为后端「目标进度回灌 + 复盘触发」接口。
   ------------------------------------------------------------ */
const REVIEW = {
  'm-mid-a': {
    midTitle: '调度时效提升 30%',
    rollup: 78, lastReviewed: '2026-06-08',
    feeds: [
      { sub: '区域运力实时调度', subId: 'P-0137-OP', prog: 78, signal: '端到端时效已稳定 < 4h，命中率较基线 +17pt', trend: 'up' },
      { sub: '调度算法灰度引擎', subId: 'P-0137-RD', prog: 52, signal: '灰度组时效优于对照组，但放量节奏受算力额度制约', trend: 'flat' },
    ],
    conclusion: '两子项目合并贡献使时效目标推进至 78%，趋势向好；算法侧放量受限，已记入进度更新、暂不调整中短期目标。',
    syncImpacts: [
      { pillar: 'ideal', kind: 'confirm', target: '理想化状态 · 「履约调度全面智能化，端到端时效 < 4h」',
        before: '时效 < 4h（最终目标）· 当前证据：进度 61%',
        after: '时效 < 4h（最终目标不变）· 更新进度证据：78%、趋势向好',
        impact: '仅更新达成证据，不改写战略目标。采纳后理想化状态的达成度从 61% → 78%。' },
    ],
  },
  'm-mid-b': {
    midTitle: '单均调度成本下降 15%',
    rollup: 54, lastReviewed: '2026-06-07',
    feeds: [
      { sub: '承运商商务结算', subId: 'P-0137-BZ', prog: 41, signal: '对账自动化率达 89%，但差错率高于预期、返工拉低成本收益', trend: 'risk' },
    ],
    conclusion: '成本目标推进偏慢（54%）且出现差错率风险，复盘判定需收紧验收标准；该风险已回灌母项目，进入审核中状态等待裁定。',
    syncImpacts: [
      { pillar: 'ideal', kind: 'update', target: '理想化状态 · 「单均调度成本 ↓15%」',
        before: '单均成本 ↓15%，本规划周期内达成',
        after: '目标值不变（↓15%），但达成时点后延一个周期 + 新增「差错率 < 2%」为前置约束',
        impact: '采纳后最终目标不变、但达成路径收紧：返工带来的质量成本被显式纳入，可能拉长达成周期。' },
      { pillar: 'value', kind: 'update', target: '核心价值 · 「单位经济模型持续改善」',
        before: '以单位经济模型持续改善为核心价值',
        after: '补充「质量成本（返工/差错）纳入单位经济模型核算」',
        impact: '采纳后成本口径从「只算直接成本」扩展为「含质量成本」，会连带影响下游子项目的收益核算口径。' },
    ],
  },
  'm-mid-c': {
    midTitle: '异常调度自愈率 ≥ 90%',
    rollup: 88, lastReviewed: '2026-06-06',
    feeds: [
      { sub: '履约异常自愈中心', subId: 'P-0137-OP2', prog: 88, signal: '全域自愈率达 90.4%、误报率 3.1%，已稳定两周', trend: 'up' },
    ],
    conclusion: '自愈目标已达成并稳定，复盘判定可进入验收闭环；达成结论回灌母项目，为理想化状态的「自愈」分支提供达成证据。',
    syncImpacts: [
      { pillar: 'ideal', kind: 'confirm', target: '理想化状态 · 「异常调度自愈率 ≥ 90%」',
        before: '自愈率 ≥ 90%（目标）· 状态：推进中',
        after: '自愈率 ≥ 90%（已兑现 90.4%）· 状态：转入保持',
        impact: '采纳后该理想化分支标记为「已兑现」，后续从「冲刺达成」转为「稳定保持」。' },
      { pillar: 'users', kind: 'confirm', target: '目标用户 · 「一线由人盯转为只处理例外」',
        before: '一线人工实时盯防异常',
        after: '一线转为只处理例外（用户价值已兑现）',
        impact: '采纳后确认目标用户的工作方式转变已发生，用户价值分支可标记为兑现。' },
    ],
  },
};

/* ------------------------------------------------------------
   纯函数选择器（从数据派生，不持有平行状态）
   ------------------------------------------------------------ */

/** 取某条中短期目标的规划包（待分派才有）。@param {string} midId @returns {PlanningPack|null} */
const planningForMid = (midId) => PLANNING[midId] || null;

/** 取某条中短期目标的联动复盘包（已承载才有）。@param {string} midId @returns {ReviewPack|null} */
const reviewForMid = (midId) => REVIEW[midId] || null;

/* ------------------------------------------------------------
   中短期目标 → 已拆解子项目（母项目主页「中短期目标行」点开抽屉消费）
   AI 会对每条中短期目标自动拆解，故不存在「未拆解」态；拆解出的子项目按流转分三态：
     · 待确认（pending）：AI 刚拆解出的候选，还在「介入工作台 · 规划确认」等你逐条确认（来自 PLANNING）。不可下钻。
     · 备选池（pool）：已确认入池、正在多维分析但未达门槛立项（MID_POOL）。不可下钻。
     · 已立项（chartered）：过门槛、正式立项的执行型子项目（DS10_CHILDREN 按 mid_term_node_id 归属）。可下钻。
   ⚠后端契约：换为后端「中短期目标 → 子项目（待确认 / 备选池 / 已立项）」聚合接口。
   ------------------------------------------------------------ */
/** @type {Object.<string, {id:string,name:string,domain:string,definition:string,stage:string,score:number,threshold:number}[]>}
 *  备选池中（已入池、分析中、未立项）的候选子项目，按中短期目标 id 归集。 */
const MID_POOL = {
  // m-mid-b 既有 1 个已立项子项目，又有 1 个仍在备选池分析中的候选 → 演示「同一目标下混合多态」
  'm-mid-b': [
    { id: 'CAND-0137-B1', name: '承运商履约质量分', domain: 'business', stage: '多维分析中',
      score: 74, threshold: PLAN_THRESHOLD, definition: '为承运商建立履约质量评分，作为结算与改派的依据；当前距立项门槛尚差 6 分。' },
  ],
};

/** 取某条中短期目标已拆解出的子项目（待确认 + 备选池 + 已立项），供母项目主页抽屉。
 *  @param {string} midId @returns {{pending:Object[], pool:Object[], chartered:Object[], total:number}} */
function midDecomposed(midId) {
  const chartered = (window.DS10_CHILDREN || [])
    .filter((c) => c.mid_term_node_id === midId)
    .map((c) => ({ kind: 'chartered', id: c.id, name: c.name, domain: c.domain, version: c.version, prog: c.prog, gt: c.gt }));
  const pool = (MID_POOL[midId] || [])
    .map((c) => ({ kind: 'pool', id: c.id, name: c.name, domain: c.domain, definition: c.definition, stage: c.stage, score: c.score, threshold: c.threshold }));
  const pending = ((PLANNING[midId] && PLANNING[midId].candidates) || [])
    .map((c) => ({ kind: 'pending', id: c.id, name: c.name, domain: c.domain, definition: c.definition, rationale: c.rationale }));
  return { pending, pool, chartered, total: pending.length + pool.length + chartered.length };
}

/** 母项目「介入工作台」规划协作任务（派生）：把
 *    · 待拆解确认的中短期目标（PLANNING）→ kind:'plan'
 *    · 待联动复盘的中短期目标（REVIEW）→ kind:'review'
 *  汇聚成统一任务流，供母工作台介入工作台消费。owner / status 自 window.MOTHER_MID 富化。
 *  「边界拍板」类（越界待人工拍板）由 pages_b3_intervene.jsx 的 PIV_ITEMS 注入，不在此聚合。
 *  ⚠后端契约：换为后端「母项目待办协作队列」聚合接口（拆解待确认 + 复盘待处理）。
 *  @returns {{plan: Object[], review: Object[]}} */
function motherCollabTasks() {
  const mids = window.MOTHER_MID || [];
  const midOf = (id) => mids.find((m) => m.id === id) || {};
  const plan = Object.keys(PLANNING).map((id) => {
    const m = midOf(id); const pk = PLANNING[id];
    return { kind: 'plan', midId: id, title: pk.midTitle, owner: m.owner || '—', status: m.status || 'drafting', count: pk.candidates.length, decomposedAt: pk.decomposedAt };
  });
  const review = Object.keys(REVIEW).map((id) => {
    const m = midOf(id); const rk = REVIEW[id];
    return { kind: 'review', midId: id, title: rk.midTitle, owner: m.owner || '—', status: m.status || 'shown', rollup: rk.rollup, feeds: rk.feeds.length, triggers: (rk.syncImpacts || []).length, lastReviewed: rk.lastReviewed };
  });
  return { plan, review };
}

Object.assign(window, {
  PRE_DIMS, PLAN_THRESHOLD, PILLAR_META,
  PLANNING, REVIEW, MID_POOL, planningForMid, reviewForMid, motherCollabTasks, midDecomposed,
});
