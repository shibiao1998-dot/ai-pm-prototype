/* ============================================================
   项目主页 · 模块数据源（pages_home_data.jsx）
   ------------------------------------------------------------
   作用：项目主页六大模块的全部 mock 数据。纯数据文件，渲染在 pages_home_modules.jsx。
   ⚠ 真实开发：HOME_* / MID_VERSIONS 等均需换为后端目标/计划接口，版本工具函数可保留。

   核心：四层目标体系（与「目标树」同源，保持全局一致；已无「周计划」层）：
     理想化状态 HOME_IDEAL → 中短期目标 HOME_MID → 阶段结项目标 HOME_PHASE
        → 执行事务 tasks。上下层通过 up（承接上级）/ down（拆解下级）互相引用 id。
   版本维度（去季度化）：中短期大版本 = 标准 90 天（1.0/2.0/3.0，立项日顺推）；
     其下阶段小版本 = 标准 30 天（1.1/1.2/1.3，周期内顺推），不对齐自然月/季度。
   领域：智能履约调度中台。
   ============================================================ */

/* ---------- 目标集版本（中短期 / 阶段结项 共用的版本维度） ----------
   current: true 标记当前生效版本。 */
const GS_VERSIONS = [
  { id: 'v2.3', period: '2026-05-14 ~ 2026-08-11', stage: '执行中', current: true },
  { id: 'v2.2', period: '2026-03-20 ~ 2026-05-13', stage: '已结项' },
  { id: 'v2.1', period: '2026-01-08 ~ 2026-03-19', stage: '已结项' },
];

/* ============================================================
   模块一 · 理想化状态（新增「进度」）
   ============================================================ */
const HOME_IDEAL = {
  cats: ['全部', '调度智能化', '时效', '成本', '体验', '可复用'],
  items: [
    { id: 'idl-1', cat: '调度智能化', imp: 5, prog: 72,
      text: '履约调度全面智能化，规则清晰的派单与改派由系统自动完成，人工仅处理异常与例外。',
      def: '调度域全链路由系统自驱：常规派单、改派、合流等动作 100% 自动执行，人工保留对超阈值异常的最终裁量。' },
    { id: 'idl-2', cat: '时效', imp: 5, prog: 64,
      text: '区域履约端到端时效稳定 < 4h，高峰时段不劣化。',
      def: '以区域为单位，端到端履约时效稳定低于 4 小时；大促 / 极端天气等高峰时段波动不超过基线的 10%。' },
    { id: 'idl-3', cat: '成本', imp: 5, prog: 58,
      text: '单均调度成本较立项基线下降 ≥ 15%，且不以牺牲时效为代价。',
      def: '在时效达标前提下，通过弹性算力与路径优化，将单均调度成本较立项基线下降 15% 以上。' },
    { id: 'idl-4', cat: '调度智能化', imp: 5, prog: 80,
      text: '异常调度具备自动检测与自愈能力，自愈率 ≥ 90%。',
      def: '对超时、失败、资源抖动等异常具备自动识别与自愈闭环，自愈率稳定不低于 90%，显著降低人工兜底。' },
    { id: 'idl-5', cat: '体验', imp: 4, prog: 50,
      text: '一线履约人员接收更合理的调度指令与路径，无效折返显著减少。',
      def: '调度指令兼顾路况、负载与人效，路径合理性可解释；一线无效折返率较基线下降 30%。' },
    { id: 'idl-6', cat: '可复用', imp: 4, prog: 42,
      text: '沉淀可复用的智能调度中台能力，可低成本外溢至同类履约业务。',
      def: '调度算法、异常自愈、归因分析等能力以中台形态沉淀，新业务接入周期从月级缩短至周级。' },
    { id: 'idl-7', cat: '体验', imp: 3, prog: 35,
      text: '运营负责人可在一屏内掌握时效曲线、成本曲线与风险暴露。',
      def: '为运营负责人提供统一看板，时效 / 成本 / 风险三条核心曲线实时可读，异常自动暴露并归因。' },
  ],
};

/* ============================================================
   模块二 · 目标用户（名称 / 定义 / 特征属性 / 市场 / 典型场景）
   @typedef {Object} HomeUser
     @property {string} id @property {string} name @property {string} role @property {string} def
     @property {{k:string,v:string}[]} traits  特征属性
     @property {string} market  目标用户市场
     @property {string[]} scenarios  典型用户场景（可多个，UI 走轮播切换）
   ============================================================ */
const HOME_USERS = [
  { id: 'usr-1', name: '区域履约调度团队', role: '主要执行者 → 审核者',
    def: '从手工派单逐步转为「审核 AI 决策 + 处置例外」的角色，希望调度准确、异常可控、操作省心。',
    traits: [
      { k: '职责转变', v: '由「人盯人派单」转为审核 AI 改派建议，仅对超阈值异常人工介入。' },
      { k: '关注点',   v: '改派建议是否可信、异常是否被及时暴露、操作是否足够轻。' },
      { k: '能力诉求', v: '希望系统给出可解释的调度理由，减少凭经验反复确认的负担。' },
    ],
    market: '12 个区域履约中心 · 约 240 名调度员',
    scenarios: [
      '调度员小李在异常看板上确认 AI 给出的改派建议，仅在金额 / 时效超阈值时人工介入并留痕。',
      '高峰时段多笔订单运力冲突，小李一屏对比 AI 的两套取舍方案，选定后系统自动执行并记录依据。',
      '某承运商连续超时触发预警，小李查看 AI 归因后将其临时降权，调整随即生效。',
    ] },
  { id: 'usr-2', name: '履约运营负责人', role: '监管 / 决策者',
    def: '关注区域时效达成与成本曲线，追求全局可视、风险早暴露、决策有据可依。',
    traits: [
      { k: '全局意识', v: '需纵观各区域时效 / 成本 / 风险，掌握项目整体健康度。' },
      { k: '追求时效', v: '希望异常与劣化在影响扩大前被自动暴露并给出处置建议。' },
      { k: '信息对等', v: '向上汇报进展与成果，向下同步目标与节奏，保障信息一致。' },
    ],
    market: '区域运营负责人 8 名 · 履约 BU 管理者',
    scenarios: [
      '运营负责人在项目主页一屏掌握当周时效曲线，发现某区域劣化后直接下钻至卡点处置。',
      '月度复盘时调取各区域成本曲线与达成度，定位偏差区域并向团队同步下一步目标。',
    ] },
  { id: 'usr-3', name: '一线履约人员', role: '指令接收者',
    def: '接收调度指令并完成履约，希望路径合理、改派不频繁、说明清楚。',
    traits: [
      { k: '路径合理', v: '希望调度兼顾路况与负载，减少无效折返与临时改派。' },
      { k: '理解成本', v: '指令需附简明理由，便于一线快速理解与执行。' },
    ],
    market: '一线履约人员约 3,800 名（含外部协力）',
    scenarios: [
      '骑手在 App 上收到带路况说明的调度指令，按推荐路径完成履约，异常一键上报。',
      '遇到封路骑手一键上报，AI 即时重算路径并下发新指令，无需等待人工改派。',
    ] },
  { id: 'usr-4', name: '调度算法 / 风控 AI 员工', role: 'AI 执行者',
    def: '承担派单、改派、异常检测与自愈的 AI 角色，需要清晰的目标、规则与可消费的数据。',
    traits: [
      { k: '目标清晰', v: '需要明确的时效 / 成本约束与优先级，作为决策依据。' },
      { k: '数据可用', v: '依赖实时路况、负载、历史归因等数据，要求口径统一、时延可控。' },
    ],
    market: '在岗 AI 员工 5 名 · 覆盖调度 / 验收 / 风控域',
    scenarios: [
      '调度算法 Agent 读取实时路况与负载，自动生成改派方案并提交审核，验收 Agent 自动归因效果。',
      '风控 Agent 监测到超时率突破阈值，自动降级保护并把根因核查升级为人工介入事项。',
    ] },
];

/* ============================================================
   模块三 · 核心价值（干系人 / 优先级 / 实现价值 / 实现方式）
   ============================================================ */
const HOME_VALUE = {
  reviewer: { name: '何沛', uid: '261995', reviewAt: '2026-06-03', updateAt: '2026-06-03' },
  items: [
    { id: 'val-1', who: '履约 BU / 管理 AI 化母项目', priority: 5,
      value: '更坚决地推动履约调度从「人驱动」转向「系统自驱」，让 AI 从辅助工具升级为日常调度推进的主力。',
      method: '让 AI 参与机会发现、目标拆解、改派决策、进度跟进、验收提醒与风险预警，人负责方向判断与关键拍板。' },
    { id: 'val-2', who: '公司决策层（DJ / 分管 VP / 项目集负责人）', priority: 5,
      value: '提升履约关键决策的质量与准确性，减少因信息不全、经验依赖、目标不清导致的决策失误。',
      method: '集中沉淀目标、计划、会议结论、执行进展、验收结果与历史经验，AI 在决策前自动整理背景、指出问题、给出建议。' },
    { id: 'val-3', who: '履约运营负责人 / 调度审计人员', priority: 5,
      value: '建立一套 AI 可直接使用的项目资料基础，减少到处找资料、反复问人、信息不一致带来的时间浪费。',
      method: '集中保存目标、计划、任务、验收、预算、审计与管理规则，并保持及时更新，让 AI 与管理者基于同一套信息工作。' },
    { id: 'val-4', who: '区域履约团队 / 一线履约人员', priority: 4,
      value: '把调度从「人盯人」升级为「系统自驱」，释放调度人力，让一线接收更合理的指令与路径。',
      method: 'AI 承担常规派单与改派，调度员转为审核与例外处置，一线获得带可解释理由的调度指令。' },
  ],
};

/* ============================================================
   模块四 · 中短期目标（新增版本 + 每版本进度 + 时间周期）
   ============================================================ */
/* 版本周期规则（#口径调整：去季度化）：
   · 中短期目标大版本（1.0/2.0/3.0）：不对齐自然季度，统一为【标准 90 天】——
     起点 = 立项日（本项目 2026-05-14），终点 = 起点顺推 90 天；下一版本紧接上一版本结束日开始。
   · 阶段结项目标小版本（1.1/1.2/1.3）：不对齐自然月，统一为【标准 30 天】——
     在所属 90 天周期内顺推切分，一个 90 天周期 = 3 个 30 天阶段版本。
   · 不存在 Q1/Q2 等季度概念；cycle 字段是面向用户的周期标签（如「90 天周期 · 第 1 期」）。
   ⚠后端契约：版本起止由服务端按立项日 + 90/30 天规则生成下发，前端不自行推算。 */
const MID_VERSIONS = [
  { id: '1.0', cycle: '90 天周期 · 第 1 期', range: '2026-05-14 ~ 2026-08-11', tag: '立项首期 · 进行中', current: true,
    step: [
      { k: '目标审核通过', date: '2026-05-14', state: 'done' },
      { k: '目标执行中', date: '进行中', state: 'cur' },
      { k: '验收', date: '2026-08-11', state: 'todo' },
    ],
    months: [
      /* 30 天阶段版本：起点 = 周期起点 05-14，逐版顺推 30 天（不对齐自然月） */
      { id: '1.1', label: '30 天 · 第 1 段', range: '2026-05-14 ~ 2026-06-12',
        step: [
          { k: '目标审核通过', date: '2026-05-14', state: 'done' },
          { k: '目标执行中', date: '进行中', state: 'cur' },
          { k: '验收', date: '2026-06-12', state: 'todo' },
        ] },
      { id: '1.2', label: '30 天 · 第 2 段', range: '2026-06-13 ~ 2026-07-12',
        step: [
          { k: '目标审核通过', date: '2026-06-13', state: 'todo' },
          { k: '目标执行中', date: '2026-06-13 起', state: 'todo' },
          { k: '验收', date: '2026-07-12', state: 'todo' },
        ] },
      { id: '1.3', label: '30 天 · 第 3 段', range: '2026-07-13 ~ 2026-08-11',
        step: [
          { k: '目标审核通过', date: '2026-07-13', state: 'todo' },
          { k: '目标执行中', date: '2026-07-13 起', state: 'todo' },
          { k: '验收', date: '2026-08-11', state: 'todo' },
        ] },
    ] },
  { id: '2.0', cycle: '90 天周期 · 第 2 期', range: '2026-08-12 ~ 2026-11-09', tag: '规划中',
    step: [
      { k: '目标审核通过', date: '待审核', state: 'todo' },
      { k: '目标执行中', date: '2026-08-12 起', state: 'todo' },
      { k: '验收', date: '2026-11-09', state: 'todo' },
    ],
    months: [
      { id: '2.1', label: '30 天 · 第 1 段', range: '2026-08-12 ~ 2026-09-10',
        step: [{ k: '目标审核通过', date: '待审核', state: 'todo' }, { k: '目标执行中', date: '2026-08-12 起', state: 'todo' }, { k: '验收', date: '2026-09-10', state: 'todo' }] },
      { id: '2.2', label: '30 天 · 第 2 段', range: '2026-09-11 ~ 2026-10-10',
        step: [{ k: '目标审核通过', date: '待审核', state: 'todo' }, { k: '目标执行中', date: '2026-09-11 起', state: 'todo' }, { k: '验收', date: '2026-10-10', state: 'todo' }] },
      { id: '2.3', label: '30 天 · 第 3 段', range: '2026-10-11 ~ 2026-11-09',
        step: [{ k: '目标审核通过', date: '待审核', state: 'todo' }, { k: '目标执行中', date: '2026-10-11 起', state: 'todo' }, { k: '验收', date: '2026-11-09', state: 'todo' }] },
    ] },
  { id: '3.0', cycle: '90 天周期 · 第 3 期', range: '2026-11-10 ~ 2027-02-07', tag: '规划中',
    step: [
      { k: '目标审核通过', date: '待审核', state: 'todo' },
      { k: '目标执行中', date: '2026-11-10 起', state: 'todo' },
      { k: '验收', date: '2027-02-07', state: 'todo' },
    ],
    months: [
      { id: '3.1', label: '30 天 · 第 1 段', range: '2026-11-10 ~ 2026-12-09',
        step: [{ k: '目标审核通过', date: '待审核', state: 'todo' }, { k: '目标执行中', date: '2026-11-10 起', state: 'todo' }, { k: '验收', date: '2026-12-09', state: 'todo' }] },
      { id: '3.2', label: '30 天 · 第 2 段', range: '2026-12-10 ~ 2027-01-08',
        step: [{ k: '目标审核通过', date: '待审核', state: 'todo' }, { k: '目标执行中', date: '2026-12-10 起', state: 'todo' }, { k: '验收', date: '2027-01-08', state: 'todo' }] },
      { id: '3.3', label: '30 天 · 第 3 段', range: '2027-01-09 ~ 2027-02-07',
        step: [{ k: '目标审核通过', date: '待审核', state: 'todo' }, { k: '目标执行中', date: '2027-01-09 起', state: 'todo' }, { k: '验收', date: '2027-02-07', state: 'todo' }] },
    ] },
];
/* 版本工具：90 天周期 → 30 天阶段版本 的动态联动查询（主页「版本切换器」靠它联动两级下拉）。
   MONTHS_OF(周期id) 取该周期下的 30 天版本；MONTH_OF(版本id) 跨周期查询。
   （函数名沿用 MONTHS_OF/MONTH_OF 避免全站改名；语义已是 30 天版本，与自然月无关。） */
const MONTHS_OF = (qid) => (MID_VERSIONS.find(v => v.id === qid) || MID_VERSIONS[0]).months;
const MONTH_OF = (mid) => { for (const q of MID_VERSIONS) { const m = q.months.find(x => x.id === mid); if (m) return m; } return null; };
const HOME_MID = {
  byVer: {
    '1.0': [
      { id: 'mid-a', title: '调度时效提升 30%', imp: 5, owner: '何沛', prog: 78, worth: true,
        def: '本 90 天周期将区域履约平均时效较立项基线提升 30%，对应理想化状态的「时效优」分支。',
        up: { level: 'ideal', title: '区域履约时效稳定 < 4h' },
        down: [{ level: 'phase', id: 'phase-a1', title: '履约时效 < 4h' }, { level: 'phase', id: 'phase-a2', title: '异常调度自愈率 ≥ 90%' }] },
      { id: 'mid-b', title: '单均调度成本下降 15%', imp: 5, owner: '张威虎', prog: 66, worth: true,
        def: '在保障时效的前提下，将单均调度成本较立项基线下降 ≥ 15%，对应理想化状态的「成本优」分支。',
        up: { level: 'ideal', title: '单均调度成本较立项基线下降 ≥ 15%' },
        down: [{ level: 'phase', id: 'phase-b1', title: '算力成本优化' }] },
      { id: 'mid-c', title: '建立目标—事务自动联动，进度自动沉淀', imp: 5, owner: '张威虎', prog: 72, worth: true,
        def: '通过事务自动回写目标进度，建立子目标与母目标的继承关系，让母项目及时了解目标实现是否存在风险。',
        up: { level: 'ideal', title: '履约调度全面智能化' },
        down: [{ level: 'phase', id: 'phase-c1', title: '目标—事务联动机制上线' }] },
      { id: 'mid-d', title: '异常调度自愈能力规模化', imp: 4, owner: '黄世彪', prog: 46, worth: false,
        def: '将异常自愈从单点能力扩展到全区域，自愈率稳定 ≥ 90%，降低人工兜底比例。',
        up: { level: 'ideal', title: '异常调度具备自愈能力，自愈率 ≥ 90%' },
        down: [{ level: 'phase', id: 'phase-a2', title: '异常调度自愈率 ≥ 90%' }] },
    ],
    '2.0': [
      { id: 'mid-e', title: '调度中台能力沉淀与外溢', imp: 4, owner: '何沛', prog: 0, worth: true,
        def: '第 2 周期规划：将调度算法、异常自愈、归因分析沉淀为可复用中台能力，支持同类履约业务低成本接入。',
        up: { level: 'ideal', title: '沉淀可复用的智能调度中台能力' }, down: [] },
      { id: 'mid-f', title: '全域异常自愈率稳定 ≥ 95%', imp: 5, owner: '黄世彪', prog: 0, worth: true,
        def: '第 2 周期规划：在 v1.0 自愈能力规模化基础上，将全域异常自愈率进一步稳定到 95% 以上。',
        up: { level: 'ideal', title: '异常调度具备自愈能力，自愈率 ≥ 90%' }, down: [] },
      { id: 'mid-g', title: '运营一屏掌握时效 / 成本 / 风险', imp: 4, owner: '何沛', prog: 0, worth: false,
        def: '第 2 周期规划：为运营负责人提供统一看板，三条核心曲线实时可读、异常自动暴露并归因。',
        up: { level: 'ideal', title: '运营负责人可在一屏内掌握时效曲线、成本曲线与风险暴露' }, down: [] },
    ],
    '3.0': [
      { id: 'mid-h', title: '调度中台对外业务试点接入', imp: 4, owner: '何沛', prog: 0, worth: true,
        def: '第 3 周期规划：选取 1~2 个同类履约业务，验证调度中台对外输出，接入周期压缩至周级。',
        up: { level: 'ideal', title: '沉淀可复用的智能调度中台能力' }, down: [] },
      { id: 'mid-i', title: '年度单均成本目标收口', imp: 5, owner: '张威虎', prog: 0, worth: true,
        def: '第 3 周期规划：收口全年单均调度成本目标，较立项基线累计下降 ≥ 18%。',
        up: { level: 'ideal', title: '单均调度成本较立项基线下降 ≥ 15%' }, down: [] },
    ],
  },
};

/* ============================================================
   模块五 · 阶段结项目标（时间周期 + 步骤 + 来源中短期版本）
   ============================================================ */
const HOME_PHASE = {
  byVer: {
    '1.1': {
      statusTabs: [{ k: '全部', n: 3 }, { k: '通过验收', n: 0 }, { k: '执行中', n: 2 }, { k: '卡点', n: 1 }, { k: '未验收', n: 3 }],
      items: [
        { id: 'phase-a1', imp: 5, owner: '黄世彪', prog: 64, status: 'kapian',
          title: '履约时效 < 4h：接入实时路况并完成调度算法灰度，端到端时效稳定低于 4 小时。',
          source: { id: 'mid-a', ver: '1.0', title: '调度时效提升 30%' },
          kapian: '路况源选型连续两次验收未通过，实时数据管道时延超标。',
          up: { level: 'mid', id: 'mid-a', title: '调度时效提升 30%（v1.0）' },
          down: [] },
        { id: 'phase-a2', imp: 5, owner: '黄世彪', prog: 80, status: 'run',
          title: '异常调度自愈率 ≥ 90%：异常检测模型迭代上线，自愈闭环覆盖全区域。',
          source: { id: 'mid-a', ver: '1.0', title: '调度时效提升 30%' },
          up: { level: 'mid', id: 'mid-a', title: '调度时效提升 30%（v1.0）' },
          down: [] },
        { id: 'phase-d1', imp: 4, owner: '黄世彪', prog: 17, status: 'run',
          title: '漏斗池事务归档回收：完成 AI 读数分析，支撑周版本自动验收。',
          source: { id: 'mid-c', ver: '1.0', title: '建立目标—事务自动联动' },
          up: { level: 'mid', id: 'mid-c', title: '建立目标—事务自动联动（v1.0）' },
          down: [] },
      ],
    },
    '1.2': {
      statusTabs: [{ k: '全部', n: 2 }, { k: '通过验收', n: 0 }, { k: '执行中', n: 2 }, { k: '卡点', n: 0 }, { k: '未验收', n: 2 }],
      items: [
        { id: 'phase-b1', imp: 5, owner: '张威虎', prog: 48, status: 'run',
          title: '算力成本优化：推理资源弹性调度 + 模型轻量化，单均算力成本下降 ≥ 12%。',
          source: { id: 'mid-b', ver: '1.0', title: '单均调度成本下降 15%' },
          up: { level: 'mid', id: 'mid-b', title: '单均调度成本下降 15%（v1.0）' },
          down: [] },
        { id: 'phase-c1', imp: 5, owner: '张威虎', prog: 34, status: 'run',
          title: '目标—事务联动机制上线：事务完成自动回写目标进度，建立子母目标继承关系。',
          source: { id: 'mid-c', ver: '1.0', title: '建立目标—事务自动联动' },
          up: { level: 'mid', id: 'mid-c', title: '建立目标—事务自动联动（v1.0）' },
          down: [] },
      ],
    },
    '2.1': { statusTabs: [{ k: '全部', n: 1 }, { k: '通过验收', n: 0 }, { k: '执行中', n: 0 }, { k: '卡点', n: 0 }, { k: '未验收', n: 1 }],
      items: [{ id: 'phase-e1', imp: 4, owner: '何沛', prog: 0, status: 'draft',
        title: '调度中台能力抽象与接口定义：明确可复用能力边界与对外接口。',
        source: { id: 'mid-e', ver: '2.0', title: '调度中台能力沉淀与外溢' },
        up: { level: 'mid', id: 'mid-e', title: '调度中台能力沉淀与外溢（v2.0）' }, down: [] }] },
    '2.2': { statusTabs: [{ k: '全部', n: 1 }, { k: '通过验收', n: 0 }, { k: '执行中', n: 0 }, { k: '卡点', n: 0 }, { k: '未验收', n: 1 }],
      items: [{ id: 'phase-f1', imp: 5, owner: '黄世彪', prog: 0, status: 'draft',
        title: '全域异常自愈率提升至 95%：扩充自愈策略库并灰度验证。',
        source: { id: 'mid-f', ver: '2.0', title: '全域异常自愈率稳定 ≥ 95%' },
        up: { level: 'mid', id: 'mid-f', title: '全域异常自愈率稳定 ≥ 95%（v2.0）' }, down: [] }] },
    '2.3': { statusTabs: [{ k: '全部', n: 1 }, { k: '通过验收', n: 0 }, { k: '执行中', n: 0 }, { k: '卡点', n: 0 }, { k: '未验收', n: 1 }],
      items: [{ id: 'phase-g1', imp: 4, owner: '何沛', prog: 0, status: 'draft',
        title: '运营统一看板上线：时效 / 成本 / 风险三曲线实时可读。',
        source: { id: 'mid-g', ver: '2.0', title: '运营一屏掌握时效 / 成本 / 风险' },
        up: { level: 'mid', id: 'mid-g', title: '运营一屏掌握时效 / 成本 / 风险（v2.0）' }, down: [] }] },
    '3.1': { statusTabs: [{ k: '全部', n: 1 }, { k: '通过验收', n: 0 }, { k: '执行中', n: 0 }, { k: '卡点', n: 0 }, { k: '未验收', n: 1 }],
      items: [{ id: 'phase-h1', imp: 4, owner: '何沛', prog: 0, status: 'draft',
        title: '对外业务试点对接：完成 1 个同类履约业务的中台接入联调。',
        source: { id: 'mid-h', ver: '3.0', title: '调度中台对外业务试点接入' },
        up: { level: 'mid', id: 'mid-h', title: '调度中台对外业务试点接入（v3.0）' }, down: [] }] },
    '3.2': { statusTabs: [{ k: '全部', n: 1 }, { k: '通过验收', n: 0 }, { k: '执行中', n: 0 }, { k: '卡点', n: 0 }, { k: '未验收', n: 1 }],
      items: [{ id: 'phase-i1', imp: 5, owner: '张威虎', prog: 0, status: 'draft',
        title: '年度成本目标收口：核算全年单均成本，对齐下降 ≥ 18% 目标。',
        source: { id: 'mid-i', ver: '3.0', title: '年度单均成本目标收口' },
        up: { level: 'mid', id: 'mid-i', title: '年度单均成本目标收口（v3.0）' }, down: [] }] },
    '3.3': { statusTabs: [{ k: '全部', n: 0 }, { k: '通过验收', n: 0 }, { k: '执行中', n: 0 }, { k: '卡点', n: 0 }, { k: '未验收', n: 0 }],
      items: [] },
  },
};

/* ============================================================
   季目标 → 拆解事务（全量归集）
   ------------------------------------------------------------
   最新口径：已无「周计划」概念——季目标（中短期）向下拆解的产物就是一批【执行事务】，
   事务挂在阶段结项目标下。本数据 + 选择器供项目主页 GoalDetail 抽屉「拆解事务 · 全量归集」
   呈现：该季目标一共拆出多少事务 + 每条事务关联在哪个阶段目标下。
   状态口径与「执行事务池」8 态状态机同源（TP_STATUS_META，pages_claim_data.jsx，加载顺序在本文件之前），
   不另造状态枚举。

   @typedef {Object} MidTaskPhase 阶段结项目标（事务归属的上一级）
     @property {string} id     阶段目标 id（对齐 HOME_PHASE 的 id）
     @property {string} midId  所属季目标（中短期）id（对齐 HOME_MID 的 id）
     @property {string} title  阶段目标名
   @typedef {Object} MidTask 执行事务（归集呈现所需字段子集）
     @property {string} id          事务号
     @property {string} phaseId     所关联的阶段目标 id
     @property {string} title       事务标题
     @property {string|null} ai     承接 AI 员工（null = 待认领）
     @property {number} importance  重要度 1-5
     @property {'waiting'|'open'|'doing'|'checking'|'blocked'|'done'|'failed'|'terminated'} status 事务池 8 态
     @property {number} progress    完成度 0-100
   ⚠后端契约：GET /api/goals/{midId}/exec-tasks?group_by=phase
     → 后端按「季目标 → 阶段目标 → 事务」两级归集返回；前端只读渲染，不另造平行数据。
   ============================================================ */
const HOME_MID_TASK_PHASES = [
  { id: 'phase-a1', midId: 'mid-a', title: '履约时效 < 4h' },
  { id: 'phase-a2', midId: 'mid-a', title: '异常调度自愈率 ≥ 90%' },
  { id: 'phase-b1', midId: 'mid-b', title: '算力成本优化' },
  { id: 'phase-c1', midId: 'mid-c', title: '目标—事务联动机制上线' },
  { id: 'phase-d1', midId: 'mid-c', title: '漏斗池事务归档回收' },
];
const HOME_MID_TASKS = [
  /* —— phase-a1（履约时效 < 4h）：含大额审批卡点事务 —— */
  { id: 'T-101', phaseId: 'phase-a1', title: '路况源选型与采购', ai: '采购协同 Agent', importance: 5, status: 'blocked', progress: 40,
    subCatId: 'SC-RS-02', exec: 'ai', byName: '采购协同 Agent', bySub: 'AI 员工 · 已升级人工裁处',
    note: '采购金额 ¥1,820,000 触发大额成本审批，等待财务放款确认——已升级人工裁处。',
    six: { why: '调度算法依赖高质量实时路况源，现网数据覆盖率与时延不达标',
      what: '完成 3 家候选路况源横评与选型，推进采购落地',
      deliver: '选型对比表 + 采购申请单',
      accept: '时延 P99 < 30s；覆盖率 ≥ 95%；报价过财务审批',
      context: '现网路况覆盖率 87%、时延 P99 45s，不满足新算法输入要求；候选供应商 3 家已初筛',
      scope: '选型横评与采购发起；不含数据接入开发（T-102 承接）',
      constraints: '走公司采购规范与 OA 流程；超 ¥100 万须财务大额审批',
      resources: '候选供应商资料包 / 试用数据接口 / 财务报价评审窗口',
      doneDef: '选型对比表评审通过 + OA 采购单进入放款流程',
      escalate: '报价超预算上限或供应商资质异常时，上报财务与项目负责人',
      how: '横评 3 家候选 → 选型评审 → OA 发起采购', dl: '05-22' },
    spec: { type: '选型对比 + 采购单据', format: '文档 + OA 单据', count: '各 1 份' },
    inputs: [], interaction: { rounds: 4, cap: 10, channels: ['human'],
      /* 逐轮交互留痕（R2）。⚠后端契约：GET /api/exec-tasks/{id}/interactions */
      log: [
        { at: '05-20 10:05', from: 'ai', who: '采购协同 Agent', text: '三家候选横评已出：A 源覆盖 96% / P99 26s / ¥182 万，B 源覆盖 93% / P99 31s / ¥150 万，C 源覆盖 89%。建议选 A，请确认是否接受报价差。' },
        { at: '05-20 14:30', from: 'human', who: '黄世彪', text: '接受 A 源，但要求补充高峰时段（18:00-21:00）单独压测数据再进评审。' },
        { at: '05-21 09:40', from: 'ai', who: '采购协同 Agent', text: '已取得 A 源高峰试用数据：高峰 P99 28s、覆盖率不降。选型对比表已更新并提交评审。' },
        { at: '05-22 16:10', from: 'human', who: '黄世彪', text: '评审通过。OA 采购单可以发起，金额按 ¥1,820,000 走大额审批流程。' },
        { at: '05-28 11:20', from: 'ai', who: '采购协同 Agent', text: 'OA 单已发起并触发大额成本审批，等待财务放款确认。事务转入卡点，已升级人工裁处。' },
        { at: '05-30 15:00', from: 'human', who: '财务 · 审批组', text: '收到。Q2 采购预算池余额复核中，预计 2 个工作日内给出放款结论。' },
      ] },
    trace: [
      { kind: 'record', at: '05-28 10:12', who: '采购协同 Agent', text: '完成 3 家候选路况源时延 / 覆盖率 / 报价横评，形成选型建议。' },
      { kind: 'artifact', at: '05-28 10:20', who: '采购协同 Agent', text: '路况源选型对比表 v2', link: 'docs/traffic-source-eval-v2' },
      { kind: 'record', at: '05-29 09:40', who: '黄世彪', text: '确认选定 A 供应商，OA 发起采购流程。' },
      { kind: 'record', at: '05-30 14:05', who: '系统', text: '采购金额触发大额成本审批，事务转入验收卡点，等待财务放款。' },
    ] },
  { id: 'T-102', phaseId: 'phase-a1', title: '实时数据管道搭建', ai: '数据工程 Agent', importance: 4, status: 'doing', progress: 60,
    subCatId: 'SC-RD-03', exec: 'ai', byName: '数据工程 Agent', bySub: 'AI 员工 · 自动承接',
    six: { why: '路况数据需以低时延进入调度算法，现有批式链路不满足',
      what: '搭建端到端实时数据管道，P99 时延 < 30s',
      deliver: '实时管道服务 + 压测报告',
      accept: 'P99 < 30s 且高峰不丢数；压测报告可复算',
      context: '现有批式链路时延小时级；公司已有 Kafka 集群与流处理框架可复用',
      scope: '端到端实时管道与压测；不含路况源商务接入',
      constraints: 'P99 < 30s；高峰不丢数；复用公司 Kafka 集群不自建',
      resources: 'Kafka 集群 / 模拟路况流 / 压测平台',
      doneDef: '管道上线 + 压测报告可复算，通知调度算法侧接入',
      escalate: '压测不达标且调优 2 轮无效时，上报架构评审',
      how: 'Kafka 骨架 → 模拟流联调 → 压测调优', dl: '05-29' },
    spec: { type: '数据管道 + 压测报告', format: '服务 + 文档', count: '1 套 + 1 份' },
    inputs: [], interaction: { rounds: 2, cap: 10, channels: ['a2a'],
      /* 逐轮交互留痕（R2）。⚠后端契约：GET /api/exec-tasks/{id}/interactions */
      log: [
        { at: '05-30 09:12', from: 'ai', who: '数据工程 Agent', text: '向调度算法 Agent 确认消费端 schema：事件时间字段用 event_ts 还是 ingest_ts？' },
        { at: '05-30 09:13', from: 'ai', who: '调度算法 Agent', text: '用 event_ts，乱序容忍 5s，水位线按 event_ts 推进。' },
        { at: '05-31 16:40', from: 'ai', who: '数据工程 Agent', text: '压测发现高峰背压，拟将分区数 12 → 24 并开启批量压缩，是否影响下游反序列化？' },
        { at: '05-31 16:42', from: 'ai', who: '调度算法 Agent', text: '不影响，消费端已兼容压缩格式。压测通过后请同步最终分区方案。' },
      ] },
    trace: [
      { kind: 'record', at: '05-31 11:00', who: '数据工程 Agent', text: '完成 Kafka 管道骨架搭建，接入模拟路况流跑通。' },
      { kind: 'artifact', at: '06-01 15:30', who: '数据工程 Agent', text: '实时管道压测报告（P99 时延 22s）', link: 'docs/pipeline-bench',
        art: { name: '实时管道压测报告（P99 时延 22s）', type: '压测报告', format: 'Markdown', body: `# 实时管道压测报告

> 压测环境：staging · 模拟路况流 3 倍高峰流量 · 2026-06-01

## 指标结果
| 指标 | 目标 | 实测 |
| --- | --- | --- |
| P99 端到端时延 | < 30s | **22s** |
| 高峰丢数率 | 0 | 0 |
| 吞吐 | ≥ 12k msg/s | 14.6k msg/s |

## 结论与遗留
- P99 22s 达标，距目标余量 27%
- 高峰不丢数：重放校验通过
- 遗留：极端斜峰（10 倍突增）下背压恢复 41s，已列入调优清单` } },
    ] },
  { id: 'T-103', phaseId: 'phase-a1', title: '调度算法灰度策略配置', ai: '调度算法 Agent', importance: 4, status: 'checking', progress: 95,
    subCatId: 'SC-RD-05', exec: 'ai', byName: '调度算法 Agent', bySub: 'AI 员工 · 自动承接',
    six: { why: '新调度算法需按区域 / 时段逐步放量，降低全量切换风险',
      what: '配置灰度分桶、放量阶梯与回滚阈值',
      deliver: '灰度策略配置单',
      accept: '分桶可回滚；放量阶梯与回滚阈值经评审',
      context: '新算法离线指标达标，需分区域/时段放量降低全量切换风险',
      scope: '灰度分桶、放量阶梯与回滚阈值配置；不含算法本体调整',
      constraints: '任一分桶可在 5 分钟内回滚；阈值须过评审',
      resources: '灰度平台 / 历史放量案例 / 评审会窗口',
      doneDef: '配置单上线并完成一次回滚演练',
      escalate: '回滚演练失败即冻结放量并上报',
      how: '分桶设计 → 阈值评审 → 配置上线', dl: '05-29' },
    spec: { type: '策略配置', format: '配置单', count: '1 份' },
    inputs: [], interaction: { rounds: 3, cap: 10, channels: ['a2a'],
      /* 逐轮交互留痕（R2）。⚠后端契约：GET /api/exec-tasks/{id}/interactions */
      log: [
        { at: '05-28 10:00', from: 'ai', who: '调度算法 Agent', text: '向风控执行 Agent 确认：灰度分桶是否需要与自愈策略放量分桶对齐，避免同一区域双灰度叠加？' },
        { at: '05-28 10:02', from: 'ai', who: '风控执行 Agent', text: '需要对齐。建议共用区域分桶字典，双灰度区域先冻结其一。' },
        { at: '05-29 14:20', from: 'ai', who: '调度算法 Agent', text: '回滚阈值草案：时效劣化 > 8% 或投诉率 +0.5pp 即自动回滚。请验收 AI 预审。' },
        { at: '05-29 14:25', from: 'ai', who: '验收 AI', text: '阈值可测、可自动判定，预审通过。注意保留回滚演练记录作为验收证据。' },
        { at: '05-30 16:22', from: 'ai', who: '调度算法 Agent', text: '配置单已提交验收，含分桶字典、放量阶梯与回滚演练记录。' },
        { at: '05-30 16:30', from: 'ai', who: '验收 AI', text: '收到，进入逐条核验（分桶可回滚 / 阶梯经评审 / 阈值可测）。' },
      ] },
    trace: [
      { kind: 'record', at: '05-30 16:20', who: '调度算法 Agent', text: '配置完成灰度分桶与回滚阈值，提交 AI 验收。' },
      { kind: 'artifact', at: '05-30 16:25', who: '调度算法 Agent', text: '灰度策略配置单', link: 'docs/gray-config' },
    ] },
  /* —— phase-a2（异常自愈 ≥ 90%） —— */
  { id: 'T-104', phaseId: 'phase-a2', title: '异常检测特征工程优化', ai: '特征工程 Agent', importance: 5, status: 'done', progress: 100,
    subCatId: 'SC-RD-05', exec: 'ai', byName: '特征工程 Agent', bySub: 'AI 员工 · 已验收',
    six: { why: '异常检测召回不足，漏报导致自愈闭环触发不及时',
      what: '补充时序与空间特征，提升检测召回与时效',
      deliver: '特征集 + 评估报告',
      accept: '离线召回提升 ≥ 5pp 且误报不升',
      context: '异常检测漏报率 8%，初判缺时序与空间维特征；离线评估环境就绪',
      scope: '特征挖掘与离线评估；不含模型训练（T-105 承接）',
      constraints: '误报不得上升；特征入库走特征平台规范',
      resources: '历史异常样本库 / 特征平台 / 离线评估环境',
      doneDef: '特征集入库 + 评估报告归档，交接风控建模',
      escalate: '召回提升不达标时同步建模侧调整方案，不硬凑指标',
      how: '特征挖掘 → 离线评估 → 特征集入库', dl: '05-15' },
    spec: { type: '特征集 + 评估报告', format: '数据 + 文档', count: '1 套 + 1 份' },
    inputs: [], interaction: { rounds: 2, cap: 10, channels: ['a2a'],
      /* 逐轮交互留痕（R2）。⚠后端契约：GET /api/exec-tasks/{id}/interactions */
      log: [
        { at: '05-24 11:00', from: 'ai', who: '特征工程 Agent', text: '向风控建模 Agent 确认：时序窗口特征取 15min 还是 30min 粒度？训练侧偏好哪种？' },
        { at: '05-24 11:03', from: 'ai', who: '风控建模 Agent', text: '两种都要，训练时做消融对比；空间维特征请带邻接区域聚合版本。' },
        { at: '05-26 09:40', from: 'ai', who: '特征工程 Agent', text: '离线评估：召回 +6.2pp、误报持平。特征集已按特征平台规范入库，评估报告随后归档。' },
        { at: '05-26 09:45', from: 'ai', who: '风控建模 Agent', text: '确认可用，v3 训练将直接引用该特征集。' },
      ] },
    trace: [
      { kind: 'record', at: '05-26 10:00', who: '特征工程 Agent', text: '新增 14 维时空特征，离线召回 +6.2pp。' },
      { kind: 'artifact', at: '05-27 09:10', who: '特征工程 Agent', text: '特征工程评估报告', link: 'docs/feat-eval' },
      { kind: 'record', at: '05-27 14:00', who: '验收 AI', text: '对照验收标准逐条核验通过。' },
    ] },
  { id: 'T-105', phaseId: 'phase-a2', title: '异常检测模型迭代训练', ai: '风控建模 Agent', importance: 5, status: 'done', progress: 100,
    subCatId: 'SC-RD-05', exec: 'ai', byName: '风控建模 Agent', bySub: 'AI 员工 · 已验收',
    six: { why: '自愈率目标 ≥ 90%，现模型在部分区域不达标',
      what: '基于新特征集迭代模型，自愈闭环覆盖全区域',
      deliver: '模型 v3 + 在线评估看板',
      accept: '全域自愈率 ≥ 90% 且误处置率 < 1%',
      context: '部分区域自愈率 84% 低于目标；T-104 新特征集已入库',
      scope: '模型迭代训练与双评估上线；不含自愈策略放量（T-106）',
      constraints: '上线走模型发布流程；误处置率红线 < 1%',
      resources: 'T-104 特征集 / 训练集群 / 在线评估看板',
      doneDef: '模型 v3 上线 + 评估看板达标记录归档',
      escalate: '个别区域持续不达标时上报，评估是否区域化建模',
      how: '迭代训练 → 离线/在线双评估 → 上线', dl: '05-22' },
    spec: { type: '模型 + 评估看板', format: '模型制品 + 看板', count: '各 1 套' },
    inputs: [{ kind: 'task', label: 'T-104 特征工程评估报告', ready: true }],
    interaction: { rounds: 3, cap: 10, channels: ['a2a'],
      /* 逐轮交互留痕（R2）。⚠后端契约：GET /api/exec-tasks/{id}/interactions */
      log: [
        { at: '05-27 10:10', from: 'ai', who: '风控建模 Agent', text: '消融结论：30min 窗口 + 邻接聚合特征组合最优，离线自愈率预估 91%+。开始全量训练。' },
        { at: '05-27 10:15', from: 'ai', who: '特征工程 Agent', text: '收到。该组合特征已固化版本 v2.3，训练引用请锁定该版本。' },
        { at: '05-28 11:32', from: 'ai', who: '风控建模 Agent', text: '模型 v3 上线，全域自愈率 91.4%、误处置率 0.8%。评估看板已开双基准视图，提交验收。' },
        { at: '05-28 11:40', from: 'ai', who: '验收 AI', text: '按验收标准核验：自愈率 ≥ 90% 达标、误处置率 < 1% 达标。' },
        { at: '05-29 10:00', from: 'ai', who: '验收 AI', text: '连续 24h 看板复核无回落，验收通过，档位 A+。' },
        { at: '05-29 10:02', from: 'ai', who: '风控建模 Agent', text: '收到。模型制品与评估记录已归档，交接自愈策略放量事务。' },
      ] },
    trace: [
      { kind: 'record', at: '05-28 11:30', who: '风控建模 Agent', text: '模型 v3 上线，全域自愈率达 91.4%。' },
      { kind: 'artifact', at: '05-28 12:00', who: '风控建模 Agent', text: '模型在线评估看板', link: 'docs/model-v3' },
      { kind: 'record', at: '05-29 10:00', who: '验收 AI', text: '自愈率达标，验收通过。' },
    ] },
  { id: 'T-106', phaseId: 'phase-a2', title: '自愈策略灰度放量', ai: '风控执行 Agent', importance: 3, status: 'doing', progress: 55,
    subCatId: 'SC-RD-05', exec: 'ai', byName: '风控执行 Agent', bySub: 'AI 员工 · 自动承接',
    six: { why: '自愈策略需逐区域验证误处置率，不能全量直推',
      what: '按区域逐步放量自愈策略并监控误处置',
      deliver: '放量记录 + 误处置监控报告',
      accept: '各区域误处置率 < 1% 且无 P0 事故',
      context: '模型 v3 已验收；各区域误处置容忍度不同，需逐区域观察',
      scope: '分区域放量与误处置监控；不含模型再训练',
      constraints: '单区域达标才可进下一批；出现 P0 立即回滚',
      resources: '灰度平台 / 误处置监控看板 / 值班响应通道',
      doneDef: '全区域放量完成 + 监控报告归档',
      escalate: '任一区域误处置超阈值即暂停放量并上报',
      how: '区域分批 → 放量观察 → 阈值内继续', dl: '06-05' },
    spec: { type: '放量记录 + 监控报告', format: '看板 + 文档', count: '各 1 份' },
    inputs: [{ kind: 'task', label: 'T-105 模型 v3 在线评估结论', ready: true }],
    interaction: { rounds: 1, cap: 10, channels: ['a2a'],
      /* 逐轮交互留痕（R2）。⚠后端契约：GET /api/exec-tasks/{id}/interactions */
      log: [
        { at: '06-01 09:15', from: 'ai', who: '风控执行 Agent', text: '华东区首批放量 60% 前置检查：与调度灰度分桶无叠加冲突，请调度算法 Agent 复核确认。' },
        { at: '06-01 09:18', from: 'ai', who: '调度算法 Agent', text: '复核通过：华东区调度灰度本周不扩桶，可放量。' },
      ] },
    trace: [
      { kind: 'record', at: '06-01 09:20', who: '风控执行 Agent', text: '华东区放量至 60%，误处置率 0.7%，在阈值内。' },
    ] },
  /* —— phase-b1（算力成本优化） —— */
  { id: 'T-107', phaseId: 'phase-b1', title: '推理资源弹性配额策略', ai: '算力调度 Agent', importance: 4, status: 'doing', progress: 45,
    subCatId: 'SC-RD-05', exec: 'ai', byName: '算力调度 Agent', bySub: 'AI 员工 · 自动承接',
    six: { why: '推理资源闲置成本高，高峰与低谷负载差异大',
      what: '按负载弹性伸缩推理资源，高峰扩容、低谷回收',
      deliver: '弹性配额策略 + 试点成本报告',
      accept: '试点区域单均算力成本下降 ≥ 12%，时效不劣化',
      context: '推理资源低谷闲置率超 40%；成本基线（T-109）已建立',
      scope: '弹性伸缩策略与试点；不含模型轻量化（T-108）',
      constraints: '时效不得劣化；扩缩容统一走算力平台 API',
      resources: 'T-109 成本基线 / 算力平台 / 试点区域授权',
      doneDef: '策略上线 + 试点成本报告经财务口径复算',
      escalate: '时效劣化超 5% 立即回退并上报',
      how: '配额策略设计 → 试点 → 成本上限校验', dl: '06-12' },
    spec: { type: '策略 + 成本报告', format: '配置 + 文档', count: '各 1 份' },
    inputs: [{ kind: 'task', label: 'T-109 单均成本核算基线', ready: true }],
    interaction: { rounds: 1, cap: 10, channels: ['a2a'],
      /* 逐轮交互留痕（R2）。⚠后端契约：GET /api/exec-tasks/{id}/interactions */
      log: [
        { at: '05-31 16:50', from: 'ai', who: '算力调度 Agent', text: '弹性策略引用成本基线 v1.0 做试点前后对比，请成本核算 Agent 确认口径未变更。' },
        { at: '05-31 16:52', from: 'ai', who: '成本核算 Agent', text: '确认：基线 v1.0 有效，口径无变更。试点报告请按财务口径出复算列。' },
      ] },
    trace: [
      { kind: 'record', at: '05-31 17:00', who: '算力调度 Agent', text: '弹性配额策略试点上线，低谷回收生效。' },
    ] },
  { id: 'T-108', phaseId: 'phase-b1', title: '模型轻量化蒸馏', ai: null, importance: 3, status: 'open', progress: 0,
    subCatId: 'SC-RD-05',
    six: { why: '主力调度模型单次推理成本偶高，存在蒸馏空间',
      what: '对主力模型做蒸馏轻量化，降低单次推理算力成本',
      deliver: '轻量化模型 + 效果对比报告',
      accept: '推理成本下降 ≥ 30% 且效果损失 < 1pp',
      context: '主力模型单次推理成本偶高；公司内有成熟蒸馏实践可参考',
      scope: '蒸馏训练与效果对比；不含线上全量替换（另立事务）',
      constraints: '对比报告须双基准（成本 + 效果）；不降低评估基准',
      resources: '训练集群 / 蒸馏实践手册 / 离线评估环境',
      doneDef: '轻量化模型入库 + 对比报告评审通过',
      escalate: '效果损失超标时如实上报，不降基准硬凑',
      how: '蒸馏训练 → 效果对比 → 灰度替换', dl: '06-19' },
    spec: { type: '模型 + 对比报告', format: '模型制品 + 文档', count: '各 1 份' },
    inputs: [], interaction: { rounds: 0, cap: 10, channels: [] }, trace: [] },
  { id: 'T-109', phaseId: 'phase-b1', title: '单均成本核算口径对齐', ai: '成本核算 Agent', importance: 4, status: 'done', progress: 100,
    subCatId: 'SC-PD-02', exec: 'ai', byName: '成本核算 Agent', bySub: 'AI 员工 · 已验收',
    six: { why: '成本下降 15% 目标需要可复算的度量基线',
      what: '对齐单均调度成本核算口径，建立度量基线',
      deliver: '口径说明 + 基线数据表',
      accept: '与财务基线一致且可复算',
      context: '各团队成本口径不一，无法复算「下降 15%」目标；财务有既有核算框架',
      scope: '口径对齐与基线建立；不含成本优化动作',
      constraints: '口径变更须与财务双方签认',
      resources: '财务核算框架 / 账单明细 / 财务对接人',
      doneDef: '口径说明 + 基线数据表双方签认入档',
      escalate: '口径分歧无法对齐时上报项目负责人协调',
      how: '口径梳理 → 财务对齐 → 基线入表', dl: '06-05' },
    spec: { type: '口径说明 + 数据表', format: '文档 + 表', count: '各 1 份' },
    /* 产出物（沉淀留痕的具体交付内容：点开可预览、可下载）。⚠后端契约：GET /api/exec-tasks/{id}/artifacts */
    artifacts: [
      { name: '单均调度成本核算口径说明 v1.0', type: '口径说明', format: 'Markdown', at: '05-25 14:00', who: '成本核算 Agent',
        body: `# 单均调度成本核算口径说明 v1.0

> 本口径已与财务共同签认（2026-05-25），作为「单均调度成本下降 15%」目标的唯一复算依据。

## 一、口径定义
- **单均调度成本** = 调度环节总成本 ÷ 有效履约订单量
- 调度环节总成本 = 算力成本 + 数据采购成本 + 人工介入折算成本
- 有效履约订单量：剔除取消 / 测试 / 重复派单后的完成订单

## 二、边界约定
- 算力成本按实际占用计费（非配额），取算力平台账单口径
- 数据采购成本按月摊销；一次性采购分 12 个月摊入
- 人工介入折算：人工裁处工时 × 标准人力单价（财务口径 ¥180/时）

## 三、与旧口径的差异
| 项 | 旧口径 | 新口径 |
| --- | --- | --- |
| 算力成本 | 按配额 | 按实际占用 |
| 数据采购 | 一次性入当月 | 12 个月摊销 |
| 人工介入 | 不计 | 工时折算计入 |

## 四、签认
- 财务侧：成本核算组 · 已签认
- 业务侧：调度中台项目组 · 已签认
- 口径变更须双方重新签认后生效` },
      { name: '单均成本基线数据表（2026-Q2）', type: '数据表', format: 'CSV', at: '05-25 14:00', who: '成本核算 Agent',
        body: `区域,月份,有效订单量,调度总成本(¥),单均成本(¥),口径版本
华东,2026-03,412000,1236000,3.00,v1.0
华东,2026-04,428000,1266880,2.96,v1.0
华南,2026-03,301000,963200,3.20,v1.0
华南,2026-04,315000,978600,3.11,v1.0
西南,2026-03,188000,657800,3.50,v1.0
西南,2026-04,196000,672280,3.43,v1.0
全国,2026-03,901000,2857000,3.17,v1.0
全国,2026-04,939000,2917760,3.11,v1.0` },
    ],
    inputs: [], interaction: { rounds: 2, cap: 10, channels: ['human'],
      /* 逐轮交互留痕（R2）。⚠后端契约：GET /api/exec-tasks/{id}/interactions */
      log: [
        { at: '05-23 15:00', from: 'ai', who: '成本核算 Agent', text: '口径草案有两处需人工裁决：① 数据采购成本按当月一次性入账还是 12 个月摊销？② 人工介入工时是否折算计入？' },
        { at: '05-24 10:20', from: 'human', who: '财务 · 成本核算组', text: '① 按 12 个月摊销，与财务资产口径一致；② 计入，单价按 ¥180/时。' },
        { at: '05-25 11:30', from: 'ai', who: '成本核算 Agent', text: '口径说明 v1.0 与基线数据表已按裁决更新，提请双方签认。' },
        { at: '05-25 13:50', from: 'human', who: '财务 · 成本核算组', text: '已签认。口径变更须双方重新签认后生效。' },
      ] },
    trace: [
      { kind: 'record', at: '05-25 14:00', who: '成本核算 Agent', text: '完成口径对齐，与财务基线一致。' },
      { kind: 'record', at: '05-26 10:30', who: '验收 AI', text: '口径可复算，验收通过。' },
    ] },
  /* —— phase-c1（目标—事务联动） —— */
  { id: 'T-110', phaseId: 'phase-c1', title: '事务完成自动回写目标进度', ai: '联动编排 Agent', importance: 5, status: 'doing', progress: 70,
    subCatId: 'SC-RD-01', exec: 'ai', byName: '联动编排 Agent', bySub: 'AI 员工 · 自动承接',
    six: { why: '目标进度靠人工更新，滞后且易遗漏',
      what: '事务收口后自动回写所属阶段 / 季目标进度',
      deliver: '回写服务 + 联调记录',
      accept: '事务验收后 1 分钟内目标进度自动更新',
      context: '目标进度靠人工周更、平均滞后 3 天；事务收口事件已有消息通道',
      scope: '收口→进度回写链路；不含目标监控告警（T-111 制度承接）',
      constraints: '回写失败可重试且幂等；不改目标侧数据结构',
      resources: '事务收口事件流 / 目标服务写接口 / 联调环境',
      doneDef: '回写服务灰度开启 + 联调记录归档',
      escalate: '进度口径与目标侧不一致时先对齐口径再上线',
      how: '回写规则编排 → 联调 → 灰度开启', dl: '06-12' },
    spec: { type: '服务 + 联调记录', format: 'API + 文档', count: '1 套 + 1 份' },
    inputs: [], interaction: { rounds: 2, cap: 10, channels: ['a2a'],
      /* 逐轮交互留痕（R2）。⚠后端契约：GET /api/exec-tasks/{id}/interactions */
      log: [
        { at: '05-31 14:00', from: 'ai', who: '联动编排 Agent', text: '向目标服务确认写接口幂等键：用事务 id + 收口事件 id 组合是否可行？' },
        { at: '05-31 14:02', from: 'ai', who: '目标服务 Agent', text: '可行。重复写将返回 208，请按 208 静默处理不计失败。' },
        { at: '06-01 15:45', from: 'ai', who: '联动编排 Agent', text: '联调中发现季目标级联更新写放大，拟改批量合并写（5s 窗口），是否影响进度读数实时性？' },
        { at: '06-01 15:48', from: 'ai', who: '目标服务 Agent', text: '5s 窗口可接受（目标 < 1 分钟）。请在联调记录中注明该设计取舍。' },
      ] },
    trace: [
      { kind: 'record', at: '06-01 10:00', who: '联动编排 Agent', text: '回写规则编排完成，联调进度回写链路。' },
      { kind: 'artifact', at: '06-01 16:00', who: '联动编排 Agent', text: '进度回写联调记录', link: 'docs/rollup-wire',
        art: { name: '进度回写联调记录', type: '联调记录', format: 'Markdown', body: `# 进度回写联调记录

> 联调环境 · 2026-06-01 · 联动编排 Agent × 目标服务

## 已验证链路
- 事务验收事件 → 回写服务消费 → 阶段目标进度更新：平均 18s（目标 < 1 分钟）
- 回写失败自动重试：3 次退避重试，幂等键校验通过
- 重复事件去重：同一收口事件重放 5 次，进度仅更新 1 次

## 待完成
- 季目标级联更新的批量合并写（进行中）
- 灰度开关接入配置中心` } },
    ] },
  { id: 'T-111', phaseId: 'phase-c1', title: '目标监控管理办法定稿', ai: null, importance: 3, status: 'waiting', progress: 0,
    subCatId: 'SC-OP-01',
    note: '前置 T-110 未验收通过，处于「等待前置」硬门槛，不可认领/派发。',
    six: { why: '目标监控需有可执行的管理办法支撑上线验收',
      what: '定稿目标监控规则与管理办法',
      deliver: '管理办法定稿',
      accept: '触发条件 / 处置路径可执行，评审通过',
      context: '回写机制（T-110）上线后目标监控才有数据基础；现无监控制度',
      scope: '监控规则与管理办法定稿；不含系统功能开发',
      constraints: '每条规则须有触发条件与处置路径；评审通过方可定稿',
      resources: 'T-110 联调结论 / 既有管理制度范本',
      doneDef: '办法定稿发布并同步各项目负责人',
      escalate: '前置未验收不启动；规则争议提交管理层评审',
      how: '依据回写机制联调结论编写 → 评审 → 定稿', dl: '06-19' },
    spec: { type: '制度文档', format: '文档', count: '1 份' },
    inputs: [{ kind: 'task', label: 'T-110 回写机制联调结论', ready: false }],
    interaction: { rounds: 0, cap: 10, channels: [] }, trace: [] },
  /* —— phase-d1（漏斗池事务归档回收） —— */
  { id: 'T-112', phaseId: 'phase-d1', title: '归档字段口径梳理与确认', ai: '数据治理 Agent', importance: 4, status: 'doing', progress: 30,
    subCatId: 'SC-PD-02', exec: 'ai', byName: '数据治理 Agent', bySub: 'AI 员工 · 自动承接',
    six: { why: '漏斗池事务归档需统一字段口径，支撑 AI 读数分析',
      what: '梳理并确认归档字段口径表',
      deliver: '归档字段口径表',
      accept: '口径与验收 AI 读数口径一致，无歧义字段',
      context: '漏斗池沉积事务 2,300+ 条、字段口径不一，AI 无法读数分析',
      scope: '字段口径梳理与确认；不含批量回收执行（T-113）',
      constraints: '歧义字段必须消除或显式标注',
      resources: '漏斗池数据字典 / 验收 AI 读数口径说明',
      doneDef: '口径表确认入档，交接批量回收',
      escalate: '与验收 AI 口径冲突时以读数侧为准并留痕',
      how: '字段盘点 → 口径对齐 → 确认入表', dl: '05-29' },
    spec: { type: '口径表', format: '表', count: '1 份' },
    inputs: [], interaction: { rounds: 1, cap: 10, channels: ['human'],
      /* 逐轮交互留痕（R2）。⚠后端契约：GET /api/exec-tasks/{id}/interactions */
      log: [
        { at: '06-01 11:10', from: 'ai', who: '数据治理 Agent', text: 'block_hours（累计阻塞时长）字段与验收 AI 读数口径存在分歧：读数侧按自然时长，治理侧建议剔除节假日。请人工裁决。' },
        { at: '06-02 09:30', from: 'human', who: '黄世彪', text: '按读数侧口径（自然时长）执行，与验收 AI 保持一致；治理侧口径作为备注列保留。' },
      ] },
    trace: [
      { kind: 'record', at: '06-01 11:00', who: '数据治理 Agent', text: '归档字段初稿完成，待与验收 AI 对齐读数口径。' },
      { kind: 'artifact', at: '06-01 18:20', who: '数据治理 Agent', text: '归档字段口径表（初稿）',
        art: { name: '归档字段口径表（初稿）', type: '数据表', format: 'CSV', body: `字段,类型,口径定义,与验收AI读数口径,状态
task_id,string,事务唯一标识,一致,已确认
close_type,enum,收口方式(验收/终止/失败),一致,已确认
grade,enum,验收档位(8档),一致,已确认
importance,int,重要度1-5,一致,已确认
deliver_ref,string,交付物指针,读数侧仅取首个,已标注
block_hours,number,累计阻塞时长,口径待对齐,待确认` } },
    ] },
  { id: 'T-113', phaseId: 'phase-d1', title: '漏斗池事务批量回收入库', ai: null, importance: 3, status: 'waiting', progress: 0,
    subCatId: 'SC-RD-03',
    note: '前置 T-112 未验收通过，处于「等待前置」硬门槛，不可认领/派发。',
    six: { why: '漏斗池存量事务需按统一口径回收归档',
      what: '按口径表批量回收漏斗池事务入库',
      deliver: '归档入库记录',
      accept: '回收覆盖率 100%，AI 读数分析可跑通',
      context: '口径表（T-112）确认后启动；存量事务已快照备份',
      scope: '按口径批量回收入库与校验；不含历史数据修复',
      constraints: '入库前快照可回滚；分批执行',
      resources: 'T-112 口径表 / 批处理平台 / 快照备份',
      doneDef: '入库记录 + 读数验证通过报告归档',
      escalate: '校验失败率 > 1% 即停止批次并上报',
      how: '批量回收 → 入库校验 → 读数验证', dl: '06-05' },
    spec: { type: '入库记录', format: '表 + 日志', count: '1 套' },
    inputs: [{ kind: 'task', label: 'T-112 归档字段口径表', ready: false }],
    interaction: { rounds: 0, cap: 10, channels: [] }, trace: [] },
];

/* 依赖边（DAG，与事务池 TP_DEPS 同构：from 是前置，to 是下游）。
   硬门槛一致性：前置未全部验收通过的下游事务一律处于 waiting（T-111 / T-113）。
   ⚠后端契约：依赖边随 exec-tasks 归集接口一并下发。 */
const HOME_MID_TASK_DEPS = [
  { from: 'T-104', to: 'T-105' }, // 特征工程 → 模型迭代
  { from: 'T-105', to: 'T-106' }, // 模型迭代 → 灰度放量
  { from: 'T-109', to: 'T-107' }, // 成本口径基线 → 弹性配额
  { from: 'T-110', to: 'T-111' }, // 回写机制 → 管理办法定稿
  { from: 'T-112', to: 'T-113' }, // 字段口径 → 批量回收
];
/* 纯函数选择器：中短期（90 天周期）目标 id → 全量拆解事务归集。
   返回 { total 事务总数, groupCount 归集到的阶段目标数, statusStats 按 8 态计数, groups 按阶段目标分组 }。
   无事务的阶段不产出分组；规划中周期（如 v2.0/v3.0）返回 total=0，UI 回落到「向下拆解」列表。 */
function homeMidTasks(midId) {
  const groups = HOME_MID_TASK_PHASES
    .filter(p => p.midId === midId)
    .map(p => ({ phaseId: p.id, phaseTitle: p.title, tasks: HOME_MID_TASKS.filter(t => t.phaseId === p.id) }))
    .filter(g => g.tasks.length > 0);
  const all = groups.flatMap(g => g.tasks);
  const statusStats = {};
  all.forEach(t => { statusStats[t.status] = (statusStats[t.status] || 0) + 1; });
  return { total: all.length, groupCount: groups.length, statusStats, groups };
}

/* 纯函数选择器：阶段结项目标 id → 该阶段拆解出、且关联在本目标下的全部事务。
   与 homeMidTasks 同形（groups 恒为单组 = 本目标），GoalDetail 抽屉两级复用同一套渲染。
   ⚠后端契约：GET /api/goals/{phaseId}/exec-tasks（阶段级直查，无需分组参数）。 */
function homePhaseTasks(phaseId) {
  const p = HOME_MID_TASK_PHASES.find(x => x.id === phaseId);
  const tasks = HOME_MID_TASKS.filter(t => t.phaseId === phaseId);
  if (!p || !tasks.length) return { total: 0, groupCount: 0, statusStats: {}, groups: [] };
  const statusStats = {};
  tasks.forEach(t => { statusStats[t.status] = (statusStats[t.status] || 0) + 1; });
  return { total: tasks.length, groupCount: 1, statusStats, groups: [{ phaseId: p.id, phaseTitle: p.title, tasks }] };
}

/* ---------- 状态 → 视觉映射（与目标树五态一致） ----------
   全站目标/事务的状态色在此统一：draft 编写中 / run 执行中 / kapian 卡点 / accepted 已验收。 */
const HOME_STATUS = {
  draft:    { label: '编写中', c: 'var(--text-500)', bg: 'var(--neutral-bg)', icon: 'pencil-line' },
  run:      { label: '执行中', c: 'var(--ai)', bg: 'var(--ai-soft)', icon: 'loader-2', spin: true },
  kapian:   { label: '卡点', c: 'var(--warning)', bg: 'var(--warning-bg)', icon: 'alert-triangle' },
  accepted: { label: '已验收', c: 'var(--success)', bg: 'var(--success-bg)', icon: 'circle-check' },
};
// HOME_LEVEL：五层目标的名称/图标/颜色映射（用于上下级承接展示）。
const HOME_LEVEL = {
  ideal: { label: '理想化状态', icon: 'target', c: 'var(--blue-primary)' },
  mid:   { label: '中短期目标', icon: 'flag', c: 'var(--blue-primary)' },
  phase: { label: '阶段结项目标', icon: 'milestone', c: 'var(--info)' },
  task:  { label: '执行事务', icon: 'square-check-big', c: 'var(--success)' },
};

// progColor：进度百分比 → 颜色（≥80 绿 / ≥40 蓝 / 其余 黄），全站进度条取色一致。
const progColor = (p) => p >= 80 ? 'var(--success)' : p >= 40 ? 'var(--blue-primary)' : 'var(--warning)';

Object.assign(window, {
  GS_VERSIONS, MID_VERSIONS, MONTHS_OF, MONTH_OF,
  HOME_IDEAL, HOME_USERS, HOME_VALUE, HOME_MID, HOME_PHASE,
  HOME_MID_TASK_PHASES, HOME_MID_TASKS, HOME_MID_TASK_DEPS, homeMidTasks, homePhaseTasks,
  HOME_STATUS, HOME_LEVEL, progColor,
});
