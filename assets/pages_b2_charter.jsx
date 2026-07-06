/* ============================================================
   页面 2.3 · 自动立项（路由 charter）
   ------------------------------------------------------------
   作用：立项默认 AI 自动——备选池综合评分达 80 分门槛即自动立项、无人工卡点，
         立项成功直接写入目标层。立项阶段的成本为未实际发生的预估测算，不作为立项卡点；
         实际支出在外部财务系统执行，本系统不设大额成本闸门。

   【页面契约】
   ① 上游入口：备选池达门槛→本页（仅一个路由 charter，本页不再承载 cost-approval）。
   ② 下游：立项完成→写入目标层（目标树）；无任何跳向大额成本审批的出口。
   ③ 人审 interrupt：本系统人审闸门恒为 canon 钉死的 3 处（立项<80 / 审核第3轮卡点 / 意见池拍板），
      本页不引入第四处闸门。
   ④ 后端契约点：
      ⚠ 立项由 AI 接口生成 CharterDoc（GET /api/charter/{pid}）。
      ⚠ 大额成本审批本期不设，BE-04 gate_kind 不新增 cost_approval。
   ------------------------------------------------------------
   数据：CHARTER_PENDING/DONE/DOCS 均为 mock。

   @typedef {Object} CharterCost      立项阶段成本预估
     @property {{k:string,v:string,tag:string}[]} items 成本明细
     @property {string} total          合计预估
     @property {false}  gate           恒为 false——立项不设成本阈值卡点
     @property {string} gateNote       口径说明（实际支出在外部财务系统、本系统不设大额成本闸门）

   @typedef {Object} CharterDoc       一份完整立项表单（项目章程）
     @property {Object} meta           立项概要（portfolio/owner/mode/source/score/threshold/date）
     @property {string} background     立项背景与缘由
     @property {string} purpose        核心价值与目的
     @property {{goal:string,baseline:string,target:string,src:('internal'|'industry')}[]} objectives
     @property {string} startpoint     当前起点与主要阻碍
     @property {{in:string[],out:string[]}} scope 范围说明
     @property {string[]} deliverables 关键可交付成果
     @property {{phase:string,when:string,desc:string}[]} milestones
     @property {CharterCost} cost      资源与成本预估（gate 恒 false）
     @property {{role:string,who:string,icon:string}[]} stakeholders
     @property {string[]} assumptions  关键假设
     @property {string[]} constraints  主要约束
     @property {{risk:string,level:('高'|'中'|'低'),mitig:string}[]} risks
     @property {string[]} success      成功 / 验收标准
     @property {string[]} dependencies 依赖关系
     @property {string} aiNote         AI 立项结论与留痕
   ============================================================ */

/* ====== 2.3 · 自动立项 ====== */

/* 立项列表项（点击进入完整立项表单）。key 对应 CHARTER_DOCS 里的详细章程。
   status: ready 立项中 / chartered 已立项。 */
const CHARTER_PENDING = [
  { name: '智能客服自助引擎', id: 'PRJ-PENDING-0042', key: 'self', status: 'ready', from: 'CAND-0042', portfolio: '客户服务自助化', score: 88 },
  { name: '智能定价试验台', id: 'PRJ-PENDING-0043', key: 'pricing', status: 'ready', from: 'CAND-0051', portfolio: '增长与营销', score: 83 },
];

const CHARTER_DONE = [
  { name: '会员流失预警', id: 'PRJ-2026-0140', key: 'churn', status: 'chartered', from: 'CAND-0019', portfolio: '增长与营销', score: 85 },
];

/* 完整立项表单（项目章程）· 按业内通用立项标准结构化。
   结构：每个 docKey 对应一份章程，含 meta/background/purpose/objectives/scope/milestones/
   cost/stakeholders/risks/success/dependencies/aiNote 等字段，由 CharterDoc 逐节渲染。
   ⚠ mock 数据：真实开发由 AI 立项接口生成。 */
const CHARTER_DOCS = {
  sched: {
    meta: { portfolio: '履约与供应链', owner: '何沛', mode: 'AI 自治', source: 'CAND-0137', score: 90, threshold: 80, date: '2026-03-12' },
    background: '履约高峰期的订单分配与运力匹配长期依赖人工经验调度，时效波动大、异常处置滞后，履约成本与客户体验同时承压。战略主轴要求履约链路智能化、以实时数据驱动决策。本候选在备选池多维分析中综合评分 90，已达自动立项门槛，由 AI 自主发起立项。',
    purpose: '构建以实时数据驱动的智能履约调度中台，把订单分配、运力匹配与异常自愈沉淀为可自动执行、可验收的调度闭环，将人工经验调度升级为 AI 自治调度，在保障时效的同时压降单均履约成本。',
    objectives: [
      { goal: '平均履约时效', baseline: '6.5h', target: '≤ 4h', src: 'internal' },
      { goal: '调度时效', baseline: '当前基准', target: '提升 ≥ 30%', src: 'internal' },
      { goal: '异常调度自愈率', baseline: '—', target: '≥ 90%', src: 'industry' },
    ],
    startpoint: '已有订单、运力与路况基础数据，但实时路况未接入、调度规则散落在人工经验中；异常处置以人工兜底为主，缺乏可灰度、可回滚的统一调度框架。',
    scope: {
      in: ['订单分配与运力匹配的实时调度闭环', '接入实时路况等关键数据源', '异常调度的自动降级与自愈策略', '调度时效 / 自愈率实时看板'],
      out: ['运力资源的对外采购决策（仅输出建议）', '末端配送的人工现场操作', '跨区域价格与合规审查'],
    },
    deliverables: ['智能履约调度引擎（分配 + 匹配 + 自愈）', '实时路况等数据源接入与数据管道', '异常调度自动降级与自愈策略库', '履约时效 / 自愈率 / 成本实时看板'],
    milestones: [
      { phase: 'M1 · 数据接入与基线', when: '第 1–3 周', desc: '打通实时路况与运力数据，建立调度基线指标' },
      { phase: 'M2 · 调度引擎灰度', when: '第 4–8 周', desc: '分配 / 匹配策略小流量灰度，验证时效提升' },
      { phase: 'M3 · 异常自愈闭环', when: '第 9–13 周', desc: '上线自动降级与自愈策略，接入人工兜底' },
      { phase: 'M4 · 全量与调优', when: '第 14–16 周', desc: '全量放开并按时效 / 自愈率目标持续调优' },
    ],
    cost: {
      items: [
        { k: '实时调度算力扩容', v: '¥1,820,000', tag: '算力' },
        { k: '数据工程与接入人力（4 个月）', v: '¥640,000', tag: '人力' },
        { k: '第三方实时路况 API 授权', v: '¥182,000', tag: '采购' },
      ],
      total: '¥2,642,000', gate: false,
      gateNote: '该金额为 AI 立项阶段的预估测算、尚未实际发生，立项不设成本阈值卡点，由 AI 直接判定立项；实际算力 / 采购支出在外部财务系统执行、本系统不设大额成本闸门。',
    },
    stakeholders: [
      { role: '项目集负责人', who: '何沛 · 履约与供应链', icon: 'user' },
      { role: '立项发起', who: 'AI 自动立项', icon: 'bot' },
      { role: '协作 AI 员工', who: '调度 Agent、运力匹配 Agent、监控 Agent（6699.com）', icon: 'bot' },
      { role: '兜底人工', who: '履约调度值班团队', icon: 'users' },
    ],
    assumptions: ['实时路况等关键数据源可稳定接入', '高峰算力配额可按需弹性扩容'],
    constraints: ['不直接对外采购运力，仅输出调度建议', '受算力高峰配额与依赖服务可用性约束', '异常兜底须保留人工介入通道'],
    risks: [
      { risk: '实时数据源时延 / 缺失导致调度失准', level: '中', mitig: '数据缺失即降级到经验规则并告警，回流补数' },
      { risk: '调度策略灰度样本不足，时效提升不及预期', level: '中', mitig: '扩大灰度窗口、引入对照组分区放量' },
      { risk: '依赖服务抖动引发调用超时雪崩', level: '高', mitig: '排队降级 + 熔断保护，根因转人工核查' },
    ],
    success: ['平均履约时效 ≤ 4h 且稳定 4 周', '调度时效较基线提升 ≥ 30%', '异常调度自愈率 ≥ 90%'],
    dependencies: ['依赖实时路况 / 运力数据源接入', '依赖 6699.com 调度 / 监控类 AI 员工接口可用', '实际算力 / 采购支出在外部财务系统执行、本系统不承载付款'],
    aiNote: 'AI 综合战略契合度（A）、履约收益（A）与可行性（A-），备选池综合评分 90 ≥ 80 门槛，直接自动立项；预估成本属未实际发生的测算、不作为立项卡点。立项材料、事实数据与本结论已全部写入留痕，管理者可事后异步 review 或发起反馈。',
  },
  self: {
    meta: { portfolio: '客户服务自助化', owner: '苏婧', mode: 'AI 自治', source: 'CAND-0042', score: 88, threshold: 80, date: '2026-06-02' },
    background: '客户自助率长期低于行业基准，人工坐席成本随业务量同步攀升。本周战略主轴调整为「自助化优先」，要求服务类项目优先建设客户可自助完成的能力闭环。本候选在备选池多维分析中综合评分 88，已达自动立项门槛，由 AI 自主发起立项。',
    purpose: '把高频、标准化的咨询 / 查询 / 办理沉淀为客户可 7×24 自助完成的能力闭环，人工坐席退居复杂与情感场景，降低人工依赖、提升体验一致性。',
    objectives: [
      { goal: '客户自助完成率', baseline: '41%', target: '≥ 70%', src: 'internal' },
      { goal: '人工工单量', baseline: '当前基准', target: '同比下降 ≥ 30%', src: 'industry' },
      { goal: '平均自助办理时长', baseline: '—', target: '≤ 90 秒', src: 'internal' },
    ],
    startpoint: '现有对话与知识库 NLP 能力可复用约 70%，已有知识中枢但未打通办理类业务系统；自助入口分散、转人工率偏高。',
    scope: {
      in: ['咨询 / 查询 / 办理三类高频场景的自助闭环', '接入知识中枢与核心业务系统', '自助→人工的平滑兜底与上下文传递'],
      out: ['复杂投诉与情感安抚场景（仍由人工坐席）', '线下门店相关服务', '多语言自助能力（本期不含）'],
    },
    deliverables: ['多场景自助引擎（对话 + 表单 + 办理）', '知识中枢接入与自助知识卡片', '自助→人工无缝转接与上下文同步', '自助率 / 转人工率实时看板'],
    milestones: [
      { phase: 'M1 · 能力盘点与接入', when: '第 1–3 周', desc: '打通知识中枢与业务系统接口，明确可复用能力边界' },
      { phase: 'M2 · 咨询/查询自助上线', when: '第 4–7 周', desc: '高频咨询查询场景灰度上线，验证客户迁移率' },
      { phase: 'M3 · 办理类自助闭环', when: '第 8–12 周', desc: '退换货 / 办理类自助闭环，接入兜底转人工' },
      { phase: 'M4 · 全量与调优', when: '第 13–16 周', desc: '全量放开并按自助率目标持续调优' },
    ],
    cost: {
      items: [
        { k: '知识标注与冷启动人力（3 个月）', v: '¥720,000', tag: '人力' },
        { k: '对话 / 推理算力扩容', v: '¥240,000', tag: '算力' },
        { k: '第三方语义能力授权', v: '¥180,000', tag: '采购' },
      ],
      total: '¥1,140,000', gate: false,
      gateNote: '该金额为 AI 立项阶段的预估测算、尚未实际发生，立项不设成本阈值卡点，由 AI 直接判定立项；实际人力 / 采购支出在外部财务系统执行、本系统不设大额成本闸门。',
    },
    stakeholders: [
      { role: '项目集负责人', who: '苏婧 · 客户服务自助化', icon: 'user' },
      { role: '立项发起', who: 'AI 自动立项', icon: 'bot' },
      { role: '协作 AI 员工', who: '对话理解 Agent、知识库 Agent、内容生成 Agent（6699.com）', icon: 'bot' },
      { role: '兜底人工', who: '复杂 / 情感场景坐席团队', icon: 'users' },
    ],
    assumptions: ['客户对自助化的接受度在主要区域可达预期迁移率', '知识中枢数据质量满足自助问答要求'],
    constraints: ['不替代复杂投诉与情感场景的人工服务', '须复用现有能力、控制新增工程量', '受算力高峰配额约束'],
    risks: [
      { risk: '区域客户自助接受度差异，迁移率不及预期', level: '中', mitig: '分区域灰度，按迁移率梯度放量' },
      { risk: '办理类业务系统接口不稳定', level: '中', mitig: '先只读查询、再写办理；接口降级即兜底转人工' },
      { risk: '知识覆盖不足导致答非所问', level: '低', mitig: '低置信即转人工，并回流补充知识' },
    ],
    success: ['客户自助完成率 ≥ 70% 且稳定 4 周', '人工工单量同比下降 ≥ 30%', '自助满意度不低于人工基线'],
    dependencies: ['依赖「客服知识中枢重构」项目的知识底座', '依赖 6699.com 对话 / 知识类 AI 员工接口可用', '实际人力 / 采购支出在外部财务系统执行、本系统不承载付款'],
    aiNote: 'AI 综合战略契合度（A）、市场机会（A-）与预期收益（A-），备选池综合评分 88 ≥ 80 门槛，直接自动立项；预估成本属未实际发生的测算、不作为立项卡点。立项材料、事实数据与本结论已全部写入留痕，管理者可事后异步 review 或发起反馈。',
  },
  pricing: {
    meta: { portfolio: '增长与营销', owner: '林越', mode: 'AI 自治', source: 'CAND-0051', score: 83, threshold: 80, date: '2026-06-02' },
    background: '增长重心要求更弹性的定价能力，但当前定价调整依赖人工经验、缺乏可灰度验证的试验环境，迭代慢且风险不可控。该候选综合评分 83 达门槛，由 AI 自动立项。',
    purpose: '搭建可灰度、可回滚的智能定价试验台，支持策略并行试验与效果归因，向业务侧输出可解释的定价建议。',
    objectives: [
      { goal: '定价策略迭代周期', baseline: '约 3 周', target: '< 5 天', src: 'internal' },
      { goal: '策略命中率', baseline: '—', target: '提升 ≥ 20%', src: 'industry' },
    ],
    startpoint: '已有交易与转化数据，但无统一试验框架；定价变更缺少灰度与回滚机制。',
    scope: {
      in: ['灰度 / 回滚的定价试验框架', '策略并行试验与效果归因', '可解释定价建议输出'],
      out: ['最终定价决策权（仍在业务侧）', '跨区域价格合规审查'],
    },
    deliverables: ['定价试验台（灰度 + 回滚）', '效果归因看板', '可解释定价建议 API'],
    milestones: [
      { phase: 'M1 · 数据与框架', when: '第 1–4 周', desc: '打通交易数据，搭建试验框架' },
      { phase: 'M2 · 灰度试验', when: '第 5–8 周', desc: '小流量灰度与效果归因验证' },
      { phase: 'M3 · 建议输出', when: '第 9–12 周', desc: '输出可解释建议并接入业务侧' },
    ],
    cost: {
      items: [
        { k: '试验平台研发算力', v: '¥320,000', tag: '算力' },
        { k: '数据工程人力', v: '¥260,000', tag: '人力' },
      ],
      total: '¥580,000', gate: false,
      gateNote: '该金额为 AI 立项阶段的预估测算、尚未实际发生，立项不设成本阈值卡点，AI 直接完成立项；实际支出在外部财务系统执行、本系统不设大额成本闸门。',
    },
    stakeholders: [
      { role: '项目集负责人', who: '林越 · 增长与营销', icon: 'user' },
      { role: '立项发起', who: 'AI 自动立项', icon: 'bot' },
      { role: '协作 AI 员工', who: '数据接入 Agent、定价策略 Agent（6699.com）', icon: 'bot' },
    ],
    assumptions: ['历史交易数据足以支撑灰度归因', '业务侧愿意采用 AI 定价建议'],
    constraints: ['不直接对外改价，仅输出建议', '受合规与价格管控约束'],
    risks: [
      { risk: '灰度样本不足导致归因偏差', level: '中', mitig: '扩大灰度窗口、引入对照组' },
      { risk: '策略被业务侧弃用', level: '低', mitig: '强化可解释性与业务共建' },
    ],
    success: ['定价迭代周期 < 5 天', '灰度策略命中率提升 ≥ 20%'],
    dependencies: ['依赖交易 / 转化数据源', '依赖 6699.com 数据 / 策略类 AI 员工'],
    aiNote: 'AI 综合战略契合度与市场机会判定达门槛，自动立项；分析过程与结论已写入留痕。',
  },
  churn: {
    meta: { portfolio: '增长与营销', owner: '苏婧', mode: 'AI 自治', source: 'CAND-0019', score: 85, threshold: 80, date: '2026-05-20' },
    background: '高价值会员流失缺乏前置信号，挽回动作普遍滞后。该候选达门槛后由 AI 自动立项，现已写入目标层。',
    purpose: '基于行为与交易序列构建会员流失预警模型，输出风险分层与建议动作，把挽回从事后补救前移到事前干预。',
    objectives: [
      { goal: '流失识别提前量', baseline: '约 7 天', target: '≥ 30 天', src: 'internal' },
      { goal: '高价值会员留存率', baseline: '当前基准', target: '提升 ≥ 8%', src: 'industry' },
    ],
    startpoint: '已有会员行为与交易数据，缺乏统一的流失预警与触达闭环。',
    scope: {
      in: ['流失预警模型与风险分层', '建议动作与会员运营触达对接'],
      out: ['具体营销预算分配', '线下挽回动作'],
    },
    deliverables: ['会员流失预警模型', '风险分层与建议动作', '运营触达对接'],
    milestones: [
      { phase: 'M1 · 数据与建模', when: '第 1–4 周', desc: '特征工程与模型训练' },
      { phase: 'M2 · 触达对接', when: '第 5–8 周', desc: '接入会员运营并验证挽回率' },
    ],
    cost: {
      items: [
        { k: '建模算力', v: '¥180,000', tag: '算力' },
        { k: '数据标注', v: '¥120,000', tag: '人力' },
      ],
      total: '¥300,000', gate: false,
      gateNote: '该金额为立项阶段的预估测算、尚未实际发生，立项不设成本阈值卡点；实际支出在外部财务系统执行、本系统不设大额成本闸门。',
    },
    stakeholders: [
      { role: '项目集负责人', who: '苏婧 · 增长与营销', icon: 'user' },
      { role: '立项发起', who: 'AI 自动立项', icon: 'bot' },
      { role: '协作 AI 员工', who: '数据接入 Agent、风控运营 Agent（6699.com）', icon: 'bot' },
    ],
    assumptions: ['历史流失样本足以训练可用模型'],
    constraints: ['预警仅供运营参考，不自动执行挽回'],
    risks: [
      { risk: '模型误报导致对会员的打扰', level: '中', mitig: '设置置信阈值与触达频控' },
    ],
    success: ['流失识别提前量 ≥ 30 天', '高价值会员留存率提升 ≥ 8%'],
    dependencies: ['依赖会员行为 / 交易数据源'],
    aiNote: '已完成 AI 自动立项并写入目标层，立项留痕可在「规则与留痕」追溯。',
  },
};

const CD_COST_TAG = { '采购': { c: 'var(--info)', bg: 'var(--info-bg)' }, '人力': { c: '#7C5CD6', bg: '#F3EEFB' }, '算力': { c: 'var(--ai)', bg: 'var(--ai-soft)' } };
const CD_RISK_TONE = { '高': { c: 'var(--danger)', bg: 'var(--danger-bg)' }, '中': { c: 'var(--warning)', bg: 'var(--warning-bg)' }, '低': { c: 'var(--success)', bg: 'var(--success-bg)' } };

// CDSec：立项表单的「编号小节」容器（序号 + 图标 + 标题 + 内容）。
function CDSec({ no, title, icon, children }) {
  return (
    <section className="cd-sec">
      <div className="cd-sec-head">
        <span className="cd-sec-no mono">{no}</span>
        <Icon name={icon} size={15} color="var(--blue-primary)" />
        <span className="cd-sec-title">{title}</span>
      </div>
      <div className="cd-sec-body">{children}</div>
    </section>
  );
}

/* CharterDoc — 根据 docKey 渲染一份完整立项表单（15 个编号小节）。
   status='chartered' 时顶部横幅变为「已立项」态。数据取自 CHARTER_DOCS[docKey]。 */
function CharterDoc({ docKey, status }) {
  const d = CHARTER_DOCS[docKey];
  if (!d) return null;
  const chartered = status === 'chartered';
  const met = d.meta.score >= d.meta.threshold;
  return (
    <div className="cd-doc">
      <div className={`cd-banner${chartered ? ' is-done' : ''}`}>
        <Icon name={chartered ? 'circle-check' : 'sparkles'} size={15} color={chartered ? 'var(--success)' : 'var(--ai)'} />
        <span>{chartered
          ? '本项目已由 AI 自动立项并写入目标层，以下为存档于履历留痕的完整立项表单（项目章程）。'
          : '以下为 AI 在立项分析阶段自动生成的完整立项表单（项目章程）：备选池综合评分达 80 分即自动触发立项、无需人工审批；表单已完整归档于履历留痕，可随时查看与调整。'}</span>
      </div>

      <CDSec no="01" title="立项概要" icon="file-badge">
        <div className="cd-meta-grid">
          <div className="cd-meta-item"><span className="cd-meta-k">所属项目集</span><span className="cd-meta-v">{d.meta.portfolio}</span></div>
          <div className="cd-meta-item"><span className="cd-meta-k">项目集负责人</span><span className="cd-meta-v">{d.meta.owner}</span></div>
          <div className="cd-meta-item"><span className="cd-meta-k">来源候选</span><span className="cd-meta-v mono">{d.meta.source}</span></div>
          <div className="cd-meta-item"><span className="cd-meta-k">综合评分 / 门槛</span><span className="cd-meta-v"><b style={{ color: met ? 'var(--success)' : 'var(--text-900)' }}>{d.meta.score}</b> / {d.meta.threshold}</span></div>
          <div className="cd-meta-item"><span className="cd-meta-k">运行模式</span><span className="cd-meta-v">{d.meta.mode}</span></div>
          <div className="cd-meta-item"><span className="cd-meta-k">立项日期</span><span className="cd-meta-v mono">{d.meta.date}</span></div>
        </div>
      </CDSec>

      <CDSec no="02" title="立项背景与缘由" icon="bookmark">
        <p className="cd-para">{d.background}</p>
      </CDSec>

      <CDSec no="03" title="核心价值与目的" icon="gem">
        <p className="cd-para">{d.purpose}</p>
      </CDSec>

      <CDSec no="04" title="项目目标与衡量指标" icon="target">
        <div className="cd-obj-head"><span>目标项</span><span>当前基线</span><span>目标值</span></div>
        {d.objectives.map((o, i) => (
          <div className="cd-obj" key={i}>
            <span className="cd-obj-name">{o.goal}</span>
            <span className="cd-obj-base mono">{o.baseline}</span>
            <span className="cd-obj-target mono">{o.target}</span>
            <span className="src-chip" data-t={o.src} title={o.src === 'industry' ? '行业预估' : '内部数据'}>
              <Icon name={o.src === 'industry' ? 'globe' : 'database'} size={10} color={o.src === 'industry' ? 'var(--info)' : 'var(--text-500)'} />
              {o.src === 'industry' ? '行业预估' : '内部数据'}
            </span>
          </div>
        ))}
      </CDSec>

      <CDSec no="05" title="当前起点与主要阻碍" icon="map-pin">
        <p className="cd-para">{d.startpoint}</p>
      </CDSec>

      <CDSec no="06" title="范围说明" icon="scan-line">
        <div className="cd-scope">
          <div className="cd-scope-col is-in">
            <div className="cd-scope-lab"><Icon name="check" size={13} color="var(--success)" />范围内</div>
            {d.scope.in.map((s, i) => <div className="cd-scope-li" key={i}>{s}</div>)}
          </div>
          <div className="cd-scope-col is-out">
            <div className="cd-scope-lab"><Icon name="x" size={13} color="var(--text-400)" />范围外</div>
            {d.scope.out.map((s, i) => <div className="cd-scope-li" key={i}>{s}</div>)}
          </div>
        </div>
      </CDSec>

      <CDSec no="07" title="关键可交付成果" icon="package">
        <div className="cd-list">
          {d.deliverables.map((s, i) => <div className="cd-li" key={i}><Icon name="check-circle-2" size={14} color="var(--blue-primary)" /><span>{s}</span></div>)}
        </div>
      </CDSec>

      <CDSec no="08" title="里程碑与时间计划" icon="flag">
        <div className="cd-mile">
          {d.milestones.map((m, i) => (
            <div className="cd-mile-row" key={i}>
              <span className="cd-mile-dot" />
              <div className="cd-mile-main">
                <div className="cd-mile-top"><span className="cd-mile-phase">{m.phase}</span><span className="cd-mile-when mono">{m.when}</span></div>
                <div className="cd-mile-desc">{m.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </CDSec>

      <CDSec no="09" title="资源与成本预估" icon="wallet">
        <div className="cd-cost">
          {d.cost.items.map((c, i) => (
            <div className="cd-cost-row" key={i}>
              <span className="cd-cost-tag" style={{ color: CD_COST_TAG[c.tag].c, background: CD_COST_TAG[c.tag].bg }}>{c.tag}</span>
              <span className="cd-cost-k">{c.k}</span>
              <span className="cd-cost-v mono">{c.v}</span>
            </div>
          ))}
          <div className="cd-cost-row is-total">
            <span className="cd-cost-k">合计预估</span>
            <span className="cd-cost-v mono">{d.cost.total}</span>
          </div>
        </div>
        <div className={`cd-gate${d.cost.gate ? ' is-on' : ''}`}>
          <Icon name={d.cost.gate ? 'flag' : 'circle-check'} size={13} color={d.cost.gate ? 'var(--danger)' : 'var(--success)'} />
          <span>{d.cost.gateNote}</span>
        </div>
      </CDSec>

      <CDSec no="10" title="关键干系人与职责" icon="users">
        <div className="cd-stake">
          {d.stakeholders.map((s, i) => (
            <div className="cd-stake-row" key={i}>
              <span className="cd-stake-ico"><Icon name={s.icon} size={14} color="var(--blue-primary)" /></span>
              <span className="cd-stake-role">{s.role}</span>
              <span className="cd-stake-who">{s.who}</span>
            </div>
          ))}
        </div>
      </CDSec>

      <CDSec no="11" title="假设与约束" icon="ruler">
        <div className="cd-ac">
          <div className="cd-ac-col">
            <div className="cd-ac-lab">关键假设</div>
            {d.assumptions.map((s, i) => <div className="cd-li" key={i}><Icon name="dot" size={14} color="var(--text-400)" /><span>{s}</span></div>)}
          </div>
          <div className="cd-ac-col">
            <div className="cd-ac-lab">主要约束</div>
            {d.constraints.map((s, i) => <div className="cd-li" key={i}><Icon name="dot" size={14} color="var(--text-400)" /><span>{s}</span></div>)}
          </div>
        </div>
      </CDSec>

      <CDSec no="12" title="风险与应对" icon="shield-alert">
        {d.risks.map((r, i) => (
          <div className="cd-risk" key={i}>
            <span className="cd-risk-lvl" style={{ color: CD_RISK_TONE[r.level].c, background: CD_RISK_TONE[r.level].bg }}>{r.level}风险</span>
            <div className="cd-risk-main">
              <div className="cd-risk-txt">{r.risk}</div>
              <div className="cd-risk-mitig"><Icon name="shield-check" size={12} color="var(--success)" />{r.mitig}</div>
            </div>
          </div>
        ))}
      </CDSec>

      <CDSec no="13" title="成功 / 验收标准" icon="circle-check">
        <div className="cd-list">
          {d.success.map((s, i) => <div className="cd-li" key={i}><Icon name="check-circle-2" size={14} color="var(--success)" /><span>{s}</span></div>)}
        </div>
      </CDSec>

      <CDSec no="14" title="依赖关系" icon="git-fork">
        <div className="cd-list">
          {d.dependencies.map((s, i) => <div className="cd-li" key={i}><Icon name="link" size={13} color="var(--text-400)" /><span>{s}</span></div>)}
        </div>
      </CDSec>

      <CDSec no="15" title="AI 立项结论与留痕" icon="sparkles">
        <div className="cd-ai-note"><Icon name="sparkles" size={14} color="var(--ai)" /><p>{d.aiNote}</p></div>
      </CDSec>
    </div>
  );
}

/* Charter — 自动立项页主体。
   状态：loading 加载；tab 立项中/已立项；items 立项中列表；done 已立项；active 当前查看的表单。
   核心交互：「无卡点」自动立项 — 加载完成后的 useEffect 错峰把「立项中」逐个移入「已立项」
     并弹 Toast。charterNow 为手动立即立项。⚠ setTimeout 为演示，真实开发由后端驱动。 */
function Charter() {
  const [loading, setLoading] = React.useState(true);
  const [tab, setTab] = React.useState('pending');
  const [items, setItems] = React.useState(CHARTER_PENDING);
  const [done, setDone] = React.useState(CHARTER_DONE);
  const [active, setActive] = React.useState(null);
  const [toast, setToast] = React.useState(null);

  React.useEffect(() => {
    const t = setTimeout(() => setLoading(false), 1000);
    return () => clearTimeout(t);
  }, []);

  /* 无卡点：达门槛后 AI 自动把「立项中」项目逐个完成立项并写入目标层 */
  React.useEffect(() => {
    if (loading) return;
    const timers = [];
    CHARTER_PENDING.forEach((item, idx) => {
      timers.push(setTimeout(() => {
        setItems(prev => prev.filter(i => i.id !== item.id));
        const newId = item.id.replace('PRJ-PENDING-', 'PRJ-2026-01');
        setDone(prev => prev.some(d => d.id === newId) ? prev : [{ ...item, id: newId, status: 'chartered' }, ...prev]);
        setToast({ msg: `「${item.name}」AI 自动立项完成 · 已写入目标层`, action: '进入目标树' });
      }, 1500 + idx * 1700));
    });
    return () => timers.forEach(clearTimeout);
  }, [loading]);

  const charterNow = (item) => {
    setItems(prev => prev.filter(i => i.id !== item.id));
    const newId = item.id.replace('PRJ-PENDING-', 'PRJ-2026-01');
    const moved = { ...item, id: newId, status: 'chartered' };
    setDone(prev => [moved, ...prev]);
    setActive(null);
    setToast({ msg: `「${item.name}」AI 自动立项完成 · 已写入目标层`, action: '进入目标树' });
    setTab('chartered');
  };

  const list = tab === 'pending' ? items : done;

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: '管理工作台' }, { label: '自动立项' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="clipboard-check" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">自动立项</h1>
          </div>
        </div>
        <div className="page-head-right">
          <FeedbackEntry
            context={{ scene: '自动立项', did: `当前有 ${items.length} 个达门槛的备选项目，AI 正自动发起并完成立项，并把完整立项表单写入目标层`, ask: '某个项目的立项判断或立项表单内容' }}
            onClick={() => setToast({ msg: '异步反馈入口已打开（演示）' })} />
        </div>
      </div>

      <div className="ch-tabs">
        <button className="ch-tab" data-on={tab === 'pending'} onClick={() => setTab('pending')}>
          <Icon name="loader" size={15} color={tab === 'pending' ? 'var(--text-900)' : 'var(--text-500)'} />立项中<span className="ch-tab-n">{items.length}</span>
        </button>
        <button className="ch-tab" data-on={tab === 'chartered'} onClick={() => setTab('chartered')}>
          <Icon name="circle-check" size={15} color={tab === 'chartered' ? 'var(--text-900)' : 'var(--text-500)'} />已立项<span className="ch-tab-n">{done.length}</span>
        </button>
      </div>

      {loading ? (
        <div className="ch-rows">{[0,1].map(i => <ChSkel key={i} />)}</div>
      ) : list.length === 0 ? (
        <Card><EmptyState glyph={tab === 'pending' ? 'clipboard-list' : 'package-check'} title={tab === 'pending' ? '暂无立项中的项目' : '尚无已立项项目'} desc={tab === 'pending' ? '备选池中综合评分达 80 分的项目会自动立项并直接写入目标层，无需人工卡点。' : '完成立项的项目将出现在此，并已写入目标层。'} /></Card>
      ) : (
        <div className="ch-rows">
          {list.map(item => {
            const chartered = item.status === 'chartered';
            return (
              <button className="ch-row" key={item.id} onClick={() => setActive(item)}>
                <span className="ch-row-ico"><Icon name="clipboard-check" size={18} color="var(--blue-primary)" /></span>
                <div className="ch-row-main">
                  <div className="ch-row-name">{item.name}</div>
                  <div className="ch-row-meta"><span className="mono">{item.id}</span> · {item.portfolio} · 源自 {item.from}</div>
                </div>
                <span className="ch-row-score">综合评分 <b className="mono">{item.score}</b></span>
                <span className="ch-row-status" data-done={chartered}>
                  <Icon name={chartered ? 'circle-check' : 'loader'} size={12} color={chartered ? 'var(--success)' : 'var(--ai)'} />
                  {chartered ? '已立项' : '立项中 · 自动写入目标层'}
                </span>
                <Icon name="chevron-right" size={16} color="var(--text-400)" />
              </button>
            );
          })}
        </div>
      )}

      <Drawer
        open={!!active}
        onClose={() => setActive(null)}
        width={760}
        icon={active ? { name: 'clipboard-check' } : null}
        title={active ? active.name : ''}
        sub={active ? `${active.id} · ${active.portfolio} · 立项表单` : ''}
        headRight={active && (
          <FeedbackEntry label="反馈"
            context={{ scene: '自动立项 · 立项表单', did: `当前查看「${active.name}」的完整立项表单（背景、目标、范围、里程碑、成本、风险等）`, ask: '立项表单中的某一项（如目标、范围、成本或风险判断）' }}
            onClick={() => {}} />
        )}
      >
        {active && <CharterDoc docKey={active.key} status={active.status} />}
      </Drawer>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function ChSkel() {
  return (
    <div className="ch-row" style={{ cursor: 'default' }}>
      <Skel w={36} h={36} r={8} />
      <div style={{ flex: 1 }}><Skel w={180} h={15} /><Skel w={240} h={12} style={{ marginTop: 8 }} /></div>
      <Skel w={90} h={14} />
      <Skel w={96} h={22} r={999} />
    </div>
  );
}

Object.assign(window, { Charter, CharterDoc, CDSec, CHARTER_DOCS });
