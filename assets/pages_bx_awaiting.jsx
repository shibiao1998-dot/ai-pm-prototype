/* ============================================================
   介入工作台 · 人审 awaiting 卡点队列（pages_bx_awaiting.jsx）  路由 `awaiting`
   ------------------------------------------------------------
   【本页是「介入工作台」与「待人处理队列」的融合体 —— 二者本质相同：
     AI 在既定规则内自治推进，某处触达边界 → 对应图在 interrupt 闸门暂停（awaiting-human）
     → 汇聚到这条统一队列等待人裁定 → 人提交处置经 resume 通道回灌图 → 图恢复续跑。
   旧的组合级「介入工作台 intervene」已被本页覆盖删除（去重），不再两个雷同待办列表并存。
   每条事项同时承载两层视图：
     · 运行层（awaiting 框架）：run_id / thread_id / graph / node / gate_kind / prompt_payload
       + 暂停→恢复状态机（awaiting → resuming → running）。
     · 决策层（介入框架）：边界原因 / AI 已做动作 / 影响面 / AI 建议 / 系统级规则沉淀。
   依赖：components.jsx、doc_kit.jsx（Doc* 处置档案套件）、pages_b2_strategy.jsx（FeedbackEntry）、
        pages_b1.css（ivx-* / disp-* / iv-ai 样式）、pages_bx_awaiting.css。

   /* ============================================================
      页面契约（Page Contract）
      ------------------------------------------------------------
      ① 上游入口：后端 SSE 持续下发 `awaiting-human` 暂停信号（图在闸门处暂停等待人裁定）。
         ⚠后端契约: SSE 事件 awaiting-human payload={gate_id,node,gate_kind,prompt_payload}
         本页订阅该事件，把每条信号映射为 AwaitingItem 入队（mock 用定时器模拟一条实时滑入）。
      ② 下游出口：
         - 点队列项底部 / 抽屉「前往专属处置」→ 跳三类闸门各自的处置内页，携带 {gate_id,gate_kind,run_id}：
             review_kapian → 'p-kapian'（卡点处置）  board_decide → 'opinion'（意见分析池）  project_lt80 → 'charter'（立项审批）
         - 处置后经 ⚠后端契约: POST /api/pipeline-runs/{run_id}/resume 回灌图，解除暂停。
         - 规则沉淀 → 'rules'（送治理确认）。
      ③ 页内数据流（主链路）：
         SSE awaiting-human → enqueue(AwaitingItem, run=awaiting)
           → 选中 → 抽屉展示 prompt_payload + 边界原因 + AI 已做 + 影响面 + AI 建议 + 规则沉淀
           → 选决策 + 填处置意见 → arm（二步确认意向）→ confirm
           → runReduce(awaiting,'submit')=resuming（经 resume 通道回灌图）
           → runReduce(resuming,'acked')=running → 出队 + Toast
      ④ 后端契约点：SSE awaiting-human（收态）；POST /api/pipeline-runs/{run_id}/resume（恢复）；规则沉淀送治理。
      ⑤ 不变量：三类闸门共享同一套暂停/恢复底座（状态机仅 awaiting/resuming/running 三态）；
         本页只做总队列 + 进入入口 + 恢复续跑底座，三类各自详细处置在对应内页。
   ============================================================ */

/* ============================================================
   ① 数据模型层（@typedef）
   ============================================================ */

/**
 * @typedef {Object} AwaitingItem  统一待人处理事项（一条 awaiting-human 暂停信号 + 决策档案）
 * @property {string} run_id        流水线运行 id（一次 pipeline-run）
 * @property {string} thread_id     线程标识（恢复回灌的定位键）
 * @property {('G_AICEO'|'G_MASTER'|'G_SUB')} graph  卡在哪张图
 * @property {string} node          卡在该图的具体节点名
 * @property {('project_lt80'|'review_kapian'|'board_decide')} gate_kind  闸门类型（canon 三类·三色标）
 * @property {Object} prompt_payload  闸门下发的上下文对象（结构随 gate_kind 不同）
 * @property {string} paused_at     暂停时刻
 * @property {string} waited        等待时长（派生展示值）
 * @property {string} project       所属项目 / 决策域（沿用 intervene 的项目维度）
 * @property {string} pid           项目 / 候选编号
 * @property {('高'|'中'|'低')} urgency  紧急度
 * @property {{kind:('threshold'|'gap'|'exhausted'|'mandate'),why:string,rule:{id:string,name:string}}} boundary  边界原因（为何 AI 不能自治闭环）
 * @property {{act:string,actor:string,when:string,desc:string,basis?:string}[]} aiDone  AI 已做动作（规则内自治）
 * @property {Object[]} impactStats 影响面指标
 * @property {Object[]} impactList  影响面要点
 * @property {string} ai            AI 处置建议
 * @property {{kind:('optimize'|'create'|'keep'),rule:string,effect:string}} fix  系统级规则沉淀
 * @property {string} intro         该闸门给人的引导语
 * @property {boolean} [_new]       是否实时滑入的新事项
 */

/** @typedef {('awaiting'|'resuming'|'running')} RunState
 *   awaiting 图在闸门暂停 / resuming 经 resume 回灌中 / running 已恢复续跑 */

/* ---------- 闸门类型（canon 固定枚举，三色标；route=各自处置内页） ----------
   ⚠后端契约: gate_kind 取值与下游路由逐字对齐，禁止自创/改名。 */
const AW_GATE = {
  project_lt80: { label: '立项分数不足 < 80', short: '立项 < 80', icon: 'gauge', c: 'var(--info)',    bg: 'var(--info-bg)',
                  route: 'charter',  dest: '立项审批',  destCode: '立项',
                  desk: '立项综合评分未达门槛的候选，六维打分 + 破格立项 / 留池补强 / 不立项。' },
  review_kapian:{ label: '审核第 3 轮卡点',   short: '审核卡点',  icon: 'alert-triangle', c: 'var(--warning)', bg: 'var(--warning-bg)',
                  route: 'p-kapian', dest: '卡点处置',  destCode: '卡点',
                  desk: '审核连续未通过、AI 自愈耗尽的卡点，逐环往返历史 + 放行 / 修改方向 / 驳回。' },
  /* 新增闸门：目标调整采纳后 AI 圈定批量终止 → 制度保留人工确认（项目集负责人在本队列处置）。
     ⚠后端契约：gate_kind='terminate_confirm'，SSE 同通道下发；确认经 resume 回灌后事务池执行终止。 */
  terminate_confirm: { label: 'AI 圈定待终止确认', short: '终止确认', icon: 'circle-stop', c: 'var(--warning)', bg: 'var(--warning-bg)',
                  route: 'p-claim',  dest: '事务池',    destCode: '终止',
                  desk: '目标调整采纳后 AI 圈定的待终止事务，批量确认 / 逐条复核，确认后执行方限时回收半成品。' },
  board_decide: { label: '意见分析池拍板', short: '意见拍板', icon: 'messages-square', c: 'var(--ai)',      bg: 'var(--ai-soft)',
                  route: 'opinion',  dest: '意见分析池', destCode: 'DS-01',
                  desk: '反馈意见经 AICEO 汇总入池、AI 未落地，由管理者逐条拍板：采纳衍生意图回流 / 驳回不落地。' },
};

/* ---------- 图（graph）元数据 ---------- */
const AW_GRAPH = {
  G_AICEO:  { label: 'AI-CEO 总图', desc: '组合级 · 立项与战略决策' },
  G_MASTER: { label: '母项目图',    desc: '母项目 · 目标拆解与审核' },
  G_SUB:    { label: '子项目图',    desc: '子项目 · 执行与验收' },
};

/* ---------- 边界原因（为何 AI 不能在规则内自治闭环 —— 四种边界，沿用 intervene 口径） ---------- */
const AW_BK = {
  threshold: { label: '阈值超限', icon: 'gauge', c: 'var(--warning)', bg: 'var(--warning-bg)' },
  gap:       { label: '规则盲区', icon: 'puzzle', c: 'var(--info)', bg: 'var(--info-bg)' },
  exhausted: { label: '自治上限', icon: 'rotate-ccw', c: 'var(--danger)', bg: 'var(--danger-bg)' },
  mandate:   { label: '制度保留', icon: 'shield-check', c: 'var(--text-500)', bg: 'var(--neutral-bg)' },
};

/* ---------- 各闸门的处置决策（人在续跑前选的裁定；提交后都经 resume 回灌图） ---------- */
const AW_DECISIONS = {
  review_kapian: [
    { k: 'pass',      label: '放行续跑',   variant: 'primary' },
    { k: 'direction', label: '给修改方向', variant: 'secondary' },
    { k: 'reject',    label: '驳回返工',   variant: 'danger' },
  ],
  board_decide: [
    { k: 'adopt',  label: '拍板采纳', variant: 'primary' },
    { k: 'return', label: '退回再议', variant: 'secondary' },
  ],
  terminate_confirm: [
    { k: 'confirm', label: '确认批量终止', variant: 'primary' },
    { k: 'review',  label: '逐条复核后再定', variant: 'secondary' },
    { k: 'keep',    label: '驳回圈定 · 继续执行', variant: 'danger' },
  ],
  project_lt80: [
    { k: 'charter', label: '破格立项', variant: 'primary' },
    { k: 'hold',    label: '留池补强', variant: 'secondary' },
    { k: 'drop',    label: '不立项',   variant: 'danger' },
  ],
};

/* ============================================================
   ② 状态机 / 数据流转（显式 transition map + reducer + 派生纯函数）
   ============================================================ */
const RUN_STATE = { awaiting: 'awaiting', resuming: 'resuming', running: 'running' };
const RUN_TRANSITIONS = {
  awaiting: { submit: 'resuming' }, // 人提交处置 → 经 resume 通道回灌图（POST /resume）
  resuming: { acked: 'running' },   // 后端回灌完成 ack → 图恢复续跑
  running:  {},                     // 终态
};
/** runReduce — 纯函数：给定当前态与动作，返回下一态（非法动作保持原态） */
function runReduce(state, action) {
  const next = RUN_TRANSITIONS[state] && RUN_TRANSITIONS[state][action];
  return next || state;
}
/** 状态机展示阶序 */
const RUN_FLOW = [
  { phase: 'awaiting', label: '暂停', en: 'awaiting' },
  { phase: 'resuming', label: '恢复中', en: 'resuming' },
  { phase: 'running',  label: '续跑', en: 'running' },
];
/** deriveWaited — 由 paused_at 派生「已等待」（演示直接回传；真实 = now - paused_at 格式化）。 */
function deriveWaited(item) { return item.waited; }
/** waitedToMin — 把等待时长粗解析为分钟用于排序（纯函数）。 */
function waitedToMin(w) {
  let m = 0;
  const h = /(\d+)\s*h/.exec(w); const mm = /(\d+)\s*m/.exec(w);
  if (h) m += parseInt(h[1], 10) * 60;
  if (mm) m += parseInt(mm[1], 10);
  if (/刚刚/.test(w)) m = 0;
  return m;
}
/** gateNavigate — 跳各闸门专属处置内页。本页是组合级（workbench），下游 'p-' 前缀为项目内页，
 *  需经 __crumbNav 切到 project 外壳；非 p- 路由（charter/rules）保持工作台外壳。 */
function gateNavigate(onNavigate, route, payload) {
  if (onNavigate) onNavigate(route, payload);
  if (route && route.indexOf('p-') === 0 && window.__crumbNav) window.__crumbNav(route);
}

/* ============================================================
   ③ Mock 数据（强类型 · 符合 AwaitingItem）
   覆盖：三类 gate_kind / 三张图 / 四种 boundary / 不同等待时长 各 ≥1。
   ⚠后端契约: 真实由 SSE awaiting-human 推送，逐条映射为 AwaitingItem。
   ============================================================ */
/** @type {AwaitingItem[]} */
const AW_ITEMS = [
  /* AI 圈定待终止 → 项目集负责人确认（与事务池「AI 圈定待终止（4）」及负责人消息 N-020 同源闭环）。
     ⚠后端契约：items 按当前登录人的项目集（pf）过滤下发——负责人只见本项目集队列，数据隔离在服务端完成。 */
  { run_id: 'RUN-7F3C55', thread_id: 'th_sub_0129_tp', graph: 'G_SUB', node: '执行事务池 · 批量终止确认节点',
    gate_kind: 'terminate_confirm', paused_at: '今日 11:51', waited: '1h 05m',
    project: '客服知识中枢重构', pid: 'PRJ-2026-0129', pf: 'service', urgency: '高',
    prompt_payload: { 来源: 'OP-341 · 意见池拍板（范围收窄至知识条目管理）', 圈定事务: '4 条 · 执行中 2（T-210 / T-211）· 未开始 2（T-207 / T-209）', 处置默认: '执行中需人工确认；未开始随确认自动终止', 影响: '确认前 4 条全部挂起，不再派发 / 认领' },
    boundary: { kind: 'mandate', why: '批量终止会剔除阶段汇聚成绩、影响共创方在途工作，规则强制保留人工确认，AI 不自动执行。', rule: { id: 'R-TERM-CONFIRM', name: '批量终止人工确认' } },
    aiDone: [
      { act: '解析目标调整影响面', actor: 'AI 执行官', when: '11:48', desc: '按采纳结论比对在途事务与收窄后范围，命中 4 条不再属于本项目集范围。', basis: 'OP-341 拍板结论 · 事务-目标关联图' },
      { act: '圈定终止候选并分级', actor: 'AI 执行官', when: '11:50', desc: '2 条执行中标记「需人工确认」，2 条未开始标记「随确认自动终止」；已生成逐条影响说明。' },
      { act: '投递负责人消息 · 升级人工', actor: '系统', when: '11:51', desc: '按制度保留规则升级项目集负责人，消息已投递至个人消息中心（N-020）。' },
    ],
    impactStats: [{ v: '4', unit: '条', k: '圈定待终止', deltaTone: 'warning' }, { v: '2', unit: '条', k: '执行中 · 需回收半成品' }, { v: '1h 05m', k: '等待确认时长' }],
    impactList: [
      { text: '确认前 4 条事务全部挂起，不再派发 / 认领', icon: 'pause', tone: 'warning' },
      { text: 'T-210 / T-211 执行方将收到终止通知，限时 48h 回报进度与半成品', icon: 'send', tone: 'neutral' },
      { text: '已终止事务从阶段汇聚剔除、不产验收档位', icon: 'calculator', tone: 'neutral' },
    ],
    ai: '建议确认终止全部 4 条：与收窄后范围逐条比对无一保留价值；如对 T-210 / T-211 的在途产出有疑虑，可转事务池逐条复核后再定。',
    fix: { kind: 'keep', rule: '批量终止确认为制度保留人工确认点，不建议自动化。', effect: '—' },
    intro: '目标调整采纳后，AI 已圈定 4 条不再属于本项目集范围的事务并全部挂起。请确认批量终止或转事务池逐条复核，确认经 resume 回灌后由事务池执行收口。' },
  { run_id: 'RUN-7F3A21', thread_id: 'th_sub_0137_a1', graph: 'G_SUB', node: '履约时效 < 4h · 阶段验收节点',
    gate_kind: 'review_kapian', paused_at: '今日 09:34', waited: '3h 12m',
    project: '智能履约调度中台', pid: 'PRJ-2026-0137', urgency: '高',
    prompt_payload: { 审核要素: '实时路况数据源选型', 往返轮次: '第 3 轮 · 连续未通过', 阻断问题: '实时路况字段空值率 100%，时延超标', 起草方: '执行 Agent · 调度域' },
    boundary: { kind: 'exhausted', why: 'AI 验收官已自动重跑验收 2 次、自愈失败，超出「验收自愈」规则的自动放行上限，须人工裁定。', rule: { id: 'R-ACCEPT-LOOP', name: '逐级验收闭环' } },
    aiDone: [
      { act: '自动重跑验收', actor: '验收 Agent', when: '09:12', desc: '按既定脚本重跑两轮，均因实时路况字段缺失而未通过。' },
      { act: '定位根因', actor: '诊断 Agent', when: '09:30', desc: '追溯到事务 T-0312 的数据源未接入实时路况，置信度 0.92。', basis: '验收日志 · 字段空值率 100%' },
      { act: '尝试自愈失败 · 升级人工', actor: '调度 Agent', when: '09:34', desc: '自动补数脚本无可用数据源，自愈耗尽，按规则升级人工裁定。' },
    ],
    impactStats: [{ v: '2', unit: '次', k: '自愈重试已耗尽', deltaTone: 'danger', delta: '阻断中' }, { v: '3h 12m', k: '阶段目标已阻断' }, { v: '2', unit: '个', k: '下游执行事务受阻' }],
    impactList: [{ text: '阶段目标「履约时效 < 4h」被阻断，状态置为受阻', icon: 'target', tone: 'danger' }, { text: '下游 2 个周目标无法推进', icon: 'git-fork', tone: 'warning' }, { text: '关联事务 T-0312 处于挂起，待放行后执行', icon: 'square-check-big', tone: 'neutral' }],
    ai: '建议驳回并要求补充实时路况数据源后重新提交；放行后由 AI 员工自动接入并重跑验收。',
    fix: { kind: 'optimize', rule: '验收自愈失败时自动附「根因数据缺口清单」随退回单下发，由 AI 执行官先行补数再提交，仅缺口无法自动补齐才升级人工。', effect: '同类「数据缺口型」验收失败将由 AI 闭环，预计减少约 70% 同类拍板。' },
    intro: '该要素在子项目图的验收闸门连续 3 轮未通过、AI 自愈耗尽，已在此暂停。请给出裁定（放行 / 修改方向 / 驳回），我会经 resume 通道回灌图。' },

  { run_id: 'RUN-7F3B08', thread_id: 'th_master_0137_m1', graph: 'G_MASTER', node: '调度时效提升 30% · 意见池拍板节点',
    gate_kind: 'board_decide', paused_at: '今日 11:20', waited: '1h 05m',
    project: '智能履约调度中台', pid: 'PRJ-2026-0137', urgency: '中',
    prompt_payload: { 议题: '高峰运力优先级取舍', 备选方案: '2 套 · 保时效优先 / 均摊顺延', 意见池: '7 条意见 · 3 名 AI 员工', 分歧点: '是否牺牲覆盖密度保时效' },
    boundary: { kind: 'gap', why: '两套方案在意见池分歧未收敛，且无「高峰运力优先级」规则可依，自动调度无可行解，须人工拍板。', rule: { id: '—', name: '暂无对应规则' } },
    aiDone: [
      { act: '冲突检测', actor: '调度 Agent', when: '今日 07:58', desc: '识别两条执行事务在 18:00–21:00 高峰争抢同一运力池，自动求解无可行解。', basis: '排期留痕 · 冲突矩阵' },
      { act: '生成两套取舍方案', actor: '调度 Agent', when: '今日 08:02', desc: '已生成「保时效优先」与「均摊顺延」两套方案及影响评估，汇入意见池待人拍板。' },
    ],
    impactStats: [{ v: '2', unit: '条', k: '冲突事务', deltaTone: 'warning' }, { v: '0', unit: '个', k: '自动可行解', deltaTone: 'danger' }, { v: '高峰', k: '冲突时段' }],
    impactList: [{ text: '不裁定则两条事务均被阻塞', icon: 'calendar-clock', tone: 'warning' }, { text: '裁定结论可直接沉淀为高峰运力优先级规则', icon: 'settings-2', tone: 'blue' }],
    ai: '建议优先保障「履约时效」相关事务，另一条顺延 1 天；裁定后可沉淀为高峰运力优先级规则。',
    fix: { kind: 'create', rule: '新增「高峰运力优先级」规则：运力冲突时按所支撑目标层级（阶段 > 周）与紧急度自动排序，仅同级冲突才升级人工。', effect: '高峰期运力冲突由 AI 按规则自动取舍，无需逐次人工裁定。' },
    intro: '母项目图就「高峰运力优先级」在意见池形成两套对立方案、分歧未收敛，已在拍板闸门暂停。请拍板采纳哪套，我会回灌图继续推进。' },

  { run_id: 'RUN-7F2C55', thread_id: 'th_aiceo_cand_0058', graph: 'G_AICEO', node: '供应链风险预警中台 · 立项打分节点',
    gate_kind: 'project_lt80', paused_at: '今日 07:58', waited: '46m',
    project: '组合级 · 立项决策', pid: 'CAND-0058', urgency: '中',
    prompt_payload: { 候选项目: '供应链风险预警中台', 综合评分: '56 / 100', 自动门槛: '≥ 80', 分差: '差 24 分', 薄弱维度: '市场机会 C · 技术可行性 B-' },
    boundary: { kind: 'mandate', why: '综合评分 56 低于自动立项门槛 80，规则刻意保留「未达门槛不自动立项亦不自动淘汰」的人工裁定区间，须人工决定立项 / 留池 / 不立项。', rule: { id: 'R-CHARTER-80', name: '达门槛自动立项' } },
    aiDone: [
      { act: '六维多维分析', actor: '评估 Agent', when: '今日 07:30', desc: '从战略契合 / 市场 / 技术 / 资源 / 风险 / 收益六维打分，综合 56。', basis: '备选池分析 · CAND-0058' },
      { act: '外部调研补强', actor: '调研 Agent', when: '今日 07:45', desc: '经外部调研判断市场尚不成熟，市场机会维评 C。', basis: '外部调研 · Tavily' },
      { act: '门槛判定 · 升级人工', actor: '立项 Agent', when: '今日 07:58', desc: '低于门槛 80 且处人工裁定区间，按 R-CHARTER-80 升级人工。' },
    ],
    impactStats: [{ v: '56', k: '综合评分', deltaTone: 'warning' }, { v: '80', k: '自动门槛' }, { v: '-24', k: '分差', deltaTone: 'danger' }],
    impactList: [{ text: '未达门槛，默认留池每日复盘，不自动立项', icon: 'history', tone: 'neutral' }, { text: '若战略优先可破格立项，将占用算力与人力配额', icon: 'cpu', tone: 'warning' }],
    ai: '外部市场尚不成熟，建议留池补强市场调研后下次复盘；若战略优先可破格立项。',
    fix: { kind: 'keep', rule: '立项门槛为制度刻意保留的人工裁定区间（未达门槛不自动立项），AI 仅负责备齐六维分析与每日复盘。', effect: '此类临界候选长期保留人工裁定，但 AI 把分析做到「一键裁定」。' },
    intro: '该候选在 AI-CEO 总图的立项闸门综合评分 56，低于自动立项门槛 80，已暂停等待人工裁定（破格立项 / 留池补强 / 不立项）。' },

  { run_id: 'RUN-7E9D12', thread_id: 'th_master_0129_m2', graph: 'G_MASTER', node: '客服自助率 ≥ 70% · 拆解审核节点',
    gate_kind: 'review_kapian', paused_at: '昨日 21:10', waited: '12h 10m',
    project: '客服知识中枢重构', pid: 'PRJ-2026-0129', urgency: '中',
    prompt_payload: { 审核要素: '调度域第 2 层目标拆解', 往返轮次: '第 3 轮 · 颗粒度不足', 阻断问题: '阶段目标未拆至可执行周目标', 起草方: '拆解 Agent · 规划域' },
    boundary: { kind: 'exhausted', why: '自动拆解已往返 3 次仍未收敛到周目标层级，超出「自上而下拆解」规则的自动迭代上限，须人工裁定颗粒度。', rule: { id: 'R-DECOMP', name: '理想化状态自上而下拆解' } },
    aiDone: [
      { act: '自动拆解', actor: '拆解 Agent', when: '往返 ×3', desc: '已三次生成阶段目标拆解，每次按上轮意见细化，但颗粒度仍未到周目标层级。', basis: '拆解审核留痕 · 往返记录' },
      { act: '迭代耗尽 · 升级人工', actor: '拆解 Agent', when: '今日 10:02', desc: '自检判定仍为阶段级、达到自动迭代上限，提交人工裁定。' },
    ],
    impactStats: [{ v: '3', unit: '次', k: '拆解往返已耗尽', deltaTone: 'warning' }, { v: '第 2', unit: '层', k: '当前颗粒度' }, { v: '12h 10m', k: '本轮已等待' }],
    impactList: [{ text: '调度域第 2 层无法向下展开为可执行事务', icon: 'git-fork', tone: 'warning' }, { text: '阻塞后续事务派发与 AI 员工调用', icon: 'square-check-big', tone: 'neutral' }],
    ai: '建议退回并指定拆解至周目标层级后再提交。',
    fix: { kind: 'optimize', rule: '拆解规则增加「最小颗粒度=周目标」硬约束与自动迭代上限（2 次）；超限即附颗粒度诊断升级人工，避免无效往返。', effect: '颗粒度不足将被规则前置拦截并自动细化，减少反复往返与人工裁定。' },
    intro: '母项目图的目标拆解在审核闸门第 3 轮仍未收敛到周目标颗粒度、超出自动迭代上限，已暂停等待人工裁定颗粒度。' },

  { run_id: 'RUN-7F4E77', thread_id: 'th_sub_0137_s3', graph: 'G_SUB', node: '多模态自助知识库 · 意见池拍板节点',
    gate_kind: 'board_decide', paused_at: '今日 11:51', waited: '22m',
    project: '客服知识中枢重构', pid: 'PRJ-2026-0129', urgency: '低',
    prompt_payload: { 议题: '自助知识库技术路线', 备选方案: '2 套 · 纯检索 / 检索 + 生成', 意见池: '5 条意见 · 2 名 AI 员工', 分歧点: '生成幻觉风险 vs 覆盖率' },
    boundary: { kind: 'gap', why: '技术路线分歧涉及质量与风险的主观权衡，无既定规则可自动决策，须人工拍板。', rule: { id: '—', name: '暂无对应规则' } },
    aiDone: [
      { act: '汇聚意见池', actor: '知识 Agent', when: '今日 11:40', desc: '收敛 2 名 AI 员工 5 条意见，归纳为「纯检索」与「检索 + 生成」两套路线。', basis: '意见池留痕 · OPN-0137-s3' },
      { act: '风险对照', actor: '风控 Agent', when: '今日 11:48', desc: '已附两套路线的幻觉风险与覆盖率对照，待人拍板。' },
    ],
    impactStats: [{ v: '2', unit: '套', k: '备选路线' }, { v: '5', unit: '条', k: '意见池意见' }, { v: '22m', k: '本轮已等待' }],
    impactList: [{ text: '不拍板则自助知识库技术选型阻塞', icon: 'library', tone: 'warning' }, { text: '拍板结论沉淀为技术选型经验', icon: 'settings-2', tone: 'blue' }],
    ai: '建议采纳「检索 + 生成」并强制接入引用校验以压制幻觉；拍板后回灌图继续。',
    fix: { kind: 'create', rule: '沉淀「自助类知识库默认检索 + 生成 + 引用校验」技术基线，同类选型 AI 按基线自动决策，仅显著偏离才升级人工。', effect: '同类技术路线选型由 AI 按基线自动决策，减少拍板。' },
    intro: '子项目图就「自助知识库技术路线」在意见池形成分歧，已在拍板闸门暂停。请拍板技术路线后我回灌图继续。' },
];

/* 实时事件：加载后从顶部脈冲滑入的一条新 awaiting-human 事项（演示后端刚下发暂停信号）。 */
/** @type {AwaitingItem} */
const AW_NEW = {
  run_id: 'RUN-7F5102', thread_id: 'th_aiceo_cand_0061', graph: 'G_AICEO', node: '智能定价试验台 · 立项打分节点',
  gate_kind: 'project_lt80', paused_at: '刚刚', waited: '刚刚', _new: true,
  project: '组合级 · 立项决策', pid: 'CAND-0061', urgency: '高',
  prompt_payload: { 候选项目: '智能定价试验台', 综合评分: '78 / 100', 自动门槛: '≥ 80', 分差: '差 2 分 · 临界', 薄弱维度: '潜在风险 B- · 资源投入 B' },
  boundary: { kind: 'threshold', why: '综合评分 78 临界未达门槛 80（差 2 分），刚经 SSE 下发暂停信号，须人工裁定是否破格立项。', rule: { id: 'R-CHARTER-80', name: '达门槛自动立项' } },
  aiDone: [
    { act: '六维多维分析', actor: '评估 Agent', when: '刚刚', desc: '综合评分 78，距门槛仅差 2 分，薄弱在潜在风险与资源投入。', basis: '备选池分析 · CAND-0061' },
    { act: '临界告警 · 升级人工', actor: '立项 Agent', when: '刚刚', desc: '处门槛临界区间，按 R-CHARTER-80 经 SSE 下发暂停信号、升级人工裁定。' },
  ],
  impactStats: [{ v: '78', k: '综合评分', deltaTone: 'warning', delta: '临界' }, { v: '80', k: '自动门槛' }, { v: '-2', k: '分差', deltaTone: 'warning' }],
  impactList: [{ text: '临界候选，破格立项可抢占增长窗口', icon: 'trending-up', tone: 'blue' }, { text: '留池则下次复盘补强后再判', icon: 'history', tone: 'neutral' }],
  ai: '分差仅 2 分且属增长重心，建议破格立项并要求首阶段补强风险控制；否则留池补强。',
  fix: { kind: 'keep', rule: '立项门槛为制度保留的人工裁定区间，AI 仅负责备齐六维分析与临界告警。', effect: '临界候选长期保留人工裁定，AI 做到「一键裁定」。' },
  intro: '后端刚经 SSE 下发该暂停信号：候选在立项闸门评分 78、临界未达门槛 80，已暂停等待人工裁定。',
};

/* ============================================================
   ④ UI 组件
   ============================================================ */

/* ---------- 暂停 / 恢复 状态机指示器 ---------- */
function AwStateMachine({ state, compact }) {
  const order = { awaiting: 0, resuming: 1, running: 2 };
  const cur = order[state];
  return (
    <div className={`aw-sm${compact ? ' is-compact' : ''}`}>
      {RUN_FLOW.map((f, i) => {
        const s = i < cur ? 'done' : i === cur ? 'active' : 'todo';
        return (
          <React.Fragment key={f.phase}>
            {i > 0 && <span className="aw-sm-conn" data-on={i <= cur} />}
            <div className="aw-sm-step" data-s={s} data-phase={f.phase}>
              <span className="aw-sm-node">
                {s === 'done'
                  ? <Icon name="check" size={14} color="#fff" />
                  : f.phase === 'resuming' && s === 'active'
                    ? <span className="aw-sm-spin" />
                    : f.phase === 'running' && s === 'active'
                      ? <Icon name="check" size={14} color="#fff" />
                      : f.phase === 'awaiting'
                        ? <Icon name="pause" size={13} color={s === 'active' ? 'var(--warning)' : 'var(--text-400)'} />
                        : <Icon name={f.phase === 'resuming' ? 'rotate-cw' : 'play'} size={13} color="var(--text-400)" />}
              </span>
              <span className="aw-sm-main">
                <span className="aw-sm-k">{f.label}</span>
                <span className="aw-sm-en mono">{f.en}</span>
              </span>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

/* ---------- 队列项卡片（融合：闸门徽章 + 图 + run/thread + 边界原因 + AI 建议） ---------- */
function AwItem({ item, selected, onSelect }) {
  const g = AW_GATE[item.gate_kind];
  const bk = AW_BK[item.boundary.kind];
  return (
    <button className={`aw-item${item._new ? ' is-new' : ''}`} data-sel={selected} onClick={() => onSelect(item)}>
      <span className="aw-item-bar" style={{ background: g.c }} />
      <div className="aw-item-main">
        <div className="aw-item-top">
          <span className="aw-gate" style={{ color: g.c, background: g.bg }}><Icon name={g.icon} size={13} color={g.c} />{g.label}</span>
          <span className="aw-graph"><Icon name="git-fork" size={12} color="var(--text-500)" />{item.graph}</span>
          <span className="aw-item-node">{item.node}</span>
          {item._new && <span className="aw-new-tag">新</span>}
          <span className="aw-item-waited"><Icon name="clock" size={13} color="var(--text-400)" />{deriveWaited(item)}</span>
        </div>
        <div className="aw-item-ids">
          <span className="aw-pause"><span className="aw-pause-dot" />awaiting-human</span>
          <span className="aw-id-chip"><Icon name="hash" size={11} color="var(--text-400)" />run <span className="mono">{item.run_id}</span></span>
          <span className="aw-id-chip"><Icon name="git-branch" size={11} color="var(--text-400)" />{item.thread_id}</span>
          <span className="aw-item-paused"><Icon name="pause" size={11} color="var(--text-400)" />暂停于 <span className="mono">{item.paused_at}</span></span>
        </div>
        <div className="ivx-why-line"><Icon name="git-pull-request-arrow" size={13} color={bk.c} /><span className="ivx-why-label">为何需要你</span><span className="aw-bk-inline" style={{ color: bk.c, background: bk.bg }}>{bk.label}</span>{item.boundary.why}</div>
        {item.boundary.rule.id && item.boundary.rule.id !== '—' && (
          <div className="aw-trigger-rule"><Icon name="scale" size={12} color="var(--text-400)" />触发规则<span className="mono">{item.boundary.rule.id}</span><span className="aw-trigger-rule-n">· {item.boundary.rule.name}</span></div>
        )}
        <div className="iv-ai"><Icon name="sparkles" size={14} color="var(--ai)" /><span className="iv-ai-label">AI 建议</span>{item.ai}</div>
      </div>
      <span className="aw-item-side">
        <span className="iv-urg" data-u={item.urgency}>{item.urgency}</span>
        <Icon name="chevron-right" size={18} color={selected ? 'var(--blue-primary)' : 'var(--text-400)'} />
      </span>
    </button>
  );
}

/* ---------- 队列项骨架 ---------- */
function AwSkel() {
  return (
    <div className="aw-item" style={{ cursor: 'default' }}>
      <span className="aw-item-bar" style={{ background: 'var(--divider)' }} />
      <div className="aw-item-main">
        <div style={{ display: 'flex', gap: 10 }}><Skel w={120} h={14} /><Skel w={80} h={14} /><Skel w={180} h={14} /></div>
        <div style={{ display: 'flex', gap: 10, marginTop: 12 }}><Skel w={110} h={12} /><Skel w={130} h={12} /></div>
        <Skel w="86%" h={12} style={{ marginTop: 12 }} />
        <Skel w="60%" h={12} style={{ marginTop: 10 }} />
      </div>
    </div>
  );
}

/* ---------- 抽屉处置档案体（只读 · 融合运行层 + 决策层，用 doc_kit 拼装） ----------
   顶部嵌入 prompt_payload + 暂停状态机；随后边界原因 / AI 已做 / 影响面 / AI 建议 / 规则沉淀（介入档案）。 */
function AwDisposalBody({ item, run, onNavigate }) {
  const g = AW_GATE[item.gate_kind];
  const gr = AW_GRAPH[item.graph];
  const bk = AW_BK[item.boundary.kind];
  const fix = item.fix;
  const fixLabel = { optimize: '优化规则', create: '沉淀新规则', keep: '制度保留' }[fix.kind];
  React.useEffect(() => { refreshIcons(); });
  return (
    <DocDoc>
      <DocBanner tone="ai" icon={item._new ? 'zap' : 'sparkles'}>
        AI 已在规则内自治至此并备齐材料；该事项因「{bk.label}」触达边界，图已在 {gr.label} 的「{g.label}」闸门 awaiting-human 暂停。请在下方裁定并恢复续跑，同时确认系统级优化让同类自动闭环。
      </DocBanner>

      {/* 运行层：暂停状态机 + 闸门上下文 prompt_payload */}
      <DocSec no="01" title="暂停态 · 恢复续跑底座" icon="circle-pause">
        <AwStateMachine state={run} />
        <div className="aw-runtime">
          <span className="aw-runtime-i"><Icon name="hash" size={12} color="var(--text-400)" />run <b className="mono">{item.run_id}</b></span>
          <span className="aw-runtime-i"><Icon name="git-branch" size={12} color="var(--text-400)" />thread <b className="mono">{item.thread_id}</b></span>
          <span className="aw-runtime-i"><Icon name="git-fork" size={12} color="var(--text-400)" />{gr.label} <b className="mono">{item.graph}</b></span>
          <span className="aw-runtime-i"><Icon name="pause" size={12} color="var(--text-400)" />暂停于 <b className="mono">{item.paused_at}</b></span>
        </div>
        <div className="aw-payload" style={{ marginTop: 14 }}>
          <div className="aw-payload-head"><Icon name="braces" size={13} color="var(--text-400)" />闸门上下文 <span className="mono">prompt_payload</span></div>
          {Object.entries(item.prompt_payload).map(([k, v]) => (
            <div className="aw-payload-row" key={k}><span className="aw-payload-k">{k}</span><span className="aw-payload-v">{v}</span></div>
          ))}
        </div>
      </DocSec>

      {/* 决策层：边界原因 */}
      <DocSec no="02" title="为何需要你 · 边界原因" icon="git-pull-request-arrow">
        <div className="ivx-why-box" style={{ '--bk-c': bk.c, '--bk-bg': bk.bg }}>
          <span className="ivx-why-tag" style={{ color: bk.c, background: bk.bg }}><Icon name={bk.icon} size={12} color={bk.c} />{bk.label}</span>
          <p className="ivx-why-text">{item.boundary.why}</p>
          <div className="ivx-why-rule">
            <Icon name="scale" size={12} color="var(--text-400)" />关联规则
            {item.boundary.rule.id && item.boundary.rule.id !== '—' && (window.RULES || []).some(x => x.id === item.boundary.rule.id)
              ? <button className="ivx-rule-link" onClick={() => { window.__openRuleId = item.boundary.rule.id; onNavigate && onNavigate('rules'); }}><span className="mono">{item.boundary.rule.id}</span> · {item.boundary.rule.name}<Icon name="arrow-up-right" size={11} color="var(--blue-primary)" /></button>
              : <span style={{ color: 'var(--text-500)' }}>{item.boundary.rule.id && item.boundary.rule.id !== '—' ? `${item.boundary.rule.id} · ` : ''}{item.boundary.rule.name}</span>}
          </div>
        </div>
      </DocSec>

      {/* AI 已做动作 */}
      <DocSec no="03" title="AI 已做动作（规则内自治）" icon="bot">
        <DocChain items={item.aiDone.map(a => ({ ...a, ai: true }))} />
      </DocSec>

      {/* 影响面 */}
      <DocSec no="04" title="影响面" icon="radar">
        <DocStats items={item.impactStats} />
        <div style={{ marginTop: 14 }}><DocList items={item.impactList} /></div>
      </DocSec>

      {/* AI 建议 */}
      <DocSec no="05" title="处置方案 · AI 建议" icon="lightbulb">
        <DocAINote>{item.ai}</DocAINote>
        <p className="t-micro" style={{ color: 'var(--text-400)', marginTop: 10 }}>
          <Icon name="info" size={12} color="var(--text-400)" style={{ verticalAlign: '-2px', marginRight: 4 }} />
          在下方选择裁定并填处置意见，提交后经 resume 通道回灌图；结果与理由一并写入留痕。
        </p>
      </DocSec>

      {/* 系统级规则沉淀 */}
      <DocSec no="06" title="根因与系统级优化 · 避免再次发生" icon="settings-2">
        {fix.kind === 'keep' ? (
          <div className="ivx-fix is-keep">
            <div className="ivx-fix-head"><Icon name="shield-check" size={14} color="var(--text-500)" /><span>制度保留的人工确认点</span></div>
            <p className="ivx-fix-rule">{fix.rule}</p>
            <p className="ivx-fix-effect"><Icon name="info" size={12} color="var(--text-400)" />{fix.effect}</p>
          </div>
        ) : (
          <div className="ivx-fix">
            <div className="ivx-fix-head"><Icon name="sparkles" size={14} color="var(--ai)" /><span>AI 建议{fixLabel}，从底层消除此类边界</span></div>
            <p className="ivx-fix-rule">「{fix.rule}」</p>
            <p className="ivx-fix-effect"><Icon name="trending-down" size={12} color="var(--success)" />{fix.effect}</p>
            <button className="ivx-fix-btn" onClick={() => onNavigate && onNavigate('rules')}>
              <Icon name="git-commit-vertical" size={14} color="var(--blue-primary)" />
              {fix.kind === 'create' ? '沉淀为新规则（送治理确认）' : '提交规则优化（送治理确认）'}
              <Icon name="arrow-up-right" size={13} color="var(--blue-primary)" />
            </button>
          </div>
        )}
      </DocSec>

      {/* 前往专属处置内页 */}
      <DocSec no="07" title="完整处置 · 前往专属内页" icon="external-link">
        <button className="aw-jump-btn" onClick={() => gateNavigate(onNavigate, g.route, { nodeId: 'phase-a1', gate_id: item.run_id, gate_kind: item.gate_kind })}>
          <span className="aw-jump-ico" style={{ background: g.bg }}><Icon name={g.icon} size={16} color={g.c} /></span>
          <span className="aw-jump-main">
            <span className="aw-jump-k">需逐环 / 逐条完整处置？前往 · <span className="mono">{g.destCode}</span></span>
            <span className="aw-jump-v">{g.dest}</span>
          </span>
          <Icon name="arrow-up-right" size={16} color="var(--text-400)" />
        </button>
      </DocSec>
    </DocDoc>
  );
}

/* ---------- 抽屉底部 · 裁定 + 恢复续跑（二步确认 → resume 状态机） ----------
   状态由父级持有（decision/reason/armed/run），提交即驱动 awaiting → resuming → running。 */
function AwDisposalFooter({ item, decision, setDecision, reason, setReason, armed, run, onConfirm, onCancel }) {
  const decisions = AW_DECISIONS[item.gate_kind];
  if (run !== 'awaiting') {
    const gr = AW_GRAPH[item.graph];
    return (
      <div className="aw-disp-running">
        <span className="aw-disp-running-ico" data-s={run}>
          {run === 'resuming' ? <span className="aw-sm-spin" style={{ width: 20, height: 20, borderWidth: 2.5 }} /> : <Icon name="circle-check" size={22} color="var(--success)" />}
        </span>
        <div className="aw-disp-running-main">
          <div className="aw-disp-running-t">{run === 'resuming' ? '正经 resume 通道回灌图…' : '已恢复续跑'}</div>
          <div className="aw-disp-running-s">{run === 'resuming' ? `调用 POST /resume 解除「${item.node}」暂停并回灌 ${gr.label}` : `${gr.label} 已恢复运行，闸门暂停解除`}</div>
        </div>
        <span className="aw-running-chan"><Icon name="arrow-right-left" size={12} color="var(--text-500)" />resume → {item.graph}</span>
      </div>
    );
  }
  return (
    <div className="aw-disp">
      <div className="aw-disp-label"><Icon name="gavel" size={13} color="var(--text-400)" />裁定<span style={{ color: 'var(--danger)' }}> *</span></div>
      <div className="aw-dec-choice">
        {decisions.map(d => (
          <button key={d.k} className="aw-dec-chip" data-on={decision === d.k} data-variant={d.variant} onClick={() => setDecision(d.k)}>
            {decision === d.k && <Icon name="check" size={13} color="currentColor" />}{d.label}
          </button>
        ))}
      </div>
      <div className="disp-reason" style={{ marginTop: 12 }}>
        <label className="t-caption" style={{ fontWeight: 500, color: 'var(--text-700)' }}>处置意见 / 决策依据<span style={{ color: 'var(--danger)' }}> *</span></label>
        <textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="将随处置经 resume 写入 run 留痕，AI 员工与协作方可见…" />
      </div>
      {armed && (
        <div className="aw-arm-hint" style={{ marginTop: 12 }}>
          <Icon name="info" size={14} color="var(--blue-primary)" style={{ flex: 'none', marginTop: 1 }} />
          <span>提交后将经 <span className="mono">POST /resume</span> 回灌 {AW_GRAPH[item.graph].label}，闸门解除暂停、状态 <span className="mono">awaiting → resuming → running</span>。</span>
        </div>
      )}
      <div className="disp-actions" style={{ marginTop: 14 }}>
        <Button variant="primary" icon={armed ? 'play' : 'check'} onClick={onConfirm} disabled={!decision || !reason.trim()} className={armed ? 'is-armed' : ''}>
          {armed ? '确认 · 提交并恢复续跑' : '提交裁定 · 恢复续跑'}
        </Button>
        {armed && <Button variant="text" onClick={onCancel}>取消</Button>}
      </div>
    </div>
  );
}

/* 原「三类闸门 · 专属处置内页」导航卡组已按用户要求移除：
   闸门内页的跳转入口由队列条目自身承担（gateNavigate），不再在页底重复平铺。 */

/* ============================================================
   ⑤ 页面主体 — AwaitingQueue（介入工作台）
   ============================================================ */
function AwaitingQueue({ onNavigate }) {
  const [loading, setLoading] = React.useState(true);
  const [items, setItems] = React.useState(AW_ITEMS);
  const [gate, setGate] = React.useState('all');
  const [sort, setSort] = React.useState('waited');
  const [active, setActive] = React.useState(null);
  const [live, setLive] = React.useState(null);
  const [toast, setToast] = React.useState(null);
  // 抽屉处置状态机（提升到页级，便于抽屉 body + footer 共享）
  const [run, setRun] = React.useState('awaiting');
  const [decision, setDecision] = React.useState(null);
  const [reason, setReason] = React.useState('');
  const [armed, setArmed] = React.useState(false);
  const liveAddedRef = React.useRef(false);
  const FB = window.FeedbackEntry;

  React.useEffect(() => { const t = setTimeout(() => setLoading(false), 700); return () => clearTimeout(t); }, []);
  React.useEffect(() => { refreshIcons(); });
  // 选中切换 → 复位抽屉处置状态
  React.useEffect(() => { setRun('awaiting'); setDecision(null); setReason(''); setArmed(false); }, [active && active.run_id]);

  // 实时事件：加载完成 ~2.6s 后从顶部脉冲滑入（演示 SSE awaiting-human）
  React.useEffect(() => {
    if (loading || liveAddedRef.current) return;
    const t = setTimeout(() => { liveAddedRef.current = true; setItems(prev => [AW_NEW, ...prev]); setLive(AW_NEW); }, 2600);
    return () => clearTimeout(t);
  }, [loading]);

  const counts = React.useMemo(() => {
    const c = { all: items.length };
    Object.keys(AW_GATE).forEach(k => c[k] = items.filter(i => i.gate_kind === k).length);
    return c;
  }, [items]);

  const view = React.useMemo(() => {
    let v = gate === 'all' ? items : items.filter(i => i.gate_kind === gate);
    const urg = { '高': 0, '中': 1, '低': 2 };
    v = [...v].sort((a, b) => {
      if (sort === 'waited') return waitedToMin(b.waited) - waitedToMin(a.waited);
      if (sort === 'urgency') return urg[a.urgency] - urg[b.urgency];
      return (a._new ? -1 : 0) - (b._new ? -1 : 0);
    });
    return v;
  }, [items, gate, sort]);

  // 提交裁定：awaiting --submit--> resuming --(ack)--> running → 出队 + Toast
  const confirm = () => {
    if (!decision || !reason.trim()) return;
    if (!armed) { setArmed(true); return; }
    setRun(s => runReduce(s, 'submit'));     // → resuming
    setTimeout(() => {
      setRun(s => runReduce(s, 'acked'));     // → running
      setTimeout(() => {
        const item = active; const g = AW_GATE[item.gate_kind];
        const decLabel = (AW_DECISIONS[item.gate_kind].find(d => d.k === decision) || {}).label || '处置';
        setItems(prev => prev.filter(i => i.run_id !== item.run_id));
        setActive(null);
        const hasFix = item.fix && item.fix.kind !== 'keep';
        setToast(hasFix
          ? { msg: `已恢复续跑 ·「${decLabel}」· 经 resume 回灌 ${AW_GRAPH[item.graph].label}，并生成规则${item.fix.kind === 'create' ? '沉淀' : '优化'}建议`, action: '送治理确认', onAction: () => { setToast(null); onNavigate && onNavigate('rules'); } }
          : { msg: `已恢复续跑 ·「${decLabel}」· 经 resume 回灌 ${AW_GRAPH[item.graph].label}`, action: '查看留痕', onAction: () => { setToast(null); onNavigate && onNavigate('trace'); } });
      }, 1100);
    }, 1400);
  };

  const longest = React.useMemo(() => items.reduce((mx, i) => Math.max(mx, waitedToMin(i.waited)), 0), [items]);
  const fmtMin = (m) => m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: '管理工作台' }, { label: '介入工作台' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="list-checks" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">介入工作台</h1>
          </div>
        </div>
        <div className="page-head-right">
          {FB && <FB context={{ scene: '介入工作台 · awaiting 队列', did: `当前 ${items.length} 条 awaiting-human 暂停信号待处理，跨三类闸门、三张图`, ask: 'AI 的暂停判定、闸门归类或恢复续跑底座逻辑' }} onClick={() => {}} />}
        </div>
      </div>

      {/* 闸门统计 + 筛选 */}
      <div className="aw-stats">
        <div className="aw-stat">
          <span className="aw-stat-v" style={{ color: 'var(--warning)' }}>{loading ? '—' : items.length}</span>
          <span className="aw-stat-k"><span className="aw-stat-dot" style={{ background: 'var(--warning)' }} />awaiting · 待处理</span>
        </div>
        {/* 分闸门统计：从 AW_GATE 键派生，新增闸门（如 terminate_confirm）自动计入，与总数口径永远一致 */}
        {Object.keys(AW_GATE).map(k => (
          <div className="aw-stat" key={k}>
            <span className="aw-stat-v" style={{ color: AW_GATE[k].c }}>{loading ? '—' : counts[k]}</span>
            <span className="aw-stat-k"><span className="aw-stat-dot" style={{ background: AW_GATE[k].c }} />{AW_GATE[k].short}</span>
          </div>
        ))}
        <div className="aw-stat">
          <span className="aw-stat-v">{loading ? '—' : fmtMin(longest)}</span>
          <span className="aw-stat-k"><span className="aw-stat-dot" style={{ background: 'var(--text-400)' }} />最长等待</span>
        </div>
      </div>

      <div className="aw-main">
        <div className="aw-filter">
          {[['all', '全部闸门', null], ...Object.keys(AW_GATE).map(k => [k, AW_GATE[k].short, AW_GATE[k].c])].map(([k, label, color]) => (
            <button key={k} className="aw-filter-btn" data-on={gate === k} onClick={() => setGate(k)}>
              {color ? <span className="aw-filter-gdot" style={{ background: color }} /> : <Icon name="layers" size={14} color={gate === k ? 'var(--blue-primary)' : 'var(--text-500)'} />}
              {label}
              <span className="aw-filter-n">{loading ? '·' : counts[k]}</span>
            </button>
          ))}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="t-micro" style={{ color: 'var(--text-400)' }}>排序</span>
            <button className="aw-filter-btn" data-on={sort === 'waited'} onClick={() => setSort('waited')} style={{ height: 28 }}>等待时长</button>
            <button className="aw-filter-btn" data-on={sort === 'urgency'} onClick={() => setSort('urgency')} style={{ height: 28 }}>紧急度</button>
          </div>
        </div>

        {loading ? (
          <div className="aw-queue">{[0, 1, 2].map(i => <AwSkel key={i} />)}</div>
        ) : view.length === 0 ? (
          <Card><EmptyState glyph="circle-check" title={gate === 'all' ? '没有待人处理的事项' : '该闸门暂无待处理事项'} desc="所有图都在规则内由 AI 自治续跑，没有 awaiting-human 暂停信号。这正是流水线追求的理想状态。" action={<span className="pill" style={{ background: 'var(--success-bg)', color: 'var(--success)' }}><span className="dot" style={{ background: 'var(--success)' }} />全自治续跑</span>} /></Card>
        ) : (
          <div className="aw-queue">
            {view.map(item => (
              <AwItem key={item.run_id} item={item} selected={active && active.run_id === item.run_id} onSelect={setActive} />
            ))}
          </div>
        )}
      </div>

      {/* 处置抽屉（融合：运行层状态机 + 决策层档案 + 恢复续跑） */}
      <Drawer
        open={!!active}
        onClose={() => setActive(null)}
        width={640}
        icon={active ? { name: AW_GATE[active.gate_kind].icon, color: AW_GATE[active.gate_kind].c } : null}
        title={active ? active.node : ''}
        sub={active ? `${AW_GRAPH[active.graph].label} · ${AW_GATE[active.gate_kind].label} · 处置档案` : ''}
        headRight={active && FB && (
          <FB label="对话" title="异步反馈 · 闸门处置"
            context={{ scene: `${AW_GATE[active.gate_kind].dest} · awaiting 闸门`, did: `当前事项卡在 ${AW_GRAPH[active.graph].label}「${active.node}」的「${AW_GATE[active.gate_kind].label}」闸门，已 awaiting-human 暂停`, ask: 'AI 的暂停判定、闸门上下文或处置方向' }}
            onClick={() => {}} />
        )}
        footer={active && (
          <AwDisposalFooter item={active} decision={decision} setDecision={setDecision} reason={reason} setReason={setReason}
            armed={armed} run={run} onConfirm={confirm} onCancel={() => setArmed(false)} />
        )}
      >
        {active && <AwDisposalBody item={active} run={run} onNavigate={onNavigate} />}
      </Drawer>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

Object.assign(window, { AwaitingQueue, AW_ITEMS, AW_GATE, AW_GRAPH, AW_BK, RUN_TRANSITIONS, runReduce });
