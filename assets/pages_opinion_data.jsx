/* ============================================================
   意见分析池 · 数据层（pages_opinion_data.jsx）
   ------------------------------------------------------------
   文件定位（重定义）：
     「意见分析池」不是战略派生，而是**全产品异步反馈的收集漏斗**——用户在任意页面
     通过「异步反馈」按钮提交的意见，都汇聚到这里。每条反馈自动带上：
       · module 所属功能模块（系统自动识别用户当前所在模块）
       · source 数据来源（用户是在哪条数据 / 哪个页面上提出的反馈）
       · scope 来自管理工作台 还是 项目工作台
     处理流程（本期先做「收集」，采纳判定细节后续设计）：
       ① 收集 collected：系统统一收集全部异步反馈。
       ② 人工采纳 adopted：人工处理、确定哪些被采纳（记录「采纳」动态）。
       ③ 完成 done：采纳后达成目标时记录「完成」动态，留下达成过程。
   数据来源：FB_SEED 为 mock；window.__FB_INBOX 收本会话内实时提交的反馈（演示实时漏斗）。
   ⚠后端契约：反馈由各页「异步反馈」入口 POST /api/feedback 收集；module/source 由前端自动附带。
   页面契约：被 OpinionPool（pages_opinion.jsx）消费；pushFeedback 被 FeedbackEntry 调用入池。
   ============================================================ */

/* 处理状态（三态漏斗）。 */
const FB_STATUS = {
  collected: { label: '待处理', c: 'var(--warning)',      bg: 'var(--warning-bg)', dot: 'var(--warning)',      icon: 'inbox' },
  adopted:   { label: '已采纳 · 进行中', c: 'var(--blue-primary)', bg: 'var(--blue-tint)', dot: 'var(--blue-primary)', icon: 'circle-dot' },
  done:      { label: '已完成', c: 'var(--success)',      bg: 'var(--success-bg)', dot: 'var(--success)',      icon: 'circle-check' },
  rejected:  { label: '不采纳', c: 'var(--text-500)',     bg: 'var(--neutral-bg)', dot: 'var(--text-400)',     icon: 'x-circle' },
};
const FB_STATUS_ORDER = ['collected', 'adopted', 'done', 'rejected'];

/* 动态类型（采纳 / 完成 等动作动态，记录达成过程）。 */
const FB_DYN = {
  collected: { label: '收集入池', icon: 'inbox',        c: 'var(--text-500)' },
  adopted:   { label: '人工采纳', icon: 'check',        c: 'var(--blue-primary)' },
  progress:  { label: '推进动态', icon: 'git-commit-horizontal', c: 'var(--text-500)' },
  done:      { label: '完成达成', icon: 'flag',         c: 'var(--success)' },
  reject:    { label: '不采纳',   icon: 'x',            c: 'var(--text-400)' },
};

/* 模块 → 图标（说人话模块名；找不到给默认）。覆盖管理工作台与项目工作台两类模块。 */
const FB_MODULE_ICON = {
  '规则治理': 'gavel', '留痕': 'history', 'AI 员工': 'users-round', '权限': 'shield-check',
  '知识库': 'library', '介入工作台': 'list-checks', '项目集管理': 'folder-kanban',
  '算力总看板': 'receipt', '战略意图识别': 'compass', '管理者意图': 'pen-line', '项目列表': 'box',
  '项目总览': 'layout-dashboard', '自动立项': 'clipboard-check', '结项审批': 'package-check',
  '目标树': 'git-fork', '执行事务': 'square-check-big', '验收闭环': 'circle-check',
  '项目主页': 'box', '项目费用看板': 'gauge', '风险事件': 'alert-triangle', '共创接单': 'hand-helping',
};
function fbModuleIcon(m) { return FB_MODULE_ICON[m] || 'message-square-text'; }

/* ------------------------------------------------------------
   @typedef {Object} FeedbackItem  一条收集到的异步反馈
   @property {string} id        反馈编号 FB-…
   @property {string} module    所属功能模块（说人话）              // 自动识别
   @property {string} source    数据来源（哪条数据 / 哪个页面）      // 自动附带
   @property {('管理工作台'|'项目工作台')} scope  来自哪个工作台
   @property {string} proj      若来自项目工作台，所属项目（否则 '—'）
   @property {string} content   反馈正文（用户提交）
   @property {string} submitter 提交人
   @property {string} role      提交人角色
   @property {string} when      提交时间
   @property {('collected'|'adopted'|'done')} status 处理状态
   @property {{type:string,when:string,by:string,note?:string}[]} dynamics 动作动态（收集/采纳/完成…）
   ------------------------------------------------------------ */
const FB_SEED = [
  { id: 'FB-2026-0188', module: 'AI 员工', source: 'AI 验收官 · 逐环审核 v4.1', scope: '管理工作台', proj: '—',
    content: '逐环审核偶尔把"措辞建议"也判成不通过，希望区分「硬性不达标」和「优化建议」，后者不应阻断放行。',
    submitter: '苏婧', role: '项目主创', when: '06-02 15:40', status: 'collected',
    dynamics: [{ type: 'collected', when: '06-02 15:40', by: '系统', note: '异步反馈收集入池' }] },
  { id: 'FB-2026-0186', module: '目标树', source: '阶段目标 · 履约时效 < 4h', scope: '项目工作台', proj: '智能履约调度中台',
    content: '目标树拆解到执行事务时颗粒度还是偏粗，建议默认拆到「单周期可交付」再放行。',
    submitter: '高远', role: '项目共创', when: '06-02 14:10', status: 'collected',
    dynamics: [{ type: 'collected', when: '06-02 14:10', by: '系统', note: '异步反馈收集入池' }] },
  { id: 'FB-2026-0181', module: '权限', source: '成员身份 · 跨项目集兼任', scope: '管理工作台', proj: '—',
    content: '希望成员表能一眼看出谁在多个项目集兼任，现在要点进抽屉才知道。',
    submitter: '陈航', role: '管理者', when: '06-02 11:25', status: 'adopted',
    dynamics: [
      { type: 'collected', when: '06-01 16:00', by: '系统', note: '异步反馈收集入池' },
      { type: 'adopted', when: '06-02 11:25', by: '陈航（管理者）', note: '采纳 · 在成员表身份列直接展示跨集兼任标识' },
    ] },
  { id: 'FB-2026-0177', module: '算力总看板', source: '项目费用分布 · 本月', scope: '管理工作台', proj: '—',
    content: '费用看板希望能按项目集汇总一档，现在只能看到单项目和全局两层。',
    submitter: '周岚', role: '项目主创', when: '06-01 18:30', status: 'adopted',
    dynamics: [
      { type: 'collected', when: '05-31 09:10', by: '系统', note: '异步反馈收集入池' },
      { type: 'adopted', when: '06-01 18:30', by: '陈航（管理者）', note: '采纳 · 排入看板迭代' },
      { type: 'progress', when: '06-02 10:00', by: 'AI 执行官', note: '已产出项目集汇总维度方案，待联调' },
    ] },
  { id: 'FB-2026-0169', module: '知识库', source: 'DEC-2026-0061 · 管理决策经验', scope: '管理工作台', proj: '—',
    content: '决策经验显性化为规则后，希望能在知识条目里直接跳到对应的生效规则。',
    submitter: '李航', role: '管理者', when: '05-30 14:20', status: 'done',
    dynamics: [
      { type: 'collected', when: '05-28 11:00', by: '系统', note: '异步反馈收集入池' },
      { type: 'adopted', when: '05-29 09:30', by: '李航（管理者）', note: '采纳 · 知识条目增加「关联规则」跳转' },
      { type: 'done', when: '05-30 14:20', by: 'AI 执行官', note: '已上线：知识库决策条目可直达规则治理对应规则' },
    ] },
  { id: 'FB-2026-0160', module: '执行事务', source: '事务 · 接入区域运力数据源', scope: '项目工作台', proj: '智能履约调度中台',
    content: '事务卡片希望显示「AI 自愈了几次」，出问题时能快速判断是不是反复重试。',
    submitter: '高远', role: '项目共创', when: '05-29 16:45', status: 'done',
    dynamics: [
      { type: 'collected', when: '05-27 10:20', by: '系统', note: '异步反馈收集入池' },
      { type: 'adopted', when: '05-28 14:00', by: '何沛（项目主创）', note: '采纳 · 事务卡补充自愈次数' },
      { type: 'done', when: '05-29 16:45', by: 'AI 执行官', note: '已上线：事务卡显示自愈重试次数与结果' },
    ] },
  { id: 'FB-2026-0155', module: '规则治理', source: '规则 · 风险分级趋势降权', scope: '管理工作台', proj: '—',
    content: '待确认规则变更希望能批量确认，现在一条条点比较慢。',
    submitter: '王彬', role: '管理者', when: '06-02 09:05', status: 'collected',
    dynamics: [{ type: 'collected', when: '06-02 09:05', by: '系统', note: '异步反馈收集入池' }] },
  { id: 'FB-2026-0149', module: '介入工作台', source: '闸门 · 大额成本审批', scope: '管理工作台', proj: '—',
    content: '处置抽屉里希望能直接看到这次暂停命中的是哪条规则，现在要跳过去才知道。',
    submitter: '陈航', role: '管理者', when: '05-31 15:10', status: 'done',
    dynamics: [
      { type: 'collected', when: '05-30 11:30', by: '系统', note: '异步反馈收集入池' },
      { type: 'adopted', when: '05-30 17:00', by: '陈航（管理者）', note: '采纳 · 队列卡与抽屉标注触发规则' },
      { type: 'done', when: '05-31 15:10', by: 'AI 执行官', note: '已上线：介入事项显示触发规则并可直达' },
    ] },
];

/* ---------- 实时漏斗：本会话内提交的反馈入此（演示「任意页面提交 → 汇聚入池」） ---------- */
if (!window.__FB_INBOX) window.__FB_INBOX = [];
/* pushFeedback — 被各页「异步反馈」入口（FeedbackEntry）调用：自动带 module/source 入池。
   ⚠后端契约：真实为 POST /api/feedback。 */
function pushFeedback({ module, source, content, submitter = '你（管理者）', role = '管理者', scope = '管理工作台', proj = '—' }) {
  const seq = (window.__fbSeq = (window.__fbSeq || 200) + 1);
  const item = {
    id: 'FB-2026-0' + seq, module: module || '未知模块', source: source || '当前页面', scope, proj,
    content, submitter, role, when: '刚刚', status: 'collected', _new: true,
    dynamics: [{ type: 'collected', when: '刚刚', by: '系统', note: '异步反馈收集入池' }],
  };
  window.__FB_INBOX.unshift(item);
  return item;
}
/* 全部反馈 = 本会话实时提交 + 种子（实时提交置顶）。 */
function allFeedback() { return [...(window.__FB_INBOX || []), ...FB_SEED]; }
/* 去重的模块清单（筛选用）。 */
function fbModules() { return [...new Set(allFeedback().map(i => i.module))]; }

/* ============================================================
   提醒中心（闭环回填给提出意见的用户）· 提醒功能的第一个用途
   ------------------------------------------------------------
   意见被采纳 / 拒绝 / 完成时，向「提出意见的用户」发一条提醒（顶栏铃铛「当前指引」呈现）。
   ⚠后端契约：真实为 POST /api/notifications（按 recipient 投递）。
   ============================================================ */
const NOTIF_TYPE = {
  adopted:  { label: '建议被采纳', icon: 'check',        c: 'var(--blue-primary)', bg: 'var(--blue-tint)' },
  intervene: { label: '待人工介入', icon: 'octagon-alert', c: 'var(--warning)',     bg: 'var(--warning-bg)' },
  rejected: { label: '建议未采纳', icon: 'x',            c: 'var(--text-500)',     bg: 'var(--neutral-bg)' },
  done:     { label: '建议已落地', icon: 'flag',         c: 'var(--success)',      bg: 'var(--success-bg)' },
};
if (!window.__OPN_NOTIFS) window.__OPN_NOTIFS = [
  /* AI 圈定待终止 → 同步项目集负责人（与介入工作台 iv-term 事项同源）：
     消息带 nav 跳转字段，点「去介入工作台处理」直达处置。
     ⚠后端契约：圈定完成即 POST /api/notifications（recipient = 项目集负责人，type=intervene，nav=介入工作台路由）。 */
  { id: 'N-020', to: '项目集负责人', type: 'intervene', fbId: null, module: '执行事务池', when: '1 小时前', read: false,
    text: 'AI 已圈定 4 条事务待终止（来源：OP-341 目标调整采纳）——2 条执行中需你确认终止，2 条未开始随确认自动终止。确认前相关事务已挂起。',
    nav: { route: 'awaiting', label: '去介入工作台处理' } },   // 管理工作台 · 介入工作台（awaiting）：按项目集隔离，项目集负责人统一处置
  /* 演示种子：对应已采纳 / 已完成的种子反馈，已回填给提出者 */
  { id: 'N-013', to: '李航', type: 'done', fbId: 'FB-2026-0169', module: '知识库', text: '你在「知识库」提的建议已落地完成：决策条目现可直达对应生效规则。', when: '05-30 14:20', read: false },
  { id: 'N-009', to: '周岚', type: 'adopted', fbId: 'FB-2026-0177', module: '算力总看板', text: '你在「算力总看板」提的建议已被采纳，正在处理：费用看板将增加项目集汇总维度。', when: '06-01 18:30', read: true },
  { id: 'N-008', to: '高远', type: 'done', fbId: 'FB-2026-0160', module: '执行事务', text: '你在「执行事务」提的建议已落地完成：事务卡现显示自愈重试次数与结果。', when: '05-29 16:45', read: true },
  { id: 'N-007', to: '陈航', type: 'done', fbId: 'FB-2026-0149', module: '介入工作台', text: '你在「介入工作台」提的建议已落地完成：介入事项显示触发规则并可直达。', when: '05-31 15:10', read: true },
  { id: 'N-006', to: '苏婧', type: 'adopted', fbId: 'FB-2026-0188', module: 'AI 员工', text: '你在「AI 员工」提的建议已被采纳，正在处理：逐环审核区分硬性不达标与优化建议。', when: '05-28 10:05', read: true },
  { id: 'N-005', to: '林越', type: 'done', fbId: 'FB-2026-0144', module: '目标树', text: '你在「目标树」提的建议已落地完成：拆解默认细化到单周可验收。', when: '05-26 09:30', read: true },
  { id: 'N-004', to: '苏婧', type: 'adopted', fbId: 'FB-2026-0131', module: '验收闭环', text: '你在「验收闭环」提的建议已被采纳，正在处理：验收报告增加证据快照。', when: '05-25 11:40', read: true },
  { id: 'N-003', to: '周岚', type: 'done', fbId: 'FB-2026-0120', module: '项目费用看板', text: '你在「项目费用看板」提的建议已落地完成：费用可按事务下钻。', when: '05-22 16:00', read: true },
];
/* pushNotif — 闭环动作触发，向提出者发提醒，并广播事件让铃铛刷新。 */
function pushNotif({ to, toId = null, type, fbId, module, text, nav = null }) {
  const seq = (window.__notifSeq = (window.__notifSeq || 100) + 1);
  window.__OPN_NOTIFS.unshift({ id: 'N-' + seq, to, toId, type, fbId, module, text, nav, when: '刚刚', read: false });
  try { window.dispatchEvent(new CustomEvent('opn-notif')); } catch (e) {}
}
/* notifIsMine — 收件人判定。消息属于**个人**，所以列表与红点都只算「发给我的」。
   匹配顺序：toId 命中当前登录用户 id（首选，稳定，不受改名影响）
           → to 命中我的姓名
           → to 命中我的任一身份标签（如「项目集负责人」这类按角色群发的消息）。
   ⚠后端契约：真实实现由服务端按会话过滤，前端根本不应拿到别人的消息；
   此处的前端过滤只是原型内的等价物，不要当成权限边界。 */
function notifIsMine(n) {
  const me = (window.currentUser && window.currentUser()) || {};
  const myId = window.CURRENT_USER_ID;
  if (n.toId) return n.toId === myId;
  if (!n.to) return false;
  if (me.name && n.to === me.name) return true;
  const RM = window.ROLE_META || {};
  return (me.identities || []).some(idn => (RM[idn.role] || {}).label === n.to);
}
function getNotifs() { return (window.__OPN_NOTIFS || []).filter(notifIsMine); }
function notifUnread() { return getNotifs().filter(n => !n.read).length; }
/* 单条已读：读完某条详情即标记该条已阅（对应红点/数字自动递减）。 */
function markNotifRead(id) { const n = (window.__OPN_NOTIFS || []).find(x => x.id === id); if (n && !n.read) { n.read = true; try { window.dispatchEvent(new CustomEvent('opn-notif')); } catch (e) {} } }
function markNotifsRead() { (window.__OPN_NOTIFS || []).forEach(n => { n.read = true; }); try { window.dispatchEvent(new CustomEvent('opn-notif')); } catch (e) {} }

/* 路由 → 模块名（FeedbackEntry 在 context.scene 缺失时的回退识别）。 */
const FB_ROUTE_MODULE = {
  home: '项目总览', projects: '项目列表', strategy: '战略意图识别', 'mgr-intent': '管理者意图',
  pool: '项目备选池', charter: '自动立项', awaiting: '介入工作台', opinion: '意见分析池',
  closure: '结项审批', 'cost-board': '算力总看板', 'ai-staff': 'AI 员工', knowledge: '知识库',
  rules: '规则治理', trace: '留痕', portfolios: '项目集管理', perm: '权限',
  'p-home': '项目主页', 'p-tree': '目标树', 'p-task': '执行事务池', 'p-claim': '执行事务池',
  'p-review': '逐环审核', 'p-accept': '验收闭环', 'p-risk': '风险事件', 'p-cost': '项目费用看板',
  'p-intervene': '介入工作台', 'p-memory': '记忆库',
};

Object.assign(window, { FB_STATUS, FB_STATUS_ORDER, FB_DYN, FB_MODULE_ICON, fbModuleIcon, FB_SEED, FB_ROUTE_MODULE, pushFeedback, allFeedback, fbModules, NOTIF_TYPE, pushNotif, getNotifs, notifUnread, notifIsMine, markNotifRead, markNotifsRead });
