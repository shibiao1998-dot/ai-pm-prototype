/* ============================================================
   留痕 · 数据层（pages_trace_data.jsx）
   ------------------------------------------------------------
   文件定位：
     「留痕」与「规则」已分家——留痕是一本**永远在写、只增不减**的账本（append-only），
     没有"触发"，人是**主动**进来查 / 追溯 / 审计的，是一个目的地而非收件箱。
     规则的决策（确认 / 驳回）只是众多被记录动作中的一类，会落在这条流里。
   数据来源：本文件全部为 mock。⚠后端契约 处需对接「留痕 / 审计事件流」（SSE / 分页查询）。
   页面契约：
     · 上游：全站所有动作（AI 自动 + 人工）实时写入 append-only 事件流；
     · 下游：被 AuditTrail（pages_trace.jsx）消费渲染；
     · 加载顺序：本文件须排在 pages_trace.jsx 之前；与 pages_rules_data.jsx 无强依赖。
   ============================================================ */

/* ------------------------------------------------------------
   @typedef {Object} TraceEvent  一条留痕
   @property {string}  id       留痕号（TR-…）                         // ⚠后端契约 主键
   @property {string}  time     时间 HH:MM
   @property {string}  date     日期 MM-DD
   @property {('charter'|'accept'|'cost'|'closure'|'rule')} type 动作类型
   @property {('info'|'warn'|'risk')} risk 风险级别
   @property {boolean} aiActor  true=AI 自动 / false=人工
   @property {string}  actor    触发主体
   @property {string}  act      动作摘要
   @property {string}  proj     触发地点（项目号 / 全局）
   @property {string}  detail   详情
   @property {{t:string,m:string}[]} trace  决策链逐步回溯
   @property {{k:string,t:string,icon:string,route:string}[]} jumps  关联实体跳转
   ------------------------------------------------------------ */

/* 动作类型枚举（原 RU_TYPES）。 */
const TRACE_TYPES = {
  charter: { label: '立项', c: 'var(--info)',         bg: 'var(--info-bg)',    dot: 'var(--info)' },
  accept:  { label: '验收', c: 'var(--success)',      bg: 'var(--success-bg)', dot: 'var(--success)' },
  cost:    { label: '成本', c: 'var(--warning)',      bg: 'var(--warning-bg)', dot: 'var(--warning)' },
  closure: { label: '结项', c: 'var(--neutral)',      bg: 'var(--neutral-bg)', dot: 'var(--neutral)' },
  rule:    { label: '规则', c: 'var(--blue-primary)', bg: 'var(--blue-tint)',  dot: 'var(--blue-primary)' },
};

/* 风险级别枚举（原 RU_RISK）。 */
const TRACE_RISK = {
  info: { label: '提示', c: 'var(--blue-primary)', bg: 'var(--blue-tint)',    icon: 'info' },
  warn: { label: '关注', c: 'var(--warning)',      bg: 'var(--warning-bg)',   icon: 'alert-triangle' },
  risk: { label: '风险', c: 'var(--danger)',       bg: 'var(--danger-bg)',    icon: 'octagon-alert' },
};

/* 筛选项（全部 + 五类）。 */
const TRACE_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'charter', label: '立项' },
  { id: 'accept', label: '验收' },
  { id: 'cost', label: '成本' },
  { id: 'closure', label: '结项' },
  { id: 'rule', label: '规则' },
];

const TRACE_EVENTS = [
  { id: 'TR-2026-118402', time: '14:22', date: '06-02', type: 'cost', risk: 'warn', aiActor: false, actor: '管理者',
    act: '授权通过大额算力采购 · ¥182,000', proj: 'PRJ-2026-0129',
    detail: '客服知识中枢重构申请追加批量推理算力，金额超大额审批阈值，按「大额成本审批」规则上报，管理者授权通过并留痕。',
    trace: [
      { t: 'AI 风控官触发大额成本规则', m: '06-02 14:18 · 自动' },
      { t: '系统生成授权单并通知管理者', m: '06-02 14:19' },
      { t: '管理者授权通过', m: '06-02 14:22 · 管理者' },
    ],
    jumps: [{ k: '关联事务', t: '批量推理算力扩容', icon: 'square-check-big', route: 'p-task' }, { k: '关联 AI 员工', t: 'AI 风控官', icon: 'bot', route: 'ai-staff' }] },
  { id: 'TR-2026-118399', time: '14:14', date: '06-02', type: 'rule', risk: 'info', aiActor: false, actor: '管理者',
    act: '确认「目标须带可量化验收口径」规则全域生效', proj: '全局',
    detail: '管理者在规则治理确认由知识库管理决策 DEC-2026-0061 显性化而来的规则，全域统一生效，AI 项目负责人与 AI 验收官据此校验。',
    trace: [
      { t: '知识库把一次管理决策显性化为规则', m: '06-01 14:25 · 自动' },
      { t: '规则进入「待管理者确认」队列', m: '06-01 14:26 · 自动' },
      { t: '管理者确认规则全域生效', m: '06-02 14:14 · 管理者' },
    ],
    jumps: [{ k: '关联知识', t: 'DEC-2026-0061 · 管理决策经验', icon: 'lightbulb', route: 'knowledge' }, { k: '关联 AI 员工', t: 'AI 验收官', icon: 'bot', route: 'ai-staff' }] },
  { id: 'TR-2026-118395', time: '13:48', date: '06-02', type: 'accept', risk: 'info', aiActor: true, actor: 'AI 验收官',
    act: '逐环审核通过「展示环」并沉淀验收记录', proj: 'PRJ-2026-0129',
    detail: '展示环验收附可量化证据，判定达标并自下而上回写阶段目标推进度，验收记录 append-only 永久留痕。',
    trace: [
      { t: 'AI 执行官提交展示环产出', m: '06-02 13:40 · 自动' },
      { t: 'AI 验收官给出达标评级', m: '06-02 13:48 · 自动' },
      { t: '推进度回写、验收记录留痕', m: '06-02 13:48 · 自动' },
    ],
    jumps: [{ k: '关联目标节点', t: '阶段目标 · 检索采纳率 ≥ 65%', icon: 'milestone', route: 'p-tree' }, { k: '关联 AI 员工', t: 'AI 验收官', icon: 'bot', route: 'ai-staff' }] },
  { id: 'TR-2026-118390', time: '11:05', date: '06-02', type: 'closure', risk: 'risk', aiActor: true, actor: 'AI 风控官',
    act: '识别强制结项触发条件并越级高亮', proj: 'PRJ-2026-0151',
    detail: '顶层战略方向收缩，平台被动触发强制结项条件。AI 风控官标记为风险级、越级高亮至管理者，等待双重确认。',
    trace: [
      { t: '外部战略 Agent 推送方向收缩', m: '06-02 10:50 · 外部 API' },
      { t: 'AI 风控官判定强制结项条件成立', m: '06-02 11:05 · 自动' },
      { t: '风险级预警越级高亮至管理者', m: '06-02 11:05 · 自动' },
    ],
    jumps: [{ k: '关联项目', t: '智能外呼增长助手', icon: 'box', route: 'projects' }, { k: '关联 AI 员工', t: 'AI 风控官', icon: 'bot', route: 'ai-staff' }] },
  { id: 'TR-2026-118384', time: '10:22', date: '06-02', type: 'accept', risk: 'info', aiActor: true, actor: 'AI 执行官',
    act: '接入区域运力实时数据源 · 自愈 2 次后联通', proj: 'PRJ-2026-0137',
    detail: '运力数据接入事务执行中接口两次超时，AI 执行官按退避策略自愈并切换双源，最终联通成功，全过程留痕。',
    trace: [
      { t: '事务启动 · 调用第三方运力 API', m: '06-02 10:18 · 自动' },
      { t: '两次超时 · 触发退避自愈与双源切换', m: '06-02 10:20 · 自动' },
      { t: '联通成功 · 进度回写并留痕', m: '06-02 10:22 · 自动' },
    ],
    jumps: [{ k: '关联事务', t: '接入区域运力实时数据源', icon: 'square-check-big', route: 'p-task' }, { k: '关联 AI 员工', t: 'AI 执行官', icon: 'bot', route: 'ai-staff' }] },
  { id: 'TR-2026-118377', time: '09:14', date: '06-02', type: 'rule', risk: 'info', aiActor: true, actor: 'AI 项目负责人',
    act: '据「可验收性」规则补全事务验收口径', proj: 'PRJ-2026-0137',
    detail: '拆解阶段目标时按可验收性前置校验规则，对低于阈值的事务自动补充验收口径，减少下游退回。',
    trace: [
      { t: '拆解「履约时效 < 4h」为 6 条执行事务', m: '06-02 09:10 · 自动' },
      { t: '可验收性校验 · 2 条低于阈值', m: '06-02 09:12 · 自动' },
      { t: '自动补充验收口径并留痕', m: '06-02 09:14 · 自动' },
    ],
    jumps: [{ k: '关联目标节点', t: '阶段目标 · 履约时效 < 4h', icon: 'milestone', route: 'p-tree' }, { k: '关联 AI 员工', t: 'AI 项目负责人', icon: 'bot', route: 'ai-staff' }] },
  { id: 'TR-2026-118361', time: '08:36', date: '06-02', type: 'charter', risk: 'info', aiActor: true, actor: 'AI 立项官',
    act: '新候选方向通过立项三项门槛校验', proj: 'PRJ-2026-0160',
    detail: '供应链风险预警中台候选方向通过战略对齐、可行性与算力配额校验，进入正式立项，全程留痕。',
    trace: [
      { t: '战略层传导新增方向至备选池', m: '06-01 18:00 · 自动' },
      { t: 'AI 立项官执行三项门槛校验', m: '06-02 08:30 · 自动' },
      { t: '校验通过 · 生成立项记录', m: '06-02 08:36 · 自动' },
    ],
    jumps: [{ k: '关联流程', t: '立项门槛规则', icon: 'clipboard-check', route: 'rules' }, { k: '关联战略', t: '供应链风险预警中台', icon: 'compass', route: 'strategy' }] },
];

/* 每条留痕的补充「触发条件 + 依据」（原 RU_EXTRA）。 */
const TRACE_EXTRA = {
  'TR-2026-118402': { trigger: '客服知识中枢重构申请追加批量推理算力，金额 ¥182,000 超过大额成本审批阈值（¥50,000）。', basis: [{ k: '命中规则', v: '大额成本审批 · 单次成本超阈值须管理者授权' }, { k: '数据依据', v: '比价表 QUOTE-0129 · 预算口径校验通过' }] },
  'TR-2026-118399': { trigger: '知识库把一次管理决策（DEC-2026-0061）显性化为可复用规则，进入待管理者确认。', basis: [{ k: '命中规则', v: '规则变更须经管理者确认方可全域生效' }, { k: '规则来源', v: '知识库 · 管理决策经验 DEC-2026-0061' }] },
  'TR-2026-118395': { trigger: 'AI 执行官提交「展示环」产出，自动进入逐环验收。', basis: [{ k: '命中规则', v: '逐级验收闭环 · 须附可量化证据' }, { k: '验收证据', v: '检索采纳率实测 67% ≥ 阈值 65%' }] },
  'TR-2026-118390': { trigger: '外部战略 Agent 推送顶层方向收缩，命中强制结项触发条件。', basis: [{ k: '命中规则', v: '强制结项双重确认 · 管理者审批 + 负责人确认' }, { k: '外部信号', v: '战略方向收缩（外部 API 推送）' }] },
  'TR-2026-118384': { trigger: '运力数据接入事务执行中，第三方 API 连续两次超时。', basis: [{ k: '命中规则', v: '留痕不可篡改 · 全过程 append-only' }, { k: '自愈策略', v: '异常自愈 · 指数退避 + 双源切换' }] },
  'TR-2026-118377': { trigger: '拆解阶段目标时，2 条周目标可验收性评分低于阈值。', basis: [{ k: '命中规则', v: '目标须带可量化验收口径' }, { k: '触发阈值', v: '可验收性评分 < 0.7 须自动补充验收口径' }] },
  'TR-2026-118361': { trigger: '战略层传导新增方向至备选池，达到自动立项条件。', basis: [{ k: '命中规则', v: '统一立项门槛 · 战略对齐 / 可行性 / 算力配额三项校验' }, { k: '校验结果', v: '三项门槛校验全部通过' }] },
};

/* 选择器：按类型 + 关键词过滤留痕。 */
function filterTrace(type, q) {
  const kw = (q || '').trim().toLowerCase();
  return TRACE_EVENTS.filter(e => {
    if (type && type !== 'all' && e.type !== type) return false;
    if (kw) { const s = (e.act + e.proj + e.actor + e.id).toLowerCase(); if (!s.includes(kw)) return false; }
    return true;
  });
}

/* 选择器：今日留痕条数 / 风险级条数（页头统计用，纯派生）。 */
function traceStats() {
  return {
    total: TRACE_EVENTS.length,
    risk: TRACE_EVENTS.filter(e => e.risk === 'risk').length,
    human: TRACE_EVENTS.filter(e => !e.aiActor).length,
  };
}

Object.assign(window, { TRACE_EVENTS, TRACE_TYPES, TRACE_RISK, TRACE_FILTERS, TRACE_EXTRA, filterTrace, traceStats });
