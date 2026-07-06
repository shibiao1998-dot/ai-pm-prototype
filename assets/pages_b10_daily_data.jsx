/* ============================================================
   战略日更与版本 · 数据与 API 模拟层 — pages_b10_daily_data.jsx
   ------------------------------------------------------------
   定位（先总结·再设计重构 · 2026-06）：日更 = 每日【维护】一份已发布的顶层战略文档，
     与「转换工作台」（一次性【生产】一份战略文档）共用同一套人机协作范式：先总结、再设计。
       · 阶段①「总结」· AI 守夜人（总结者）：对【最新获取的会议纪要】，对照当前战略基线，
         忠实总结「这批纪要会对战略文档产生哪些影响」（强化既有 / 浮现新方向 / 衰减废止），
         过滤噪音，不联网、不做设计；产出一组「影响判断」交由人逐条确认（确认成立 / 排除）。
       · 阶段②「设计」· AI 守夜人（设计者）：对【已确认成立】的影响，通过【调研外部信息 + 设计思考】
         设计出具体的节点变更（新增 / 修改 / 废止），并就拿不准处向人【设计反问】；
         人逐条做设计交互（采纳 / 拒绝 / 让 AI 修订 / 答复反问）。
     采纳的变更【发布为新版本】，相邻版本 diff 作为战略输入【传导至「战略意图识别」】，
     在那里按【不同项目集】分别识别「这次 diff 对该项目集产生何种影响」。
   角色契约（页面据此呈现）：AI 守夜人(总结)=监测+影响总结；AI 守夜人(设计)=调研+设计变更；人=确认+设计交互+发版。
   页面契约：
     · 上游：会议纪要库（夜间增量）+ 转换工作台发布的战略基线。
     · 下游：战略意图识别（消费相邻版本 diff，按项目集分别识别影响）。
   ⚠后端契约：方法名 / 入参 / 返回结构对应 packages/api-client 同名契约；
     真实开发时整体替换本文件即可，页面不动。会话/提案相关方法复用 convert_data。
   ============================================================ */
(function () {
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const nowIso = () => new Date().toISOString();
  const delay = (v, ms = 130) => new Promise((res) => setTimeout(() => res(v), ms));
  const fail = (msg, ms = 130) => new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms));

  /* —— 当前战略基线（转换工作台发布的顶层战略文档当前版本）—— */
  const BASELINE = { version: '1.0', publishedAt: '2026-06-11T22:35:00+08:00' };

  /**
   * 项目集（下游「战略意图识别」按项目集分别识别 diff 影响的对象）。
   * ⚠后端契约：真实取自项目集主数据（getPortfolios / OB_PORTFOLIOS）。
   * @typedef {Object} DailyPortfolio
   * @property {string} id    项目集 id
   * @property {string} name  项目集名
   * @property {string} owner 负责人
   * @property {string} cls   配色键（service/growth/vocation）
   */
  const PORTFOLIOS = [
    { id: 'service', name: '客户服务自动化', owner: '苏婧', cls: 'service' },
    { id: 'growth', name: '增长项目集', owner: '周岚', cls: 'growth' },
    { id: 'vocation', name: '职教第二曲线', owner: '郑屹', cls: 'vocation' },
  ];

  /**
   * 今日守夜结论：AI 守夜人最近一次夜间扫描的概览（对照基线 → 这批纪要要不要动战略文档）。
   * @typedef {Object} DailyWatch
   * @property {string} date            评审日期
   * @property {string} lastRunAt       最近一次夜间 run 时间（每晚 22:00）
   * @property {number} scannedMinutes  本次扫描的新纪要篇数
   * @property {number} researchCount   外部调研条数（设计阶段触发）
   * @property {string} baselineVersion 对照的战略基线版本
   */
  const WATCH = {
    date: '2026-06-16', lastRunAt: '2026-06-15T22:00:00+08:00',
    scannedMinutes: 5, researchCount: 3, baselineVersion: '1.0',
  };

  /* —— 固定枚举：影响类型（阶段①）/ 变更类型（阶段②）/ 守夜 run 状态 / 严重度 —— */

  /** 影响类型（最新纪要对战略文档的影响方向）。UI 从此渲染，不散落硬编码。 */
  const IMPACT_KIND = {
    reinforce: { label: '强化既有', icon: 'trending-up', cls: 'reinforce', hint: '既有节点被高频重申 / 边界扩展' },
    emerge: { label: '浮现新方向', icon: 'sparkle', cls: 'emerge', hint: '出现基线未覆盖的新信号' },
    fade: { label: '衰减废止', icon: 'trending-down', cls: 'fade', hint: '既有节点价值下行 / 应退出' },
  };

  /** 变更类型（对照基线的增量语义，阶段②设计产物）。 */
  const KIND_META = {
    add: { label: '新增节点', icon: 'circle-plus', cls: 'add', sign: '+' },
    modify: { label: '修改节点', icon: 'pencil-line', cls: 'chg', sign: '±' },
    retire: { label: '废止节点', icon: 'circle-minus', cls: 'del', sign: '−' },
  };

  /** 守夜记录状态（夜间 run 日志）。 */
  const RUN_META = {
    stable: { label: '无变更', icon: 'shield-check', cls: 'stable' },
    changes: { label: '有待审变更', icon: 'git-pull-request-arrow', cls: 'changes' },
    failed: { label: '失败补拉', icon: 'triangle-alert', cls: 'failed' },
    published: { label: '已发版', icon: 'rocket', cls: 'published' },
  };

  /** 传导影响严重度（下游意图识别对项目集的影响强弱）。 */
  const SEVERITY_META = {
    high: { label: '高', cls: 'high' },
    med: { label: '中', cls: 'med' },
    low: { label: '低', cls: 'low' },
  };

  const LAYER_LABELS = {
    business: '业务', domain: '领域', industry: '行业', segment: '细分市场',
    user: '用户', scenario: '使用场景', problem: '场景问题', value: '问题价值',
  };

  /**
   * 阶段① 影响判断（AI 守夜人·总结者 对最新会议纪要的忠实总结）+ 阶段② 设计产物（design）。
   * design 在该影响被【确认成立】后由 AI 守夜人·设计者 基于调研+设计思考给出；本 mock 预置，
   * 页面在确认后才把它呈现到设计阶段（对齐真实「确认→触发设计」的时序）。
   * @typedef {Object} DailyImpact
   * @property {string} id
   * @property {string} minuteId          触发纪要 id
   * @property {string} minuteDate        纪要日期
   * @property {string} minuteTitle       纪要标题
   * @property {'reinforce'|'emerge'|'fade'} impactKind  影响方向
   * @property {string} targetLayer       命中的战略层
   * @property {string} targetNode        命中/拟新增的战略节点名
   * @property {string} summary           AI 对「这会对战略文档产生何种影响」的总结
   * @property {boolean} [summaryRevised]  阶段① 调整后标记：AI 已按你的口径重新总结（确认前可再核对）
   * @property {Array<{minuteId:string,date:string,quote:string}>} evidence 触发证据（纪要原文）
   * @property {DailyDesign} design        阶段② 设计产物
   */
  /**
   * @typedef {Object} DailyDesign
   * @property {'add'|'modify'|'retire'} kind  变更类型
   * @property {number} priority           优先级（1-5 语义档）
   * @property {string} rationale          设计依据（结合调研 + 设计思考）
   * @property {Array<{provider:string,query:string,finding:string}>} research 外部调研（设计阶段联网）
   * @property {?string} question          设计反问（拿不准处向人提问；无则 null）
   * @property {?{definition:string,valueJudgment:string}} before  变更前（modify/retire）
   * @property {?{definition:string,valueJudgment:string}} after   变更后/新内容（add/modify）
   * @property {Array<{portfolioId:string,intent:string,severity:'high'|'med'|'low'}>} portfolioImpacts 该变更传导至各项目集的识别影响
   */
  const IMPACTS = [
    {
      id: 'imp-1', minuteId: 'minute-2026-0615-02', minuteDate: '2026-06-15', minuteTitle: '增长周会 · 转化复盘',
      impactKind: 'reinforce', targetLayer: 'user', targetNode: '小学高年级家长',
      summary: '「AI 陪练」连续两周成为家长高频新诉求，且转化明显——既有「小学高年级家长」节点的定义边界与价值判断需要扩展，把 AI 陪练纳入并标记为当前最快转化钩子。',
      evidence: [{ minuteId: 'minute-2026-0615-02', date: '2026-06-15', quote: '家长这两周问 AI 陪练问得特别多，转化也快。' }],
      design: {
        kind: 'modify', priority: 1,
        rationale: '结合外部调研，AI 陪练是 K12 家长当下最强付费意愿点；据此扩展节点定义边界并把价值判断更新为「最快转化钩子」，不新建节点以免覆盖树膨胀。',
        research: [
          { provider: 'web', query: 'K12 家长 AI 陪练 付费意愿 2026', finding: '近三个月「AI 口语/学科陪练」搜索与付费转化环比上行，家长决策周期缩短。' },
          { provider: 'web', query: 'AI 陪练 竞品 转化路径', finding: '头部竞品把 AI 陪练放在首屏转化钩子位，落地页跳出率下降明显。' },
        ],
        question: null,
        before: { definition: '关注升学衔接与素养拓展的家长群体，移动端碎片时间触达为主。', valueJudgment: '决策链核心，付费意愿强，需缩短转化路径。' },
        after: { definition: '关注升学衔接、素养拓展与 AI 陪练的家长群体，移动端碎片时间触达为主。', valueJudgment: '决策链核心，付费意愿强；AI 陪练为当前最快转化钩子。' },
        portfolioImpacts: [
          { portfolioId: 'growth', intent: '转化钩子上移：投放与落地页应把 AI 陪练前置为首屏主钩子，复核当前增长项目集的转化路径假设。', severity: 'high' },
          { portfolioId: 'service', intent: 'AI 陪练咨询将上量，客服自动化需提前补「陪练相关高频问答」知识，避免人工兜底激增。', severity: 'med' },
        ],
      },
    },
    {
      id: 'imp-2', minuteId: 'minute-2026-0615-01', minuteDate: '2026-06-15', minuteTitle: '管理层例会 · 市场线索',
      impactKind: 'emerge', targetLayer: 'user', targetNode: '县域下沉家长',
      summary: '县域市场出现稳定自然增长线索，当前战略文档「用户」层未覆盖该人群——属于浮现的新方向，需评估是否新增独立用户节点并单建差异化触达路径。',
      evidence: [{ minuteId: 'minute-2026-0615-01', date: '2026-06-15', quote: '县城那边自然增长起来了，值得单独看。' }],
      design: {
        kind: 'add', priority: 2,
        rationale: '调研显示县域家长价格敏感但升学焦虑真实存在，自然增长意味着低获客成本增量池；建议新增独立用户节点，与一线家长区分定价与触达，避免混入既有节点稀释价值判断。',
        research: [
          { provider: 'web', query: '县域 下沉市场 在线教育 2026 增长', finding: '三线及以下城市在线学习渗透率持续提升，价格敏感、本地化口碑驱动为主。' },
        ],
        question: '县域下沉家长是单独立项独立触达，还是先作为「小学高年级家长」的子细分观察一个周期？这关系到是否现在就进版本。',
        before: null,
        after: { definition: '三线及以下城市、价格敏感但有升学焦虑的家长群体。', valueJudgment: '低获客成本的潜在增量池，需差异化定价与本地化触达。' },
        portfolioImpacts: [
          { portfolioId: 'growth', intent: '新增低成本增量池：增长项目集需评估差异化定价与本地化投放，单列县域转化目标。', severity: 'high' },
          { portfolioId: 'vocation', intent: '县域升学焦虑与职教转化路径部分重叠，可探索联合获客，优先级中。', severity: 'low' },
        ],
      },
    },
    {
      id: 'imp-3', minuteId: 'minute-2026-0613-01', minuteDate: '2026-06-13', minuteTitle: '获客渠道复盘',
      impactKind: 'fade', targetLayer: 'scenario', targetNode: '电话外呼获客场景',
      summary: '电话外呼转化持续走低、合规投诉上升，既有「电话外呼获客场景」节点的持续价值已不成立——属衰减废止信号，需评估废止该场景节点。',
      evidence: [{ minuteId: 'minute-2026-0613-01', date: '2026-06-13', quote: '外呼基本打不动了，还老被投诉，先停。' }],
      design: {
        kind: 'retire', priority: 3,
        rationale: '调研与内部数据一致指向外呼获客 ROI 转负且合规风险抬升；建议废止该场景节点，把对应预算与人力引导至已验证渠道，避免战略文档保留失效路径误导下游。',
        research: [
          { provider: 'web', query: '电话外呼 获客 合规 投诉 教育行业', finding: '监管对外呼营销趋严，投诉与封号风险上升，行业普遍收缩外呼获客。' },
        ],
        question: null,
        before: { definition: '通过电话外呼批量触达潜在家长的获客场景。', valueJudgment: '转化下行、合规风险高，已不具持续价值。' },
        after: null,
        portfolioImpacts: [
          { portfolioId: 'growth', intent: '废止失效获客场景：增长项目集需停止外呼相关投入，预算转投已验证渠道，相关执行型子项目应触发复盘。', severity: 'med' },
        ],
      },
    },
  ];

  /* —— 战略版本（1.0 含 added/changed/removed diff；0.9 空 diff）—— */
  const VERSIONS = [
    {
      id: 'strategy-version-1', sessionId: 'strategy-session-1', version: '1.0',
      publishedBy: '管理者', publishedAt: '2026-06-11T22:35:00+08:00',
      nodeDiff: {
        added: [
          { id: 'diff-node-added-1', parentId: null, type: 'user', name: '银发学习者', definition: '55 岁以上、有持续学习意愿的退休人群。', valueJudgment: '低竞争高留存的潜力客群，值得单独建立触达路径。', priority: 2, valuePath: [] },
        ],
        changed: [
          {
            nodeId: 'diff-node-changed-1',
            before: { id: 'diff-node-changed-1', parentId: null, type: 'user', name: '小学高年级家长', definition: '关注升学衔接的家长群体。', valueJudgment: '决策链核心，付费意愿强。', priority: 1, valuePath: [] },
            after: { id: 'diff-node-changed-1', parentId: null, type: 'user', name: '小学高年级家长', definition: '关注升学衔接与素养拓展的家长群体，移动端碎片时间触达为主。', valueJudgment: '决策链核心，付费意愿强，需缩短转化路径。', priority: 1, valuePath: [] },
          },
        ],
        removed: [
          { id: 'diff-node-removed-1', parentId: null, type: 'scenario', name: '直播大班课混合迁移场景', definition: '原线下大班课向直播迁移的过渡场景。', valueJudgment: '政策与供给变化后已不具备持续价值。', priority: 3, valuePath: [] },
        ],
      },
    },
    {
      id: 'strategy-version-0', sessionId: 'strategy-session-1', version: '0.9',
      publishedBy: '管理者', publishedAt: '2026-06-10T22:30:00+08:00',
      nodeDiff: { added: [], changed: [], removed: [] },
    },
  ];

  const VERSION_DIFF_PUSHED_AT = { '1.1': null, '1.0': '2026-06-11T22:41:00+08:00', '0.9': null };

  /**
   * v1.0 diff 传导至「战略意图识别」后，对各项目集已识别的影响（演示已发布版本的下游传导）。
   * 运行期新发布版本的传导由页面从采纳变更的 design.portfolioImpacts 现场聚合（intentPropagationOf）。
   */
  const PROPAGATION_SEED = {
    '1.0': [
      { portfolioId: 'growth', changeSign: '±', node: '小学高年级家长', intent: '转化路径假设复核：定义边界扩展后，增长项目集需重核首屏钩子与转化目标。', severity: 'high' },
      { portfolioId: 'growth', changeSign: '−', node: '直播大班课混合迁移场景', intent: '废止失效场景：停止直播迁移相关投入。', severity: 'med' },
      { portfolioId: 'vocation', changeSign: '+', node: '银发学习者', intent: '新增潜力客群：职教第二曲线可评估银发学习触达路径。', severity: 'low' },
    ],
  };

  /**
   * 守夜记录（夜间 run 日志，次要信息）：失败 / 无产出 / 成功 三态。
   * 大多数夜晚「无战略变化」是常态（低噪音战略的健康表现）。
   */
  /* —— 历史积压的「待处理日更」批次（每个 changes 日 = 一批要逐日处理的影响）。
     按 date 升序排列 = 处理顺序从远到近；UI 强制从最早一天起逐日处理，晚的日子锁定到期才解锁。
     非 changes 日（stable/published/failed）不进队列，无需处理。 */
  const IMPACTS_D10 = [
    {
      id: 'imp-d10-1', minuteId: 'minute-2026-0610-01', minuteDate: '2026-06-10', minuteTitle: '增长周会 · 渠道复盘',
      impactKind: 'reinforce', targetLayer: 'scenario', targetNode: '直播公开课转化',
      summary: '直播公开课连续两周转化走高，既有「直播公开课转化」场景节点的价值判断应强化为当前主力转化场景。',
      evidence: [{ minuteId: 'minute-2026-0610-01', date: '2026-06-10', quote: '公开课转化这两周稳，是现在最好的口子。' }],
      design: {
        kind: 'modify', priority: 2,
        rationale: '数据与调研一致指向直播公开课为当前最高效转化场景；强化价值判断为主力转化场景以指导投放与排期，不新建节点。',
        research: [{ provider: 'web', query: '在线教育 直播公开课 转化 2026', finding: '直播公开课仍是教育行业高效低成本转化场景，复购引导效果好。' }],
        question: null,
        before: { definition: '通过免费直播公开课承接流量并转化。', valueJudgment: '有效转化场景之一。' },
        after: { definition: '通过免费直播公开课承接流量、即时答疑并转化。', valueJudgment: '当前主力转化场景，应优先排期与投放。' },
        portfolioImpacts: [{ portfolioId: 'growth', intent: '主力转化场景前置：增长项目集应加密公开课排期并复核转化路径假设。', severity: 'high' }],
      },
    },
    {
      id: 'imp-d10-2', minuteId: 'minute-2026-0610-02', minuteDate: '2026-06-10', minuteTitle: '增长周会 · 渠道复盘',
      impactKind: 'fade', targetLayer: 'scenario', targetNode: '线下地推获客',
      summary: '线下地推 ROI 持续走低，既有「线下地推获客」场景的持续价值已不成立——属衰减废止信号，需评估废止该场景节点。',
      evidence: [{ minuteId: 'minute-2026-0610-02', date: '2026-06-10', quote: '地推性价比太低了，先收了吧。' }],
      design: {
        kind: 'retire', priority: 3,
        rationale: '地推获客成本高、转化弱且难规模化；建议废止该场景节点，预算转投已验证线上渠道，避免保留失效路径误导下游。',
        research: [{ provider: 'web', query: '教育 线下地推 获客成本 2026', finding: '线下地推获客成本上行、转化效率走低，行业普遍收缩。' }],
        question: null,
        before: { definition: '通过线下地推/校园活动批量获客。', valueJudgment: '成本高、转化弱，持续价值不成立。' },
        after: null,
        portfolioImpacts: [{ portfolioId: 'growth', intent: '废止失效场景：增长项目集停止地推投入，预算转投线上已验证渠道。', severity: 'med' }],
      },
    },
  ];
  const IMPACTS_D12 = [
    {
      id: 'imp-d12-1', minuteId: 'minute-2026-0612-01', minuteDate: '2026-06-12', minuteTitle: '市场例会 · 海外线索',
      impactKind: 'emerge', targetLayer: 'user', targetNode: '海外华人家长',
      summary: '海外华人家长对中文素养课需求浮现，当前战略文档「用户」层未覆盖——属浮现的新方向，需评估是否新增独立用户节点。',
      evidence: [{ minuteId: 'minute-2026-0612-01', date: '2026-06-12', quote: '海外华人家长找中文课的明显多了。' }],
      design: {
        kind: 'add', priority: 3,
        rationale: '调研显示海外华人家庭中文教育付费意愿强、错峰需求明确；建议新增独立用户节点以单建错峰触达与本地化定价。',
        research: [{ provider: 'web', query: '海外华人 家长 中文教育 付费 2026', finding: '海外华人家庭中文学习需求稳定，偏好直播+录播组合，错峰上课。' }],
        question: null,
        before: null,
        after: { definition: '海外华人家庭中、关注子女中文与素养的家长群体。', valueJudgment: '高付费意愿的差异化增量池，需错峰触达与本地化定价。' },
        portfolioImpacts: [{ portfolioId: 'growth', intent: '差异化增量池：增长项目集需评估海外错峰投放与定价，单列海外转化目标。', severity: 'med' }],
      },
    },
  ];
  const IMPACTS_D14 = [
    {
      id: 'imp-d14-1', minuteId: 'minute-2026-0614-01', minuteDate: '2026-06-14', minuteTitle: '产品例会 · 留存复盘',
      impactKind: 'reinforce', targetLayer: 'value', targetNode: '陪伴式学习价值',
      summary: '多份留存数据指向「陪伴式学习」是高留存关键，既有「陪伴式学习价值」节点的价值判断应强化为留存核心抓手。',
      evidence: [{ minuteId: 'minute-2026-0614-01', date: '2026-06-14', quote: '有人陪着学的，月留存高一大截。' }],
      design: {
        kind: 'modify', priority: 2,
        rationale: '结合调研，陪伴式学习显著抬升 30 日留存；强化该节点价值判断为留存核心抓手，应贯穿产品主路径，不新建节点。',
        research: [{ provider: 'web', query: '在线教育 陪伴式学习 留存 2026', finding: '有真人/AI 陪伴的学习产品 30 日留存普遍高于纯内容型。' }],
        question: null,
        before: { definition: '强调有人陪伴、有反馈的学习过程。', valueJudgment: '提升体验，正向但非核心。' },
        after: { definition: '强调真人/AI 陪伴与即时反馈的学习过程。', valueJudgment: '高留存核心抓手，应贯穿产品主路径。' },
        portfolioImpacts: [{ portfolioId: 'service', intent: '陪伴式答疑将成留存抓手，客服自动化需保障陪练/答疑的即时性与质量。', severity: 'med' }],
      },
    },
    {
      id: 'imp-d14-2', minuteId: 'minute-2026-0614-02', minuteDate: '2026-06-14', minuteTitle: '战略洞察 · 硬件线',
      impactKind: 'emerge', targetLayer: 'domain', targetNode: 'AI 学习硬件',
      summary: '行业出现 AI 学习硬件新机会，当前战略文档「领域」层未覆盖——属浮现的新方向，需评估是否新增领域节点。',
      evidence: [{ minuteId: 'minute-2026-0614-02', date: '2026-06-14', quote: '学习机/AI 硬件这块今年起量很快。' }],
      design: {
        kind: 'add', priority: 3,
        rationale: '调研显示 AI 学习硬件渗透加速、客单价高；建议新增独立领域节点以承接软硬一体组合，避免混入纯内容领域稀释判断。',
        research: [{ provider: 'web', query: 'AI 学习硬件 学习机 市场 2026', finding: 'AI 学习机出货与客单价双增，软硬一体成为主要形态。' }],
        question: 'AI 学习硬件是自建领域，还是作为既有内容领域的延伸观察一个周期？关系到是否现在就进版本。',
        before: null,
        after: { definition: '以 AI 能力驱动的学习硬件（学习机/陪练终端）及其内容生态。', valueJudgment: '高客单价的新增量领域，需软硬一体布局。' },
        portfolioImpacts: [{ portfolioId: 'growth', intent: '硬件高客单价新增量：增长项目集可评估硬件获客与捆绑转化路径。', severity: 'high' }],
      },
    },
  ];

  /* 待处理批次（升序 = 从远到近）。最后一批 06-15 沿用既有 IMPACTS。 */
  const BATCHES = [
    { date: '2026-06-10', runStatus: 'changes', scannedMinutes: 4, baselineVersion: '1.0', impacts: IMPACTS_D10 },
    { date: '2026-06-12', runStatus: 'changes', scannedMinutes: 6, baselineVersion: '1.0', impacts: IMPACTS_D12 },
    { date: '2026-06-14', runStatus: 'changes', scannedMinutes: 5, baselineVersion: '1.0', impacts: IMPACTS_D14 },
    { date: '2026-06-15', runStatus: 'changes', scannedMinutes: 5, baselineVersion: '1.0', impacts: IMPACTS },
  ];

  /**
   * 扫描记录（每日定时扫描日志，供「扫描记录」面板懒加载 + 跳转）。最新在前。
   * changes 日对应 BATCHES（需处理）；stable/published/failed 为终态（无需处理）。
   * @typedef {Object} DailyRecord
   * @property {string} date
   * @property {'changes'|'stable'|'published'|'failed'} status
   * @property {number} minutes  扫描纪要篇数
   * @property {number} research 外部调研条数
   * @property {number} drafted  总结出的待确认影响数（changes 日 = 影响数）
   * @property {string} note
   */
  const RECENT_RECORDS = [
    { date: '2026-06-15', status: 'changes', minutes: 5, research: 3, drafted: 3, note: 'AI 总结出 3 项待确认影响' },
    { date: '2026-06-14', status: 'changes', minutes: 5, research: 2, drafted: 2, note: 'AI 总结出 2 项待确认影响' },
    { date: '2026-06-13', status: 'stable', minutes: 6, research: 1, drafted: 0, note: '无战略级影响（常态）' },
    { date: '2026-06-12', status: 'changes', minutes: 6, research: 1, drafted: 1, note: 'AI 总结出 1 项待确认影响' },
    { date: '2026-06-11', status: 'published', minutes: 8, research: 2, drafted: 4, note: '发布基线 v1.0' },
    { date: '2026-06-10', status: 'changes', minutes: 4, research: 2, drafted: 2, note: 'AI 总结出 2 项待确认影响' },
    { date: '2026-06-09', status: 'failed', minutes: 7, research: 2, drafted: 0, note: '外部调研网关超时 · 次日自动补拉缺口' },
  ];
  /* 更早的常态记录（自动生成，给懒加载提供长尾）：2026-06-08 起逐日回溯，多为「无变更」。 */
  const OLDER_RECORDS = (() => {
    const out = [];
    const base = Date.UTC(2026, 5, 8); // 2026-06-08（UTC 基准，避免 +08:00 偏移导致错日）
    for (let i = 0; i < 28; i++) {
      const d = new Date(base - i * 86400000);
      const date = d.toISOString().slice(0, 10);
      const minutes = 3 + (i % 5);
      out.push({ date, status: 'stable', minutes, research: i % 4 === 0 ? 1 : 0, drafted: 0, note: '无战略级影响（常态）' });
    }
    return out;
  })();
  const DAILY_RECORDS = [...RECENT_RECORDS, ...OLDER_RECORDS];

  // 可变副本（写操作作用于此；刷新页面复位）
  const ALL_IMPACTS = BATCHES.flatMap((b) => b.impacts);
  const BATCH_META = BATCHES.map((b) => ({ date: b.date, runStatus: b.runStatus, scannedMinutes: b.scannedMinutes, baselineVersion: b.baselineVersion, impactIds: b.impacts.map((i) => i.id) }));
  const db = { impacts: clone(ALL_IMPACTS), versions: clone(VERSIONS) };

  /* ===================== 纯函数选择器（从数据派生，不持平行状态） ===================== */

  /** 把一组「已采纳变更」按项目集聚合成传导清单（下游意图识别视图）。 */
  function intentPropagationOf(adoptedImpacts) {
    const byPf = new Map();
    adoptedImpacts.forEach((imp) => {
      (imp.design.portfolioImpacts || []).forEach((pi) => {
        const row = { changeSign: KIND_META[imp.design.kind].sign, node: imp.targetNode, intent: pi.intent, severity: pi.severity };
        if (!byPf.has(pi.portfolioId)) byPf.set(pi.portfolioId, []);
        byPf.get(pi.portfolioId).push(row);
      });
    });
    return PORTFOLIOS
      .filter((p) => byPf.has(p.id))
      .map((p) => ({ ...p, rows: byPf.get(p.id) }));
  }

  const dailyApi = {
    /* —— 今日守夜结论 —— */
    getStrategyDailyWatch: () => delay({ ...clone(WATCH), baseline: clone(BASELINE) }),

    /* —— 项目集（传导对象）—— */
    getStrategyDailyPortfolios: () => delay({ items: clone(PORTFOLIOS) }),

    /* —— 阶段① + ②：AI 守夜人对最新纪要总结出的「影响判断」（含确认后才呈现的设计产物）—— */
    // ⚠后端契约：真实为 GET /strategy/daily-impacts → 返回影响判断列表；design 字段按「确认→触发设计」时序回填。
    listStrategyDailyImpacts: () => delay({ items: clone(db.impacts) }),

    /* —— 待处理日更批次队列（升序 = 从远到近的处理顺序）。每个 changes 日一批影响 —— */
    // ⚠后端契约：真实为 GET /strategy/daily-batches?status=pending → 返回未处理批次（按日期升序）。
    listStrategyDailyBatches: () => delay({
      items: BATCH_META.map((m) => ({ date: m.date, runStatus: m.runStatus, scannedMinutes: m.scannedMinutes, baselineVersion: m.baselineVersion, impactCount: m.impactIds.length })),
    }),

    /* —— 取某一天批次的影响清单（点击记录跳转 / 处理某天时按需拉取）—— */
    // ⚠后端契约：真实为 GET /strategy/daily-batches/{date}/impacts。
    getStrategyDailyBatch: (date) => {
      const m = BATCH_META.find((x) => x.date === date);
      if (!m) return fail('daily batch not found');
      return delay({
        date: m.date, runStatus: m.runStatus, scannedMinutes: m.scannedMinutes, baselineVersion: m.baselineVersion,
        impacts: clone(db.impacts.filter((i) => m.impactIds.includes(i.id))),
      });
    },

    /* —— 扫描记录分页（懒加载：滚动到底按 offset/limit 续拉）—— */
    // ⚠后端契约：真实为 GET /strategy/daily-records?offset&limit → 分页返回，最新在前。
    listStrategyDailyRecords: ({ offset = 0, limit = 10 } = {}) => delay({
      items: clone(DAILY_RECORDS.slice(offset, offset + limit)),
      total: DAILY_RECORDS.length,
      nextOffset: Math.min(offset + limit, DAILY_RECORDS.length),
      hasMore: offset + limit < DAILY_RECORDS.length,
    }),

    /* 让 AI 守夜人·设计者 按你的意见修订某条变更草案（修订 ≠ 采纳；改完仍由你再决定是否采纳）。
       ⚠后端契约：真实为 POST /strategy/daily-impacts/{id}/revise-design { instruction } → 回执修订后 design。 */
    reviseStrategyDailyDesign: (id, { instruction } = {}) => {
      const imp = db.impacts.find((x) => x.id === id);
      if (!imp) return fail('daily impact not found');
      const note = (instruction || '').trim();
      const d = imp.design;
      if (d.after) d.after = { ...d.after, valueJudgment: `${d.after.valueJudgment}（按审定意见修订：${note}）` };
      else if (d.before) d.rationale = `${d.rationale}（按审定意见修订：${note}）`;
      d.revised = true;
      return delay(clone(imp));
    },

    /* 让 AI·总结 按你的口径重新总结某条影响判断（调整 ≠ 确认；改完仍由你确认 / 排除）。
       对齐转换工作台候选事实「调整」：自然语言意图 → AI 重新生成，仍需你二次确认。
       ⚠后端契约：真实为 POST /strategy/daily-impacts/{id}/revise-summary { instruction } → 回执修订后 impact。 */
    reviseStrategyDailyImpact: (id, { instruction } = {}) => {
      const imp = db.impacts.find((x) => x.id === id);
      if (!imp) return fail('daily impact not found');
      const note = (instruction || '').trim();
      imp.summary = `${imp.summary}（按你的调整重新总结：${note}）`;
      imp.summaryRevised = true;
      return delay(clone(imp));
    },

    /* 答复设计反问（人写下判断 → 写入会话留痕，供 AI 修订设计）。
       ⚠后端契约：真实为 POST /strategy/daily-impacts/{id}/answer { answer }。 */
    answerStrategyDailyQuestion: (id, { answer } = {}) => {
      const imp = db.impacts.find((x) => x.id === id);
      if (!imp) return fail('daily impact not found');
      imp.design.answer = (answer || '').trim();
      return delay(clone(imp));
    },

    /* —— 发布为新版本：把本期采纳的变更并入战略基线，生成新版本号 —— */
    // ⚠后端契约：真实为 POST /strategy/daily-versions { note, impactIds } → 回执新版本 + nodeDiff + 传导清单。
    publishStrategyDailyVersion: ({ note, adopted = [] } = {}) => {
      const cur = db.versions[0];
      const [maj, min] = cur.version.split('.').map(Number);
      const version = `${maj}.${min + 1}`;
      const adoptedImpacts = db.impacts.filter((c) => adopted.includes(c.id));
      const nodeDiff = {
        added: adoptedImpacts.filter((c) => c.design.kind === 'add').map((c) => ({ id: `nv-${c.id}`, parentId: null, type: c.targetLayer, name: c.targetNode, definition: c.design.after?.definition || '', valueJudgment: c.design.after?.valueJudgment || '', priority: c.design.priority, valuePath: [] })),
        changed: adoptedImpacts.filter((c) => c.design.kind === 'modify').map((c) => ({ nodeId: `nv-${c.id}`, before: { id: `nv-${c.id}`, type: c.targetLayer, name: c.targetNode, ...c.design.before, priority: c.design.priority, valuePath: [] }, after: { id: `nv-${c.id}`, type: c.targetLayer, name: c.targetNode, ...c.design.after, priority: c.design.priority, valuePath: [] } })),
        removed: adoptedImpacts.filter((c) => c.design.kind === 'retire').map((c) => ({ id: `nv-${c.id}`, parentId: null, type: c.targetLayer, name: c.targetNode, definition: c.design.before?.definition || '', valueJudgment: c.design.before?.valueJudgment || '', priority: c.design.priority, valuePath: [] })),
      };
      const newVersion = { id: `strategy-version-${db.versions.length + 1}`, sessionId: 'strategy-session-1', version, publishedBy: '管理者', publishedAt: nowIso(), note: note || '', nodeDiff };
      db.versions.unshift(newVersion);
      VERSION_DIFF_PUSHED_AT[version] = nowIso();
      // 现场聚合传导清单（已发布 → 已传导至战略意图识别）
      PROPAGATION_SEED[version] = intentPropagationOf(adoptedImpacts).flatMap((p) => p.rows.map((r) => ({ portfolioId: p.id, ...r })));
      return delay({ version, count: adoptedImpacts.length, publishedAt: newVersion.publishedAt });
    },

    /* —— 扫描记录（兼容旧入口；新面板用 listStrategyDailyRecords 分页）—— */
    listStrategyDailyRuns: () => delay({ items: clone(DAILY_RECORDS) }),

    /* —— 版本轨 + 相邻版本 diff —— */
    listStrategyVersions: () => delay({
      items: db.versions.map((v) => ({ id: v.id, sessionId: v.sessionId, version: v.version, publishedBy: v.publishedBy, publishedAt: v.publishedAt, note: v.note || '', nodeDiff: v.nodeDiff })),
      total: db.versions.length,
    }),

    getStrategyVersionDiff: (version) => {
      const v = db.versions.find((x) => x.version === version);
      if (!v) return fail('strategy version not found');
      const sorted = [...db.versions].sort((a, b) => (new Date(a.publishedAt) - new Date(b.publishedAt)) || a.version.localeCompare(b.version, undefined, { numeric: true }));
      const idx = sorted.findIndex((x) => x.version === v.version);
      return delay({ version: v.version, previousVersion: idx > 0 ? sorted[idx - 1].version : null, pushedAt: VERSION_DIFF_PUSHED_AT[v.version] || null, diff: clone(v.nodeDiff) });
    },

    /* —— 某版本 diff 传导至「战略意图识别」后，按项目集分别识别的影响 —— */
    // ⚠后端契约：真实为 GET /strategy/intent-propagation?version=x → 各项目集识别结果。
    getStrategyIntentPropagation: (version) => {
      const rows = PROPAGATION_SEED[version] || [];
      const byPf = new Map();
      rows.forEach((r) => { if (!byPf.has(r.portfolioId)) byPf.set(r.portfolioId, []); byPf.get(r.portfolioId).push(r); });
      const items = PORTFOLIOS.filter((p) => byPf.has(p.id)).map((p) => ({ ...p, rows: byPf.get(p.id) }));
      return delay({ version, pushedAt: VERSION_DIFF_PUSHED_AT[version] || null, items });
    },
  };

  // 元数据 + 选择器导出（UI 从枚举渲染；本项目靠 window 跨文件共享）
  Object.assign(window, {
    DAILY_IMPACT_KIND: IMPACT_KIND,
    DAILY_KIND_META: KIND_META,
    DAILY_RUN_META: RUN_META,
    DAILY_SEVERITY_META: SEVERITY_META,
    DAILY_LAYER_LABELS: LAYER_LABELS,
    dailyIntentPropagationOf: intentPropagationOf,
  });
  window.api = Object.assign(window.api || {}, dailyApi);
})();
