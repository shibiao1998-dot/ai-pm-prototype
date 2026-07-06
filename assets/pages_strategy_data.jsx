/* ============================================================
   战略工作台 · 数据与 API 模拟层 — pages_strategy_data.jsx
   ------------------------------------------------------------
   定位：战略工作台（蒸馏 / 转换 / 日更）三页共用的「后端 mock + api shim」。
   数据来源：1:1 移自仓库前端 frontend/src/api/mocks.ts 的战略数据块
            （strategyMinutes / distillation* / baseline* / portfolioBaseline*）。
   页面契约（反向移植口径）：
     · 仓库前端三页通过 `api.xxx()` 调真后端（MSW 拦截）。原型无构建/无后端，
       故在此把这些方法实现为「读本文件 mock、返回 Promise」的同名 shim，
       页面源码因此几乎可逐字保留（见 pages_b10_distill.jsx 等）。
     · ⚠后端契约：本文件每个 api.* 方法名 / 入参 / 返回结构，对应仓库
       packages/api-client 的同名契约——真接后端时整体替换本文件即可，页面不动。
   导出：window.api（增量合并，供后续阶段继续扩展）。
   说明：当前登录身份固定为「管理层」(canCharter=true) 以便演示完整权限态
        （引用原文可见、可发起蒸馏、可晋升/清除试用期条目）。
   ============================================================ */

(function () {
  const nowIso = () => new Date().toISOString();
  // 深拷贝种子：promote/clear/create 等写操作改的是这份可变副本，刷新页面即复位。
  const clone = (v) => JSON.parse(JSON.stringify(v));

  /* —— 当前身份（管理层）—— */
  const ME = { userId: 'mgmt-1', role: 'management', canCharter: true, canReadStrategyMinutes: true };

  /* —— 项目集（getPortfolios 返回，含负责人）—— */
  const PORTFOLIOS = [
    { id: 'service', name: '客户服务自动化', owner: '苏婧' },
    { id: 'growth', name: '增长项目集', owner: '周岚' },
  ];

  /* —— 蒸馏算力成本（网关计费）—— */
  const DISTILL_COSTS = {
    buckets: [
      { bucket: 'bootstrap', promptTokens: 180000, completionTokens: 18000, totalTokens: 198000, costAmount: '126.40', currency: 'CNY' },
      { bucket: 'daily', promptTokens: 12000, completionTokens: 1600, totalTokens: 13600, costAmount: '8.20', currency: 'CNY' },
    ],
  };

  /* —— 蒸馏运行记录（拉取 → 抽取 → 折叠 三阶段）—— */
  const DISTILL_RUNS = [
    {
      runId: 'distill-run-202606-service', scope: 'portfolio', portfolioId: 'service',
      dateFrom: '2026-05-09', dateTo: '2026-06-09', status: 'running',
      pull: { completed: 14, total: 14, failedWindows: [] },
      extract: { completed: 9, total: 14, failedWindows: [] },
      fold: { completed: 0, total: 1, failedWindows: [] },
      meetingCount: 14, actualCostYuan: '0',
      createdAt: '2026-06-09T09:30:00+08:00', updatedAt: '2026-06-09T09:30:00+08:00',
      startedAt: '2026-06-09T09:30:00+08:00', finishedAt: null,
    },
    {
      runId: 'distill-run-202606-global', scope: 'global', portfolioId: null,
      dateFrom: '2026-03-01', dateTo: '2026-06-01', status: 'completed',
      pull: { completed: 42, total: 42, failedWindows: [] },
      extract: { completed: 42, total: 42, failedWindows: [] },
      fold: { completed: 3, total: 3, failedWindows: [] },
      meetingCount: 42, actualCostYuan: '318.20',
      createdAt: '2026-06-01T08:00:00+08:00', updatedAt: '2026-06-01T08:40:00+08:00',
      startedAt: '2026-06-01T08:00:00+08:00', finishedAt: '2026-06-01T08:40:00+08:00',
    },
  ];

  /* —— 整体战略基线条目（含引用原文）—— */
  const BASELINE_ITEMS = [
    {
      id: 'base-2026-0609-01', portfolioId: null,
      statement: '顶层战略文档以低噪音战略覆盖树发布，证据留在战略基线回溯。',
      signalType: 'decision', month: '2026-06', status: 'active', citationsCount: 1,
      citations: [{ minuteId: 'minute-2026-0609-01', date: '2026-06-09', quote: '低噪音节点发布，引用证据留在战略基线供管理层核验。', locked: false }],
      reinforceCount: 2, lastReinforcedAt: '2026-06-09T10:00:00+08:00', supersededBy: null, createdAt: nowIso(), updatedAt: nowIso(),
    },
    {
      id: 'base-2026-0609-02', portfolioId: null,
      statement: '弱信号先进试用期池，重申两次后晋升为活跃基线。',
      signalType: 'discussion', month: '2026-06', status: 'probation', citationsCount: 1,
      citations: [{ minuteId: 'minute-2026-0609-01', date: '2026-06-09', quote: '弱信号先进试用期池。', locked: false }],
      reinforceCount: 1, lastReinforcedAt: '2026-06-09T10:00:00+08:00', supersededBy: null, createdAt: nowIso(), updatedAt: nowIso(),
    },
    {
      id: 'base-2026-0408-01', portfolioId: null,
      statement: '少儿编程线维持现状，不追加投入也不收缩。',
      signalType: 'repeated', month: '2026-04', status: 'superseded', citationsCount: 2,
      citations: [
        { minuteId: 'minute-2026-0609-01', date: '2026-04-08', quote: '少儿编程先维持，等政策面再明朗一点。', locked: false },
        { minuteId: 'minute-2026-0609-01', date: '2026-04-22', quote: '编程线不动，保留火种。', locked: false },
      ],
      reinforceCount: 2, lastReinforcedAt: '2026-04-22T10:00:00+08:00', supersededBy: 'base-2026-0609-01', createdAt: nowIso(), updatedAt: nowIso(),
    },
    {
      id: 'base-2026-0507-01', portfolioId: null,
      statement: '职业教育线作为第二增长曲线，预算按季度核验 ROI。',
      signalType: 'resource_followup', month: '2026-05', status: 'active', citationsCount: 1,
      citations: [{ minuteId: 'minute-2026-0609-01', date: '2026-05-07', quote: '职教线继续追加投放预算，但每季度看一次 ROI。', locked: false }],
      reinforceCount: 1, lastReinforcedAt: '2026-05-07T10:00:00+08:00', supersededBy: null, createdAt: nowIso(), updatedAt: nowIso(),
    },
    {
      id: 'base-2026-0301-01', portfolioId: null,
      statement: '出海东南亚市场暂不进入，保持每季度一次桌面研究。',
      signalType: 'mention', month: '2026-03', status: 'expired', citationsCount: 1,
      citations: [{ minuteId: 'minute-2026-0609-01', date: '2026-03-01', quote: '东南亚先看着，一季度让战略部出一页纸研究就够了。', locked: false }],
      reinforceCount: 0, lastReinforcedAt: null, supersededBy: null, createdAt: nowIso(), updatedAt: nowIso(),
    },
  ];

  /* —— 项目集专属战略前置基线 —— */
  const PF_BASELINE_ITEMS = [
    {
      portfolioId: 'service', id: 'pf-base-service-01',
      statement: '客服自动化以高频异常自助化为第一优先，人工只兜底长尾。',
      signalType: 'decision', month: '2026-06', status: 'active', citationsCount: 1,
      citations: [{ minuteId: 'minute-2026-0609-01', date: '2026-06-09', quote: '客服这边先把高频异常做成自助，人工只留长尾兜底。', locked: false }],
      reinforceCount: 1, lastReinforcedAt: '2026-06-09T10:00:00+08:00', supersededBy: null, createdAt: nowIso(), updatedAt: nowIso(),
    },
    {
      portfolioId: 'service', id: 'pf-base-service-02',
      statement: '服务侧新增项目须先对齐工单数据中台，不另建数据通道。',
      signalType: 'resource_followup', month: '2026-05', status: 'active', citationsCount: 1,
      citations: [{ minuteId: 'minute-2026-0609-01', date: '2026-05-20', quote: '工单数据统一走中台，新项目不要再开自己的通道。', locked: false }],
      reinforceCount: 2, lastReinforcedAt: '2026-05-20T10:00:00+08:00', supersededBy: null, createdAt: nowIso(), updatedAt: nowIso(),
    },
    {
      portfolioId: 'growth', id: 'pf-base-growth-01',
      statement: '增长投放预算向转化率已验证的渠道集中，不再平均分配。',
      signalType: 'repeated', month: '2026-06', status: 'active', citationsCount: 1,
      citations: [{ minuteId: 'minute-2026-0609-01', date: '2026-06-02', quote: '投放别撒胡椒面，验证过的渠道加码。', locked: false }],
      reinforceCount: 2, lastReinforcedAt: '2026-06-02T10:00:00+08:00', supersededBy: null, createdAt: nowIso(), updatedAt: nowIso(),
    },
  ];

  /* ============================================================
     业务方向（纳入范围）+ 整体蒸馏文档（整体蒸馏重构 · 2026-06 改版）
     ------------------------------------------------------------
     定位变更：蒸馏 = 把全部会议纪要里【与业务方向无关的内容/信息/噪音过滤掉】，
       只保留有效信息。判定「有关」的依据 = 管理工作台 · 项目集管理里创建的项目集
       （= 业务方向），它们作为蒸馏的【参考依据 / 纳入范围】展示在左栏。
     整体性蒸馏（非分别蒸馏）：一次蒸馏把全部业务方向一并纳入，产出【唯一一份
       整体蒸馏文档】（全体），而不是围绕每个方向各出一份。文档内每条信息只用
       业务方向做【标签溯源】，标明它落在哪个/哪些方向上——区分项目集是下游
       「战略意图识别」阶段的事，不在蒸馏阶段做。
     下游链路（自上而下战略传导）：
       ① 整体蒸馏文档 → 送入【转换工作台】做业务处理 / 细分领域行业划分；
       ② 规划完成后回到【管理工作台】，在【战略意图识别】时区分不同项目集；
       ③ 同一份战略文档据此识别不同处理逻辑与影响面，完成自上而下传导。
     信号强度（signalType）：降级为每条信息的元数据/权重提示，不驱动晋升/过期。
     ============================================================ */

  /**
   * 业务方向元数据：short 短标签（文档内信息点的方向徽章用）、cls 配色键、north 北极星。
   * ⚠后端契约：真实开发时应取自项目集主数据（pages_portfolios / OB_PORTFOLIOS）。
   */
  const DIRECTION_META = {
    global:  { short: '公司级', cls: 'company', north: '低噪音战略覆盖树 · 全公司唯一战略源' },
    service: { short: '客服自动化', cls: 'service', north: '客户自助率 ≥ 70%' },
    growth:  { short: '增长', cls: 'growth', north: '验证渠道复投 ROI 翻倍' },
  };

  /**
   * 业务方向（蒸馏的「纳入范围 / 参考依据」= 来自项目集管理的各项目集）。
   * 另含一个 kind='global' 的「公司级（跨项目集）」分类——它不是业务方向 / 项目集，
   * 只用于给「业务版图取舍、战略沉淀机制」等跨项目集的公司级内容做标签溯源；
   * 蒸馏页左栏的「业务方向」只列 kind='portfolio' 的项目集，不把它当成一个方向并列展示。
   * @typedef {Object} StrategyDirection
   * @property {string}  id     id（'global' 公司级 / 项目集 id）  // ⚠后端契约：项目集 id
   * @property {string}  name   显示名（「公司级（跨项目集）」/ 项目集名）
   * @property {string}  short  短标签（信息点溯源徽章）
   * @property {string}  cls    配色键（company 中性 / service / growth）
   * @property {string}  owner  负责人（项目集负责人 / 「管理层」）
   * @property {string}  north  北极星
   * @property {string}  source 来源（「跨项目集 · 公司级」/「项目集管理」）
   * @property {'global'|'portfolio'} kind  种类（portfolio=真业务方向；global=公司级分类）
   */
  const DIRECTIONS = [
    { id: 'global', name: '公司级（跨项目集）', owner: '管理层', kind: 'global', source: '跨项目集 · 公司级', ...DIRECTION_META.global },
    ...PORTFOLIOS.map((p) => ({ id: p.id, name: p.name, owner: p.owner, kind: 'portfolio', source: '项目集管理', ...DIRECTION_META[p.id] })),
  ];

  /**
   * 整体蒸馏文档（全公司唯一一份「活文档」）。把【全部业务方向】纳入，对选定时间窗内散落在
   * 会议纪要里的发言整体扫描，过滤掉与业务方向无关的内容/噪音，只保留有效信息，按议题聚合。
   * 每条信息用 directionIds 做【方向标签溯源】（它落在哪个/哪些业务方向上）；区分项目集是下游
   * 「战略意图识别」的事，不在蒸馏阶段做。
   * @typedef {Object} DistillDoc
   * @property {'empty'|'distilled'|'handed_off'} status
   *           empty=未蒸馏；distilled=已蒸馏待送入转换；handed_off=已送入转换工作台
   * @property {?string} windowFrom      覆盖会议窗起（ISO date）
   * @property {?string} windowTo        覆盖会议窗止
   * @property {number}  meetingCount    本窗收录的会议场次
   * @property {number}  scannedCount    扫描到的候选发言条数（过滤前）
   * @property {number}  noiseFiltered   过滤掉的「与业务方向无关 / 噪音」条数
   * @property {?string} lastDistilledAt 最近一次蒸馏完成时间
   * @property {?string} handoffSessionId 已送入时的转换会话 id（下游链路锚点）
   * @property {?string} handoffAt       送入时间
   * @property {DistillSection[]} sections 议题聚合段
   */
  /**
   * 蒸馏文档内的「议题段」：把同一议题下的有效信息聚合在一起。
   * @typedef {Object} DistillSection
   * @property {string} id
   * @property {string} title    议题名
   * @property {string} summary  该议题下的有效信息汇总（AI 蒸馏摘要）
   * @property {DistillPoint[]} points 逐条信息点（带信号强度 + 方向标签 + 引用溯源）
   */
  /**
   * 信息点：从会议纪要忠实提取的一条有效信息。
   * @typedef {Object} DistillPoint
   * @property {string} id
   * @property {string} text       信息正文
   * @property {string} signalType 信号强度（元数据/权重提示，不再驱动晋升）
   * @property {string[]} directionIds 方向标签溯源（落在哪个/哪些业务方向上；对应 DIRECTIONS.id）
   * @property {Array<{minuteId:string,date:string,quote:string}>} citations 引用溯源
   */
  // 整体蒸馏文档：单数据源（db.doc）。原型种子为「已蒸馏待送入」态，便于演示送入转换。
  const DISTILL_DOC = {
    status: 'distilled',
    windowFrom: '2026-03-01', windowTo: '2026-06-01', meetingCount: 42,
    scannedCount: 124, noiseFiltered: 112,
    lastDistilledAt: '2026-06-01T08:40:00+08:00',
    handoffSessionId: null, handoffAt: null,
    sections: [
      {
        id: 'sec-portfolio', title: '业务版图取舍',
        summary: '本周期高层对各业务线进退取舍的口径：顶层以低噪音战略覆盖树发布，存量业务多为「维持/观望」，无新增大举进入。',
        points: [
          { id: 'p-1', text: '顶层战略以低噪音战略覆盖树发布，证据全部留在战略基线供回溯。', signalType: 'decision', directionIds: ['global'],
            citations: [{ minuteId: 'minute-2026-0601-01', date: '2026-06-01', quote: '低噪音节点发布，引用证据留在战略基线供管理层核验。' }] },
          { id: 'p-2', text: '少儿编程线维持现状，不追加投入也不收缩，等政策面再明朗。', signalType: 'repeated', directionIds: ['global'],
            citations: [
              { minuteId: 'minute-2026-0408-01', date: '2026-04-08', quote: '少儿编程先维持，等政策面再明朗一点。' },
              { minuteId: 'minute-2026-0422-01', date: '2026-04-22', quote: '编程线不动，保留火种。' },
            ] },
          { id: 'p-3', text: '出海东南亚市场暂不进入，保持每季度一次桌面研究。', signalType: 'mention', directionIds: ['global'],
            citations: [{ minuteId: 'minute-2026-0301-01', date: '2026-03-01', quote: '东南亚先看着，一季度让战略部出一页纸研究就够了。' }] },
        ],
      },
      {
        id: 'sec-growth', title: '增长曲线与预算',
        summary: '对第二增长曲线与投放预算的取向：聚焦已验证方向、按季度核验 ROI，预算向已验证渠道集中。',
        points: [
          { id: 'p-4', text: '职业教育线作为第二增长曲线，预算按季度核验 ROI。', signalType: 'resource_followup', directionIds: ['global', 'growth'],
            citations: [{ minuteId: 'minute-2026-0507-01', date: '2026-05-07', quote: '职教线继续追加投放预算，但每季度看一次 ROI。' }] },
          { id: 'p-5', text: '增长投放预算向已验证转化渠道集中，不再平均分配。', signalType: 'repeated', directionIds: ['growth'],
            citations: [{ minuteId: 'minute-2026-0602-01', date: '2026-06-02', quote: '投放别撒胡椒面，验证过的渠道加码。' }] },
          { id: 'p-6', text: '新渠道须先小预算验证 ROI，跑通再放量。', signalType: 'resource_followup', directionIds: ['growth'],
            citations: [{ minuteId: 'minute-2026-0525-01', date: '2026-05-25', quote: '新渠道先小钱测，跑通了再加。' }] },
          { id: 'p-7', text: '以「验证渠道复投 ROI」为增长北极星，弱化单纯规模指标。', signalType: 'discussion', directionIds: ['growth'],
            citations: [{ minuteId: 'minute-2026-0518-01', date: '2026-05-18', quote: '别只看量，看复投 ROI。' }] },
        ],
      },
      {
        id: 'sec-service', title: '客服自助化优先级',
        summary: '客服自动化方向本周期的优先级排序与边界：高频异常优先自助化，人工收缩到长尾兜底，对齐 70% 自助率北极星。',
        points: [
          { id: 'p-8', text: '客服自动化以高频异常自助化为第一优先，人工只兜底长尾。', signalType: 'decision', directionIds: ['service'],
            citations: [{ minuteId: 'minute-2026-0609-01', date: '2026-06-09', quote: '客服这边先把高频异常做成自助，人工只留长尾兜底。' }] },
          { id: 'p-9', text: '自助化覆盖率对齐「客户自助率 ≥ 70%」北极星，按月看覆盖进度。', signalType: 'repeated', directionIds: ['service'],
            citations: [{ minuteId: 'minute-2026-0528-01', date: '2026-05-28', quote: '自助率要往 70% 走，按月看进度。' }] },
        ],
      },
      {
        id: 'sec-data', title: '服务数据底座',
        summary: '服务侧数据通道的统一口径：新项目一律对齐工单数据中台。',
        points: [
          { id: 'p-10', text: '服务侧新增项目须先对齐工单数据中台，不再另建数据通道。', signalType: 'resource_followup', directionIds: ['service'],
            citations: [{ minuteId: 'minute-2026-0520-01', date: '2026-05-20', quote: '工单数据统一走中台，新项目不要再开自己的通道。' }] },
        ],
      },
      {
        id: 'sec-org', title: '人机分工演进',
        summary: '一线人工角色的演进方向：从直接答疑转向训练与质检 AI。',
        points: [
          { id: 'p-11', text: '一线人工角色从「答疑」逐步转向「训练与质检 AI」。', signalType: 'discussion', directionIds: ['service'],
            citations: [{ minuteId: 'minute-2026-0603-01', date: '2026-06-03', quote: '客服同学慢慢从答疑转去训练和质检 AI。' }] },
        ],
      },
      {
        id: 'sec-mechanism', title: '战略沉淀机制',
        summary: '对「拿不准的意图」如何处理的口径：先记录观察，多次出现再正式纳入战略。',
        points: [
          { id: 'p-12', text: '弱信号先沉淀观察，反复出现两次以上再纳入正式战略。', signalType: 'discussion', directionIds: ['global'],
            citations: [{ minuteId: 'minute-2026-0601-01', date: '2026-06-01', quote: '拿不准的先记着，多次提到再正式立。' }] },
        ],
      },
    ],
  };

  /* ============================================================
     会议纪要库（专表存储 · 每日定时自动同步入库）
     ------------------------------------------------------------
     定位：蒸馏与日更的【唯一取数来源】。会议纪要由后台每日定时从源系统（飞书妙记 /
       腾讯会议 / 录音转写）拉取，落到专门一张数据库表，按业务方向归类后入库；
       蒸馏（按窗全量）与日更（按日增量）都直接从本表取数，不临时调外部 API。
     ⚠后端契约：本表对应 packages/api-client 的 meeting-minutes 资源；定时同步为
       后台 cron（每日 22:00），前端「立即同步」触发一次手动拉取。
     ============================================================ */

  /**
   * 会议纪要文件（专表存储的一行）。
   * @typedef {Object} MeetingMinute
   * @property {string}  id           纪要 id  // ⚠后端契约
   * @property {string}  title        会议标题
   * @property {string}  date         会议日期 (ISO date)
   * @property {string}  meetingType  会议类型（高层例会/项目评审/专题讨论/周会/复盘）
   * @property {string}  directionId  归属业务方向（项目集 id / 'global'）  // ⚠后端契约：按会议主题/参与项目映射
   * @property {string}  source       来源系统（飞书妙记/腾讯会议/录音转写）
   * @property {number}  charCount    字符量（蒸馏 token 预估依据）
   * @property {'synced'|'pending'|'failed'} syncStatus 入库状态
   * @property {?string} syncedAt     入库时间
   * @property {boolean} usedInDistill 是否已被某次蒸馏收录
   * @property {boolean} usedInDaily   是否已被日更增量收录
   * @property {string}  excerpt      入库正文摘录（详情预览用；全文存对象存储）
   */
  const MEETING_MINUTES = [
    { id: 'minute-2026-0616-01', title: '今晨临时拉通会', date: '2026-06-16', meetingType: '专题讨论', directionId: 'global', source: '腾讯会议', charCount: 0, syncStatus: 'pending', syncedAt: null, usedInDistill: false, usedInDaily: false, excerpt: '今日新会议，待今晚定时同步入库。' },
    { id: 'minute-2026-0615-02', title: '客服周会 · 自助化进展', date: '2026-06-15', meetingType: '周会', directionId: 'service', source: '飞书妙记', charCount: 12400, syncStatus: 'synced', syncedAt: '2026-06-15T22:00:00+08:00', usedInDistill: false, usedInDaily: false, excerpt: '本周自助化覆盖率环比 +3pt，长尾工单仍需人工兜底。' },
    { id: 'minute-2026-0615-01', title: '高层战略例会（6 月中）', date: '2026-06-15', meetingType: '高层例会', directionId: 'global', source: '飞书妙记', charCount: 31800, syncStatus: 'synced', syncedAt: '2026-06-15T22:00:00+08:00', usedInDistill: false, usedInDaily: false, excerpt: '复盘各业务线进展，未有重大战略变更；职教线 ROI 达标，继续。' },
    { id: 'minute-2026-0609-01', title: '客服自动化专题', date: '2026-06-09', meetingType: '专题讨论', directionId: 'service', source: '飞书妙记', charCount: 18600, syncStatus: 'synced', syncedAt: '2026-06-09T22:00:00+08:00', usedInDistill: true, usedInDaily: true, excerpt: '客服这边先把高频异常做成自助，人工只留长尾兜底。' },
    { id: 'minute-2026-0603-01', title: '客服人机分工讨论', date: '2026-06-03', meetingType: '专题讨论', directionId: 'service', source: '腾讯会议', charCount: 9200, syncStatus: 'synced', syncedAt: '2026-06-03T22:00:00+08:00', usedInDistill: true, usedInDaily: false, excerpt: '客服同学慢慢从答疑转去训练和质检 AI。' },
    { id: 'minute-2026-0602-01', title: '增长投放复盘', date: '2026-06-02', meetingType: '复盘', directionId: 'growth', source: '飞书妙记', charCount: 14100, syncStatus: 'synced', syncedAt: '2026-06-02T22:00:00+08:00', usedInDistill: true, usedInDaily: false, excerpt: '投放别撒胡椒面，验证过的渠道加码。' },
    { id: 'minute-2026-0601-01', title: '顶层战略发布评审', date: '2026-06-01', meetingType: '高层例会', directionId: 'global', source: '飞书妙记', charCount: 28900, syncStatus: 'synced', syncedAt: '2026-06-01T22:00:00+08:00', usedInDistill: true, usedInDaily: false, excerpt: '低噪音节点发布，引用证据留在战略基线供管理层核验。' },
    { id: 'minute-2026-0528-01', title: '自助率月度对齐', date: '2026-05-28', meetingType: '项目评审', directionId: 'service', source: '腾讯会议', charCount: 10700, syncStatus: 'synced', syncedAt: '2026-05-28T22:00:00+08:00', usedInDistill: true, usedInDaily: false, excerpt: '自助率要往 70% 走，按月看进度。' },
    { id: 'minute-2026-0525-01', title: '新渠道验证讨论', date: '2026-05-25', meetingType: '专题讨论', directionId: 'growth', source: '飞书妙记', charCount: 8800, syncStatus: 'synced', syncedAt: '2026-05-25T22:00:00+08:00', usedInDistill: true, usedInDaily: false, excerpt: '新渠道先小钱测，跑通了再加。' },
    { id: 'minute-2026-0520-01', title: '工单数据中台对齐', date: '2026-05-20', meetingType: '项目评审', directionId: 'service', source: '飞书妙记', charCount: 16300, syncStatus: 'synced', syncedAt: '2026-05-20T22:00:00+08:00', usedInDistill: true, usedInDaily: false, excerpt: '工单数据统一走中台，新项目不要再开自己的通道。' },
    { id: 'minute-2026-0518-01', title: '增长指标口径会', date: '2026-05-18', meetingType: '专题讨论', directionId: 'growth', source: '腾讯会议', charCount: 7600, syncStatus: 'synced', syncedAt: '2026-05-18T22:00:00+08:00', usedInDistill: true, usedInDaily: false, excerpt: '别只看量，看复投 ROI。' },
    { id: 'minute-2026-0512-01', title: '录音转写（质量不足）', date: '2026-05-12', meetingType: '周会', directionId: 'service', source: '录音转写', charCount: 0, syncStatus: 'failed', syncedAt: null, usedInDistill: false, usedInDaily: false, excerpt: '转写置信度过低，已标记失败，等待重试或人工补录。' },
    { id: 'minute-2026-0507-01', title: '职教线预算评审', date: '2026-05-07', meetingType: '高层例会', directionId: 'global', source: '飞书妙记', charCount: 22400, syncStatus: 'synced', syncedAt: '2026-05-07T22:00:00+08:00', usedInDistill: true, usedInDaily: false, excerpt: '职教线继续追加投放预算，但每季度看一次 ROI。' },
    { id: 'minute-2026-0422-01', title: '编程线季度复盘', date: '2026-04-22', meetingType: '复盘', directionId: 'global', source: '腾讯会议', charCount: 13500, syncStatus: 'synced', syncedAt: '2026-04-22T22:00:00+08:00', usedInDistill: true, usedInDaily: false, excerpt: '编程线不动，保留火种。' },
    { id: 'minute-2026-0408-01', title: '业务版图讨论', date: '2026-04-08', meetingType: '高层例会', directionId: 'global', source: '飞书妙记', charCount: 19800, syncStatus: 'synced', syncedAt: '2026-04-08T22:00:00+08:00', usedInDistill: true, usedInDaily: false, excerpt: '少儿编程先维持，等政策面再明朗一点。' },
    { id: 'minute-2026-0301-01', title: '出海桌面研究会', date: '2026-03-01', meetingType: '专题讨论', directionId: 'global', source: '飞书妙记', charCount: 11200, syncStatus: 'synced', syncedAt: '2026-03-01T22:00:00+08:00', usedInDistill: true, usedInDaily: false, excerpt: '东南亚先看着，一季度让战略部出一页纸研究就够了。' },
  ];

  /* 同步元数据（每日 22:00 定时；前端可手动「立即同步」触发一次） */
  const MINUTES_SYNC = {
    schedule: '每日 22:00 自动同步',
    source: '飞书妙记 · 腾讯会议 · 录音转写',
    lastSyncAt: '2026-06-15T22:00:00+08:00',
    lastSyncCount: 2,
    nextSyncAt: '2026-06-16T22:00:00+08:00',
    status: 'healthy',
  };

  // 可变副本（写操作作用于此）
  const db = {
    runs: clone(DISTILL_RUNS),
    baseline: clone(BASELINE_ITEMS),
    pfBaseline: clone(PF_BASELINE_ITEMS),
    docs: clone(DISTILL_DOC),
    minutes: clone(MEETING_MINUTES),
    minutesSync: clone(MINUTES_SYNC),
  };

  const isMgr = () => ME.canCharter === true;

  /* 蒸馏预估：按区间天数与范围粗估命中会议 / token / 费用（对齐 handlers.distillEstimate 口径）。 */
  function distillEstimate(scope, dateFrom, dateTo) {
    const days = Math.max(1, Math.round((new Date(dateTo) - new Date(dateFrom)) / 86400000));
    const weeks = Math.max(1, Math.round(days / 7));
    const meetingCount = weeks * (scope === 'global' ? 6 : 2);
    const estTokens = meetingCount * 4500;
    const estCostYuan = (estTokens / 1000 * 0.6).toFixed(2);
    return { scope, dateFrom, dateTo, meetingCount, estTokens, estCostYuan };
  }

  // 基线列表项 = 详情去掉 citations（对齐 handlers.baselineListItem）
  const listItem = (it) => { const rest = { ...it }; delete rest.citations; return rest; }; // 防 Babel-standalone 多脚本 _excluded 冲突：不用 rest 解构
  // 非管理层看不到引用原文：quote 置空、locked=true
  const detailForRole = (it) => isMgr() ? it : ({ ...it, citations: it.citations.map((c) => ({ ...c, quote: null, locked: true })) });

  const delay = (v, ms = 120) => new Promise((res) => setTimeout(() => res(v), ms));

  /* ============ api shim（战略蒸馏部分）============ */
  const strategyApi = {
    getMe: () => delay(clone(ME)),
    getPortfolios: () => delay({ items: clone(PORTFOLIOS) }),
    getStrategyDistillationCosts: () => delay(clone(DISTILL_COSTS)),

    listStrategyDistillationRuns: (params = {}) => {
      let items = db.runs.filter((r) => (!params.scope || r.scope === params.scope) && (!params.portfolioId || r.portfolioId === params.portfolioId));
      return delay({ items: clone(items) });
    },

    estimateStrategyDistillationRun: ({ dateFrom, dateTo }) => delay(distillEstimate('global', dateFrom, dateTo), 200),

    /* 发起整体蒸馏：固定 scope='global'（纳入全部业务方向、过滤无关噪音），不再按方向分别发起。 */
    createStrategyDistillationRun: ({ dateFrom, dateTo }) => {
      const est = distillEstimate('global', dateFrom, dateTo);
      const runId = `distill-run-${db.runs.length + 1}`;
      db.runs.unshift({
        runId, scope: 'global', portfolioId: null,
        dateFrom, dateTo, status: 'running',
        pull: { completed: 0, total: est.meetingCount, failedWindows: [] },
        extract: { completed: 0, total: est.meetingCount, failedWindows: [] },
        fold: { completed: 0, total: 1, failedWindows: [] },
        meetingCount: est.meetingCount, actualCostYuan: '0',
        createdAt: nowIso(), updatedAt: nowIso(), startedAt: nowIso(), finishedAt: null,
      });
      /* 原型简化：发起即视作蒸馏完成——把整体蒸馏文档翻为 distilled、写入本次窗口/场次/过滤量，
         让用户立刻看到「空 → 文档生成」的反馈。真后端走异步 run，文档在 fold 完成后落库。 */
      const doc = db.docs;
      if (doc) {
        doc.status = doc.status === 'handed_off' ? 'handed_off' : 'distilled';
        doc.windowFrom = dateFrom; doc.windowTo = dateTo;
        doc.meetingCount = est.meetingCount; doc.lastDistilledAt = nowIso();
        const kept = doc.sections.reduce((sum, s) => sum + s.points.length, 0);
        doc.scannedCount = est.meetingCount * 3 + kept;
        doc.noiseFiltered = doc.scannedCount - kept;
      }
      return delay({ runId, status: 'queued', message: 'distillation run queued' });
    },

    /* ===== 整体蒸馏文档（单数据源）===== */
    // 业务方向库（= 公司整体 + 各项目集；作为「过滤参考依据 / 纳入范围」展示，非分别蒸馏目标）
    listStrategyDirections: () => delay({ items: clone(DIRECTIONS) }),
    // 整体蒸馏文档（全公司唯一一份；无入参）
    getStrategyDistillDoc: () => delay(clone(db.docs)),
    // 送入转换工作台：把整体蒸馏文档移交为转换会话的前置输入（生成会话 id 作为下游链路锚点）
    // ⚠后端契约：真实应为 POST /strategy-distillation/doc/handoff → 创建/绑定转换会话，回执 sessionId
    handoffStrategyDistillDoc: () => {
      const doc = db.docs;
      if (doc && doc.status === 'distilled') {
        doc.status = 'handed_off';
        doc.handoffSessionId = `conv-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;
        doc.handoffAt = nowIso();
      }
      return delay(doc ? { status: doc.status, sessionId: doc.handoffSessionId } : null);
    },

    /* ===== 会议纪要库（蒸馏/日更的取数来源）===== */
    // 同步状态（含库内总数派生）
    getMeetingMinutesSync: () => delay({ ...clone(db.minutesSync), totalCount: db.minutes.length }),
    // 纪要列表：按业务方向 / 日期窗 / 入库状态 / 取数情况过滤；按日期倒序
    listMeetingMinutes: (params = {}) => {
      let items = db.minutes
        .filter((m) => !params.directionId || params.directionId === 'all' || m.directionId === params.directionId)
        .filter((m) => !params.dateFrom || m.date >= params.dateFrom)
        .filter((m) => !params.dateTo || m.date <= params.dateTo)
        .filter((m) => !params.syncStatus || params.syncStatus === 'all' || m.syncStatus === params.syncStatus)
        .filter((m) => params.usage === undefined || params.usage === 'all'
          || (params.usage === 'used' && (m.usedInDistill || m.usedInDaily))
          || (params.usage === 'unused' && !m.usedInDistill && !m.usedInDaily));
      items = items.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
      return delay({ items: clone(items) });
    },
    getMeetingMinute: (id) => delay(clone(db.minutes.find((m) => m.id === id) || null)),
    // 立即同步：把待入库（pending）翻为已入库、回填字符量与时间，刷新同步元数据
    // ⚠后端契约：真实为 POST /meeting-minutes/sync → 触发一次源系统拉取，回执本次新增数
    syncMeetingMinutesNow: () => {
      const pending = db.minutes.filter((m) => m.syncStatus === 'pending');
      pending.forEach((m) => { m.syncStatus = 'synced'; m.syncedAt = nowIso(); m.charCount = 8000 + Math.round(Math.random() * 20000); });
      db.minutesSync.lastSyncAt = nowIso();
      db.minutesSync.lastSyncCount = pending.length;
      return delay({ syncedCount: pending.length, totalCount: db.minutes.length });
    },

    listStrategyBaselineItems: (params = {}) => {
      const source = params.portfolioId
        ? db.pfBaseline.filter((it) => it.portfolioId === params.portfolioId)
        : db.baseline;
      const items = source
        .filter((it) => !params.month || it.month === params.month)
        .filter((it) => !params.signalType || it.signalType === params.signalType)
        .filter((it) => !params.status || it.status === params.status)
        .map(listItem);
      return delay({ items: clone(items) });
    },

    getStrategyBaselineItem: (id) => {
      const hit = db.baseline.find((r) => r.id === id) || db.pfBaseline.find((r) => r.id === id);
      return delay(hit ? detailForRole(clone(hit)) : null);
    },

    getStrategyBaselineEvidence: (id) => {
      const hit = db.baseline.find((r) => r.id === id) || db.pfBaseline.find((r) => r.id === id);
      return delay({ itemId: id, citations: hit ? clone(hit.citations) : [] });
    },

    promoteStrategyBaselineItem: (id) => {
      const hit = db.baseline.find((r) => r.id === id) || db.pfBaseline.find((r) => r.id === id);
      if (hit) hit.status = 'active';
      return delay({ id, status: 'active' });
    },

    clearStrategyBaselineItem: (id) => {
      const hit = db.baseline.find((r) => r.id === id) || db.pfBaseline.find((r) => r.id === id);
      if (hit) hit.status = 'expired';
      return delay({ id, status: 'expired' });
    },
  };

  // 增量合并到 window.api（后续阶段在同一对象上继续扩展转换/日更等方法）
  window.api = Object.assign(window.api || {}, strategyApi);
})();
