/* ============================================================
   项目级 · 介入工作台（pages_b3_intervene.jsx）
   ------------------------------------------------------------
   作用：AI 自治流水线的「边界控制台」。本项目由 AI 在既定规则内自主推进，
         只有「超出规则边界」的事项才上升到此处由人工拍板。每处置一项，AI 同时给出
         系统级规则沉淀 / 优化建议，让同类情形此后自动闭环（面向底层优化）。
         人的常态工作方式是「抽查 / Review / 异步反馈」，本队列应趋近于零。
         与组合级「介入工作台」（pages_intervene.jsx）共用同一套逻辑。
   ------------------------------------------------------------
   【页面契约】
   · 本页是母/子共用的项目级介入工作台（app.jsx 单点接入 <ProjectIntervene project onNavigate/>）。
   · 母图截断（canon redline）：当 project_type==='parent_planning'（母项目作用域）时，
     按 consensus_design.md L30/L96 仅渲染 ideal/mid 级介入事项；phase/week/task 级一律截断。
     子项目作用域（child_execution）全层级展示。截断由单一纯函数 visibleByScope 统一控制，
     列表 / 计数 / 筛选 / 实时脉冲四处均消费其输出。
   · 事项类型 PivType = kapian | schedule | accept | review | close（本期不含 cost：
     大额成本审批本期不设，本队列不再承载成本类事项）。
   · 下游跳转枚举（route）：p-kapian | p-accept——明确不含 cost-approval。
   · 全系统人审 interrupt 恒为 canon 钉死的 3 处（立项<80 / 审核第3轮卡点 / 意见池拍板）。
   ⚠后端契约点：
     ⚠ GET /api/intervene/{pid}/items → PivItem[]；POST /resume 回传处置。
     ⚠ project.project_type 来自后端 Project 表 project_type(parent_planning|child_execution)，母为 parent_planning。
     ⚠ 介入事项列表真实来源 = 后端按当前 ScopeContext 已过滤的「越界待人工拍板」队列；
       前端 visibleByScope 仅为兜底防泄露，后端必须同样截断、不可仅靠前端。
     ⚠ PIV_ITEMS / PIV_NEW 为 mock，替换为接口数据时层级枚举须沿用 canon。

   @typedef {('parent_planning'|'child_execution')} ProjectType 项目作用域类型（母 / 子）
   @typedef {('ideal'|'mid'|'phase'|'task')} GoalLevel 目标层级（与 window.HOME_LEVEL 四层一致）
   @typedef {('threshold'|'gap'|'exhausted'|'mandate')} PivBoundaryKind 边界原因（= PIV_BK 键）
   @typedef {('kapian'|'schedule'|'accept'|'review'|'close')} PivType 事项类型（不含 cost；批量终止确认属项目集级，在管理工作台 awaiting 处置，不入本页）
   @typedef {Object} PivAction        处置动作
     @property {string} k             动作 key
     @property {string} label         按钮文案
     @property {string} variant       按钮样式
     @property {boolean} [reason]      是否需填理由后才能 commit
     @property {string} [route]        跳转型动作的目标路由（不含 cost-approval）
   @typedef {Object} PivItem          超出边界·待人工拍板事项
     @property {string} id
     @property {PivType} type
     @property {GoalLevel} level      决定该事项是否被母图截断（母作用域仅 ideal/mid 可见）
     @property {string} goal
     @property {{kind:PivBoundaryKind,why:string,rule:{id:string,name:string}}} boundary
     @property {string} summary
     @property {string} ai
     @property {Object} fix           系统级优化建议（optimize/create/keep）
   ============================================================ */

/* 事项类型（决策性质）：卡点/排期/验收/拆解/结项（本期不含成本类：大额成本审批本期不设）。 */
const PIV_TYPE = {
  kapian:   { label: '卡点处置',     icon: 'alert-triangle',  tone: 'warning' },
  schedule: { label: '排期取舍',     icon: 'calendar-clock',  tone: 'info' },
  accept:   { label: '验收裁定',     icon: 'clipboard-check', tone: 'info' },
  review:   { label: '拆解裁定',     icon: 'shield-check',    tone: 'neutral' },
  close:    { label: '结项确认',     icon: 'package-check',   tone: 'neutral' },
};
const PIV_SEV = { red: 'var(--danger)', orange: 'var(--warning)', yellow: '#E6B800' };

/* 边界原因（为何 AI 不能在规则内自主闭环 —— 四种边界）：
   threshold 阈值超限 / gap 规则盲区 / exhausted 自治上限 / mandate 制度保留。
   这是介入队列的核心筛选维度。 */
const PIV_BK = {
  threshold: { label: '阈值超限', icon: 'gauge', c: 'var(--warning)', bg: 'var(--warning-bg)', desc: '命中规则阈值，须人工授权' },
  gap:       { label: '规则盲区', icon: 'puzzle', c: 'var(--info)', bg: 'var(--info-bg)', desc: '无对应规则，须人工裁定后沉淀' },
  exhausted: { label: '自治上限', icon: 'rotate-ccw', c: 'var(--danger)', bg: 'var(--danger-bg)', desc: 'AI 自愈 / 迭代已达上限' },
  mandate:   { label: '制度保留', icon: 'shield-check', c: 'var(--text-500)', bg: 'var(--neutral-bg)', desc: '规则强制保留的人工确认点' },
};

/* 处置动作（与组合级一致：主动作 / 需理由的驳回 / 转入现场）。
   按事项类型不同。reason=true 的动作需填理由；route 表示该动作是跳转到另一工作台。 */
const PIV_ACTIONS = {
  kapian:   [{ k: 'pass', label: '放行', variant: 'primary' }, { k: 'reject', label: '驳回并给修改意见', variant: 'secondary', reason: true }, { k: 'transfer', label: '转入卡点处置', variant: 'text', route: 'p-kapian' }],
  schedule: [{ k: 'confirm', label: '采纳此排期', variant: 'primary' }, { k: 'adjust', label: '调整后确认', variant: 'secondary', reason: true }],
  accept:   [{ k: 'pass', label: '通过验收', variant: 'primary' }, { k: 'return', label: '退回整改', variant: 'secondary', reason: true }, { k: 'transfer', label: '进入验收复核', variant: 'text', route: 'p-accept' }],
  review:   [{ k: 'pass', label: '采纳拆解', variant: 'primary' }, { k: 'return', label: '退回修改', variant: 'secondary', reason: true }],
  close:    [{ k: 'agree', label: '同意结项', variant: 'primary' }, { k: 'disagree', label: '不同意（须给理由）', variant: 'danger', reason: true }],
};

/* 本项目「超出边界 · 待人工拍板」事项（mock）
   每项含：boundary（为何越界 + 关联规则）+ fix（系统级优化建议，处置后沉淀/优化规则）
   + aiDone（AI 已在规则内做的动作）+ impactStats/impactList（影响面）。 */
const PIV_ITEMS = [
  { id: 'iv-1', type: 'kapian', sev: 'red', level: 'phase', ver: 'v1.1', urgency: '高', waited: '3h 12m',
    goal: '履约时效 < 4h', node: 'phase-a1',
    riskRef: { id: 'RK-0137-01', name: '实时路况数据源单点依赖' },
    boundary: { kind: 'exhausted', why: 'AI 验收官已自动重跑验收 2 次、自愈失败，超出「验收自愈」规则的自动放行上限，须人工裁定。', rule: { id: 'R-ACCEPT-LOOP', name: '逐级验收闭环' } },
    summary: '路况源选型连续两次验收未通过，实时数据管道时延超标，阶段目标「履约时效 < 4h」被阻断。',
    ai: '建议驳回并要求补充实时路况数据源后重新提交；放行后由 AI 员工自动接入并重跑验收。',
    fix: { kind: 'optimize', rule: '验收自愈失败时，自动附「根因数据缺口清单」随退回单下发，由 AI 执行官先行补数再提交，仅缺口无法自动补齐时才升级人工。', effect: '同类「数据缺口型」验收失败将由 AI 闭环，预计减少约 70% 同类拍板。', ruleRef: 'R-ACCEPT-LOOP' },
    ctx: { goal: '阶段目标：履约时效 < 4h', task: '事务 T-0312 · 接入实时路况', trail: '验收留痕 · 连续 2 次未通过' },
    aiDone: [
      { act: '自动重跑验收', actor: '验收 Agent', when: '09:12', desc: '按既定脚本重跑两轮，均因实时路况字段缺失而未通过。' },
      { act: '定位根因', actor: '诊断 Agent', when: '09:30', desc: '追溯到事务 T-0312 的数据源未接入实时路况，置信度 0.92。', basis: '验收日志 · 字段空值率 100%' },
      { act: '尝试自愈失败 · 升级人工', actor: '调度 Agent', when: '09:34', desc: '自动补数脚本无可用数据源，自愈耗尽，按规则升级人工裁定。' },
    ],
    impactStats: [{ v: '2', unit: '次', k: '自愈重试已耗尽', deltaTone: 'danger', delta: '阻断中' }, { v: '3h 12m', k: '阶段目标已阻断' }, { v: '2', unit: '个', k: '下游执行事务受阻' }],
    impactList: [{ text: '阶段目标「履约时效 < 4h」被阻断，状态置为受阻', icon: 'target', tone: 'danger' }, { text: '下游 2 条执行事务无法推进', icon: 'git-fork', tone: 'warning' }, { text: '关联事务 T-0312 处于挂起，待放行后执行', icon: 'square-check-big', tone: 'neutral' }] },

  { id: 'iv-3', type: 'schedule', level: 'task', ver: '阶段 v1.2', urgency: '中', waited: '46m',
    goal: '高峰运力排期资源冲突', node: 'task-0488',
    boundary: { kind: 'gap', why: '两条执行事务在高峰时段争抢同一运力池，自动调度无满足全部约束的可行解，且无「高峰运力优先级」规则可依，须人工取舍。', rule: { id: '—', name: '暂无对应规则' } },
    summary: '履约高峰期，两条执行事务在同一时段争抢运力池，AI 调度无可行解，需人工裁定优先级。',
    ai: '建议优先保障「履约时效」相关事务，另一条顺延 1 天；裁定后可沉淀为高峰运力优先级规则。',
    fix: { kind: 'create', rule: '新增「高峰运力优先级」规则：运力冲突时，按所支撑目标层级与紧急度自动排序，仅同级冲突才升级人工。', effect: '高峰期运力冲突由 AI 按规则自动取舍，无需逐次人工裁定。', ruleRef: null },
    ctx: { goal: '事务组：高峰运力调度', task: '事务 T-0488 / T-0492', trail: '排期留痕 · 资源冲突' },
    aiDone: [
      { act: '冲突检测', actor: '调度 Agent', when: '今日 07:58', desc: '识别两条执行事务在 18:00–21:00 高峰争抢同一运力池，自动求解无可行解。', basis: '排期留痕 · 冲突矩阵' },
      { act: '生成两套取舍方案', actor: '调度 Agent', when: '今日 08:02', desc: '已生成「保时效优先」与「均摊顺延」两套方案及影响评估，待人工取舍。' },
    ],
    impactStats: [{ v: '2', unit: '条', k: '冲突事务', deltaTone: 'warning' }, { v: '0', unit: '个', k: '自动可行解', deltaTone: 'danger' }, { v: '高峰', k: '冲突时段' }],
    impactList: [{ text: '不裁定则两条事务均被阻塞', icon: 'calendar-clock', tone: 'warning' }, { text: '裁定结论可直接沉淀为高峰运力优先级规则', icon: 'settings-2', tone: 'blue' }] },

  { id: 'iv-4', type: 'review', level: 'phase', ver: '调度域第 2 层', urgency: '中', waited: '48m',
    goal: '调度域目标拆解颗粒度', node: 'tree-sched-2',
    boundary: { kind: 'exhausted', why: '自动拆解已往返 3 次仍未收敛到执行事务层级，超出「自上而下拆解」规则的自动迭代上限，须人工裁定颗粒度。', rule: { id: 'R-DECOMP', name: '理想化状态自上而下拆解' } },
    summary: '目标拆解第 3 次往返：阶段目标颗粒度仍偏粗，未拆解至可执行的事务层级。',
    ai: '建议退回并指定拆解至执行事务层级后再提交。',
    fix: { kind: 'optimize', rule: '拆解规则增加「最小颗粒度=执行事务」硬约束与自动迭代上限（2 次）；超限即附颗粒度诊断升级人工，避免无效往返。', effect: '颗粒度不足将被规则前置拦截并自动细化，减少反复往返与人工裁定。', ruleRef: 'R-DECOMP' },
    ctx: { goal: '目标树 · 调度域第 2 层', task: '—', trail: '拆解审核留痕 · 往返 ×3' },
    aiDone: [
      { act: '自动拆解', actor: '拆解 Agent', when: '往返 ×3', desc: '已三次生成阶段目标拆解，每次按上轮意见细化，但颗粒度仍未到周目标层级。', basis: '拆解审核留痕 · 往返记录' },
      { act: '迭代耗尽 · 升级人工', actor: '拆解 Agent', when: '今日 10:02', desc: '自检判定仍为阶段级、达到自动迭代上限，提交人工裁定。' },
    ],
    impactStats: [{ v: '3', unit: '次', k: '拆解往返已耗尽', deltaTone: 'warning' }, { v: '第 2', unit: '层', k: '当前颗粒度' }, { v: '48m', k: '本轮已等待' }],
    impactList: [{ text: '调度域第 2 层无法向下展开为可执行事务', icon: 'git-fork', tone: 'warning' }, { text: '阻塞后续事务派发与 AI 员工调用', icon: 'square-check-big', tone: 'neutral' }] },

  { id: 'iv-5', type: 'close', level: 'ideal', ver: '理想化状态', urgency: '低', waited: '12h 10m',
    goal: '旧版调度规则全量下线', node: 'goal-ideal-2',
    boundary: { kind: 'mandate', why: '结项属高影响动作，「强制结项双重确认」规则强制保留人工签署，AI 不自动结项——此为制度刻意保留的人工确认点。', rule: { id: 'R-CLOSURE', name: '强制结项双重确认' } },
    summary: 'AI 判定旧版调度规则已被新引擎全量替代、相关阶段目标均已达成，备齐材料申请结项。',
    ai: '验收留痕完整、无遗留卡点，建议同意结项；同意后 AI 自动生成结项报告并归档。',
    fix: { kind: 'keep', rule: '结项双重确认为制度刻意保留的人工拍板点，不纳入自动化；AI 仅负责备齐材料与达成核验。', effect: '此类事项将长期保留人工确认，但 AI 会把材料准备做到「一键确认」。', ruleRef: 'R-CLOSURE' },
    ctx: { goal: '理想化状态：旧版规则下线', task: '事务 T-0102 · 灰度切流', trail: '结项审核留痕 · 待确认' },
    aiDone: [
      { act: '目标达成核验', actor: '验收 Agent', when: '昨日 14:00', desc: '逐项核对相关阶段目标均已验收通过，旧规则流量已归零。', basis: '验收留痕 · 全部通过' },
      { act: '生成结项材料', actor: '结项 Agent', when: '昨日 14:20', desc: '已生成结项报告草案与收益复盘，等待人工确认后归档。' },
    ],
    impactStats: [{ v: '100%', k: '阶段目标达成', deltaTone: 'success' }, { v: '0', unit: '个', k: '遗留卡点', deltaTone: 'success' }, { v: '0%', k: '旧规则流量', deltaTone: 'success' }],
    impactList: [{ text: '确认后该目标转入已结项，释放占用的 AI 员工配额', icon: 'package-check', tone: 'success' }, { text: '结项报告与全过程留痕归档至知识库', icon: 'library', tone: 'neutral' }] },
];

/* 实时边界事件：加载后从顶部脈冲滑入的一条新事项（演示「实时边界告警」）。 */
/* 纯函数：把 waited 展示串解析为分钟数，供「等待时长」排序用。
   支持 '3h 12m' / '46m' / '12h 10m' / '刚刚'(=0)；无法识别的串记 0，不抛错。
   ⚠后端契约：接口化后应直接下发 waited_minutes 数值字段，前端不再解析展示串。 */
function pivWaitedMins(w) {
  if (!w || w === '刚刚') return 0;
  const h = /(\d+)\s*h/.exec(w), m = /(\d+)\s*m/.exec(w);
  return (h ? parseInt(h[1], 10) * 60 : 0) + (m ? parseInt(m[1], 10) : 0);
}

const PIV_NEW = { id: 'iv-new', type: 'kapian', sev: 'red', level: 'mid', ver: '实时', urgency: '高', waited: '刚刚',
  goal: '调度时效提升 30%', node: 'goal-mid-1', _new: true,
  riskRef: { id: 'RK-0137-02', name: '调度 AI 员工调用超时率突增' },
  boundary: { kind: 'threshold', why: '调度 AI 员工调用超时率突增至 6.2%，突破实时阈值（5%），AI 已自动降级保护但根因超出自治范围，须人工核查。', rule: { id: 'R-RISK-TREND', name: '风险分级趋势降权' } },
  summary: '新边界事件：调度 AI 员工调用超时率突增至 6.2%，触发实时阈值，已自动降级、根因待核查。',
  ai: '建议立即转入卡点处置，核查算力与依赖服务状态。',
  fix: { kind: 'optimize', rule: '将「超时率突增 + 已自动降级且服务未雪崩」归类为观察级而非阻断级，给 AI 一个自愈观察窗口后再决定是否升级人工。', effect: '短时抖动不再立即打扰人工，仅持续恶化才升级。', ruleRef: 'R-RISK-TREND' },
  ctx: { goal: '中短期目标：调度时效提升 30%', task: '事务 T-0299 · 实时调度', trail: '风险留痕 · 阈值告警（实时）' },
  aiDone: [
    { act: '实时阈值告警', actor: '监控 Agent', when: '刚刚', desc: '调度 AI 员工调用超时率由 1.1% 突增至 6.2%，超过实时阈值（5%）。', basis: '风险留痕 · 实时告警' },
    { act: '自动降级保护', actor: '调度 Agent', when: '刚刚', desc: '已对超时请求启用排队降级，避免雪崩，但根因待人工核查。' },
  ],
  impactStats: [{ v: '6.2%', k: '调用超时率', deltaTone: 'danger', delta: '突增' }, { v: '5%', k: '实时阈值' }, { v: '已降级', k: '保护状态', deltaTone: 'warning' }],
  impactList: [{ text: '实时调度时效受影响，威胁中短期目标', icon: 'target', tone: 'danger' }, { text: '已自动降级，但根因（算力 / 依赖服务）待核查', icon: 'server', tone: 'warning' }],
  route: 'p-kapian', nodeId: 'phase-a1' };

/* ---------- 处置档案（抽屉只读档案体） ----------
   PivDisposalBody：用 doc_kit 原语拼装出一份完整处置档案（边界原因/概要/AI 已做动作/
     影响面/AI 建议/系统级优化）。只读展示，动作在底部 PivDisposalActions。 */
function PivDisposalBody({ item, onNavigate }) {
  const t = PIV_TYPE[item.type];
  const lv = window.HOME_LEVEL[item.level];
  const bk = PIV_BK[item.boundary.kind];
  const metaItems = [
    { k: '事项类型', v: t.label },
    { k: '关联目标', v: item.goal },
    { k: '目标层级', v: lv ? lv.label : '—' },
    { k: '边界原因', v: <b style={{ color: bk.c }}>{bk.label}</b> },
    { k: '紧急度', v: <b style={{ color: item.urgency === '高' ? 'var(--danger)' : item.urgency === '中' ? 'var(--warning)' : 'var(--text-500)' }}>{item.urgency}</b> },
    { k: '已等待', v: <span className="mono">{item.waited}</span> },
  ];
  const ctxPeople = [
    { role: '关联目标', who: item.ctx.goal, icon: 'target' },
    { role: '关联事务', who: item.ctx.task, icon: 'square-check-big' },
    { role: '留痕链', who: item.ctx.trail, icon: 'history' },
  ];
  const fix = item.fix;
  const fixLabel = { optimize: '优化规则', create: '沉淀新规则', keep: '制度保留' }[fix.kind];
  return (
    <DocDoc>
      <DocBanner tone={item.type === 'close' ? 'success' : 'ai'} icon={item._new ? 'zap' : 'sparkles'}>
        AI 已在规则内自主处理至此并备齐材料；该事项因「{bk.label}」超出自治边界，剩余决策须人工拍板。处置后请一并确认下方的系统级优化，让同类情形未来自动闭环。
      </DocBanner>

      <DocSec no="01" title="为何需要你 · 边界原因" icon="git-pull-request-arrow">
        <div className="ivx-why-box" style={{ '--bk-c': bk.c, '--bk-bg': bk.bg }}>
          <span className="ivx-why-tag" style={{ color: bk.c, background: bk.bg }}><Icon name={bk.icon} size={12} color={bk.c} />{bk.label}</span>
          <p className="ivx-why-text">{item.boundary.why}</p>
          <div className="ivx-why-rule">
            <Icon name="scale" size={12} color="var(--text-400)" />关联规则
            {item.boundary.rule.id && item.boundary.rule.id !== '—'
              ? <button className="ivx-rule-link" onClick={() => onNavigate && onNavigate('rules')}><span className="mono">{item.boundary.rule.id}</span> · {item.boundary.rule.name}<Icon name="arrow-up-right" size={11} color="var(--blue-primary)" /></button>
              : <span style={{ color: 'var(--text-500)' }}>{item.boundary.rule.name}</span>}
          </div>
        </div>
      </DocSec>

      <DocSec no="02" title="事项概要" icon="file-badge"><DocMeta items={metaItems} /></DocSec>

      <DocSec no="03" title={t.label + ' · 详情'} icon={t.icon}>
        <DocPara>{item.summary}</DocPara>
        <div style={{ marginTop: 12 }}><DocPeople rows={ctxPeople} /></div>
        {item.riskRef && onNavigate && (
          <button className="kp-link" style={{ marginTop: 12 }} onClick={() => onNavigate('p-risk')}>
            <span className="kp-link-ico" style={{ background: 'var(--danger-bg)' }}><Icon name="radar" size={16} color="var(--danger)" /></span>
            <span className="kp-link-main">
              <span className="kp-link-k">关联风险事件 · <span className="mono">{item.riskRef.id}</span></span>
              <span className="kp-link-v">该事项由风险「{item.riskRef.name}」越界上抛 · 查看完整风险档案</span>
            </span>
            <Icon name="arrow-up-right" size={16} color="var(--text-400)" />
          </button>
        )}
        {item.type === 'kapian' && onNavigate && (
          <button className="kp-link" style={{ marginTop: 12 }} onClick={() => onNavigate('p-kapian', { nodeId: item.nodeId || 'phase-a1' })}>
            <span className="kp-link-ico" style={{ background: 'var(--warning-bg)' }}><Icon name="alert-triangle" size={16} color="var(--warning)" /></span>
            <span className="kp-link-main">
              <span className="kp-link-k">逐环审核 · 卡点上下文</span>
              <span className="kp-link-v">查看完整卡点处置工作台</span>
            </span>
            <Icon name="arrow-up-right" size={16} color="var(--text-400)" />
          </button>
        )}
      </DocSec>

      {item.aiDone && (
        <DocSec no="04" title="AI 已做动作（规则内自治）" icon="bot">
          <DocChain items={item.aiDone.map(a => ({ ...a, ai: true }))} />
        </DocSec>
      )}

      {item.impactStats && (
        <DocSec no="05" title="影响面" icon="radar">
          <DocStats items={item.impactStats} />
          {item.impactList && <div style={{ marginTop: 14 }}><DocList items={item.impactList} /></div>}
        </DocSec>
      )}

      <DocSec no="06" title="处置方案 · AI 建议" icon="lightbulb">
        <DocAINote>{item.ai}</DocAINote>
        <p className="t-micro" style={{ color: 'var(--text-400)', marginTop: 10 }}>
          <Icon name="info" size={12} color="var(--text-400)" style={{ verticalAlign: '-2px', marginRight: 4 }} />
          在下方选择处置动作；处置结果与理由将一并写入留痕。
        </p>
      </DocSec>

      <DocSec no="07" title="根因与系统级优化 · 避免再次发生" icon="settings-2">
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
    </DocDoc>
  );
}

/* ---------- 处置动作（抽屉底部） ----------
   PivDisposalActions：按事项类型渲染动作按钮。
   二步确认：reason=true 的动作首点展开理由输入（pending）、填完再点才 commit；
     route 动作直接跳转。 */
function PivDisposalActions({ item, onDispose }) {
  const [pending, setPending] = React.useState(null);
  const [reason, setReason] = React.useState('');
  const actions = PIV_ACTIONS[item.type];
  React.useEffect(() => { setPending(null); setReason(''); }, [item.id]);
  const commit = (act) => {
    if (act.route) { onDispose(item, act, ''); return; }
    if (act.reason && pending !== act.k) { setPending(act.k); return; }
    if (act.reason && !reason.trim()) return;
    onDispose(item, act, reason.trim());
  };
  return (
    <div className="disp-foot">
      {pending && (
        <div className="disp-reason">
          <label className="t-caption" style={{ fontWeight: 500, color: 'var(--text-700)' }}>处置理由 / 修改意见<span style={{ color: 'var(--danger)' }}> *</span></label>
          <textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="将随处置一并写入留痕，AI 员工与协作方可见…" autoFocus />
        </div>
      )}
      <div className="disp-actions">
        {actions.map(a => (
          <Button key={a.k} variant={a.variant} icon={a.route ? 'arrow-right' : undefined}
            onClick={() => commit(a)}
            disabled={pending && pending !== a.k && a.reason}
            className={pending === a.k ? 'is-armed' : ''}>
            {pending === a.k ? '确认处置' : a.label}
          </Button>
        ))}
        {pending && <Button variant="text" onClick={() => { setPending(null); setReason(''); }}>取消</Button>}
      </div>
    </div>
  );
}

/* ---------- 列表骨架 ---------- */
function PivSkel() {
  return (
    <div className="iv-card" style={{ cursor: 'default' }}>
      <span className="iv-card-bar" style={{ background: 'var(--divider)' }} />
      <div className="iv-card-main">
        <div style={{ display: 'flex', gap: 10 }}><Skel w={160} h={14} /><Skel w={90} h={14} /></div>
        <Skel w="90%" h={13} style={{ marginTop: 12 }} />
        <Skel w="60%" h={12} style={{ marginTop: 12 }} />
      </div>
    </div>
  );
}

/* ---------- 人的工作方式卡片 ---------- */
function PivModeCard({ icon, title, desc, tag, onClick, children }) {
  if (children) return <div className="ivx-mode" data-as="wrap">{children}</div>;
  return (
    <button className="ivx-mode" onClick={onClick}>
      <span className="ivx-mode-ico"><Icon name={icon} size={17} color="var(--blue-primary)" /></span>
      <span className="ivx-mode-main">
        <span className="ivx-mode-t">{title}<span className="ivx-mode-tag">{tag}</span></span>
        <span className="ivx-mode-d">{desc}</span>
      </span>
      <Icon name="arrow-right" size={15} color="var(--text-400)" />
    </button>
  );
}

/* ---------- 母图截断（canon redline · consensus_design.md L30/L96）----------
   MOTHER_LEVELS：母项目作用域允许的目标层级——仅 ideal（理想化状态）与 mid（中短期）。
   visibleByScope：唯一截断纯函数。parent_planning 仅保留 MOTHER_LEVELS 层级；
     child_execution（子项目）不截断、全层级展示。列表 / 计数 / 筛选 / 实时脉冲均消费其输出。
   @param {PivItem[]} allItems  @param {ProjectType} projectType  @returns {PivItem[]} */
const MOTHER_LEVELS = new Set(['ideal', 'mid']);
function visibleByScope(allItems, projectType) {
  return projectType === 'parent_planning' ? allItems.filter(i => MOTHER_LEVELS.has(i.level)) : allItems;
}

/* ============================================================
   母项目 · 介入工作台（人机协作台）— MotherCollaborationConsole
   ------------------------------------------------------------
   作用：母项目（规划型）的「介入工作台」= 母项目主创需要参与的人机协作的统一入口。
        母项目的工作性质是「规划」，且本台只承载"项目主创"职责内的协作，收敛为两类：
          · 规划确认（plan）   ：AI 拆解中短期目标 → 候选子项目，待你确认入池 / 删除（复用 PlanningDrawer）。
          · 联动复盘（review） ：子项目进度回灌中短期目标，待你复盘并确认是否连带三根基（复用 ReviewDrawer）。
        ⚠ 边界拍板（AI 自治越界、高影响动作的最终签署）不在此——那是「项目集负责人」的治理职责，
          归属「管理工作台」按项目集统一拍板（见 awaiting 组合级介入工作台），不混入母项目主创的规划台。
   数据：window.motherCollabTasks()（plan/review，pages_ds11_planning_data.jsx）。
   ⚠后端契约：plan/review 队列来自后端母项目待办聚合；本前端只做汇聚展示。
   ============================================================ */
const MC_CAT = {
  plan:     { label: '规划确认', icon: 'git-fork',  c: 'var(--ai)',          bg: 'var(--ai-soft)' },
  review:   { label: '联动复盘', icon: 'git-merge', c: 'var(--blue-primary)', bg: 'var(--blue-tint)' },
};

function MotherCollaborationConsole({ project, onNavigate }) {
  const p = { ...window.PROJECT_META, ...(project || {}) };
  const tasks = (window.motherCollabTasks && window.motherCollabTasks()) || { plan: [], review: [] };

  const [loading, setLoading] = React.useState(true);
  const [cat, setCat] = React.useState('all');            // all | plan | review
  const [planMid, setPlanMid] = React.useState(null);     // 打开规划抽屉
  const [reviewMid, setReviewMid] = React.useState(null); // 打开联动复盘抽屉

  React.useEffect(() => { const t = setTimeout(() => setLoading(false), 500); return () => clearTimeout(t); }, []);
  React.useEffect(() => { refreshIcons(); });

  const counts = { all: tasks.plan.length + tasks.review.length, plan: tasks.plan.length, review: tasks.review.length };

  const show = (k) => cat === 'all' || cat === k;
  const catList = [['all', '全部', 'layers'], ['plan', MC_CAT.plan.label, MC_CAT.plan.icon], ['review', MC_CAT.review.label, MC_CAT.review.icon]];

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: p.name }, { label: '介入工作台' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="git-pull-request-arrow" size={22} color="var(--blue-primary)" /></span>
          <div><h1 className="t-h1">介入工作台</h1></div>
        </div>
        <div className="page-head-right">
          {typeof FeedbackEntry !== 'undefined' && <FeedbackEntry context={{ scene: '母项目 · 介入工作台', did: `正在处理「${p.name}」的规划协作（拆解确认 / 联动复盘）`, ask: '协作流程、拆解质量或复盘逻辑' }} onClick={() => {}} />}
          <Button variant="secondary" size="sm" icon="layout-dashboard" onClick={() => onNavigate && onNavigate('p-home')}>返回项目主页</Button>
        </div>
      </div>

      {/* 协作类型筛选 */}
      <div className="ivx-filter">
        {catList.map(([k, label, icon]) => (
          <button key={k} className="ivx-filter-btn" data-on={cat === k} onClick={() => setCat(k)}>
            <Icon name={icon} size={14} color={cat === k ? 'var(--blue-primary)' : (MC_CAT[k] ? MC_CAT[k].c : 'var(--text-500)')} />
            {label}
            <span className="mono ivx-filter-n">{loading ? '·' : counts[k]}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="iv-list">{[0, 1, 2].map(i => <PivSkel key={i} />)}</div>
      ) : counts.all === 0 ? (
        <Card><EmptyState glyph="circle-check" title="暂无待你处理的协作" desc="AI 的规划、拆解与复盘都在规则内自治推进；需要你确认时会汇聚到这里。" /></Card>
      ) : (
        <div className="mc-list">
          {show('plan') && tasks.plan.map(t => (
            <button key={t.midId} className="mc-card" data-kind="plan" onClick={() => setPlanMid(t.midId)}>
              <span className="mc-card-bar" style={{ background: MC_CAT.plan.c }} />
              <div className="mc-card-main">
                <div className="mc-card-top">
                  <span className="mc-tag" style={{ color: MC_CAT.plan.c, background: MC_CAT.plan.bg }}><Icon name={MC_CAT.plan.icon} size={12} color={MC_CAT.plan.c} />{MC_CAT.plan.label}</span>
                  <span className="mc-card-title">{t.title}</span>
                  {t.status === 'kapian' && <span className="mc-flag mc-flag-kapian"><Icon name="alert-triangle" size={11} color="var(--danger)" />卡点</span>}
                </div>
                <div className="mc-why"><Icon name="sparkles" size={13} color="var(--ai)" /><span className="mc-why-label">待你确认</span>AI 已拆解 <b>{t.count}</b> 个候选子项目，待你逐条确认边界并入池（拆错可删除并沉淀拆解记忆）。</div>
              </div>
              <span className="mc-cta">确认拆解<Icon name="chevron-right" size={16} color="var(--text-400)" /></span>
            </button>
          ))}
          {show('review') && tasks.review.map(t => (
            <button key={t.midId} className="mc-card" data-kind="review" onClick={() => setReviewMid(t.midId)}>
              <span className="mc-card-bar" style={{ background: MC_CAT.review.c }} />
              <div className="mc-card-main">
                <div className="mc-card-top">
                  <span className="mc-tag" style={{ color: MC_CAT.review.c, background: MC_CAT.review.bg }}><Icon name={MC_CAT.review.icon} size={12} color={MC_CAT.review.c} />{MC_CAT.review.label}</span>
                  <span className="mc-card-title">{t.title}</span>
                  {t.status === 'review' && <span className="mc-flag mc-flag-review"><Icon name="loader" size={11} color="var(--warning)" />审核中</span>}
                </div>
                <div className="mc-why"><Icon name="git-merge" size={13} color="var(--blue-primary)" /><span className="mc-why-label">待你复盘</span><b>{t.feeds}</b> 个子项目进度已回灌（汇聚 {t.rollup}%），待你复盘结论{t.triggers ? <>，并确认是否连带触发 <b>{t.triggers}</b> 项根基复盘</> : null}。</div>
              </div>
              <span className="mc-cta">联动复盘<Icon name="chevron-right" size={16} color="var(--text-400)" /></span>
            </button>
          ))}
        </div>
      )}

      {/* 边界拍板入口已迁出：那是项目集负责人在「管理工作台」的治理职责，不在母项目主创的规划台 */}

      {/* 复用母工作台两个抽屉：规划（拆解确认）/ 联动复盘 */}
      {window.PlanningDrawer && <window.PlanningDrawer midId={planMid} onClose={() => setPlanMid(null)} onNavigate={(r) => { setPlanMid(null); onNavigate && onNavigate(r); }} />}
      {window.ReviewDrawer && <window.ReviewDrawer midId={reviewMid} onClose={() => setReviewMid(null)} onDrill={(c) => { setReviewMid(null); window.__drillToSub && window.__drillToSub(c); }} children_={window.DS10_CHILDREN || []} />}
    </div>
  );
}

/* ---------- 项目级介入工作台 · 入口（按作用域分流） ----------
   母项目（parent_planning）→ MotherCollaborationConsole（规划协作台）；
   子项目（child_execution）→ ChildIntervene（执行型 AI 自治边界控制台）。 */
function ProjectIntervene({ project, onNavigate }) {
  const projectType = (project && project.project_type) || (window.PROJECT_META && window.PROJECT_META.project_type) || 'parent_planning';
  if (projectType === 'parent_planning') return <MotherCollaborationConsole project={project} onNavigate={onNavigate} />;
  return <ChildIntervene project={project} onNavigate={onNavigate} />;
}

/* ---------- 子项目级介入工作台主页面 ----------
   ChildIntervene：状态 items 事项列表；bk 边界筛选；sort 排序；active 当前抽屉。
   实时边界事件：加载完成 ~5s 后从顶部脈冲滑入一条新事项（PIV_NEW）。
   dispose：route 动作跳转；其余从列表移除并弹 Toast（有 fix 则提示「送治理确认」）。 */
function ChildIntervene({ project, onNavigate }) {
  // 作用域类型：子项目（child_execution）全层级展示。
  const projectType = (project && project.project_type) || (window.PROJECT_META && window.PROJECT_META.project_type) || 'child_execution';
  const [loading, setLoading] = React.useState(true);
  const [items, setItems] = React.useState(() => visibleByScope(PIV_ITEMS, projectType));
  const [bk, setBk] = React.useState('all');
  const [sort, setSort] = React.useState('urgency');
  const [active, setActive] = React.useState(null);
  const [toast, setToast] = React.useState(null);
  const newAddedRef = React.useRef(false);
  const p = { ...window.PROJECT_META, ...(project || {}) };

  React.useEffect(() => { const t = setTimeout(() => setLoading(false), 600); return () => clearTimeout(t); }, []);
  React.useEffect(() => { refreshIcons(); });

  // 实时边界事件：加载完成 ~5s 后脉冲滑入
  React.useEffect(() => {
    if (loading || newAddedRef.current) return;
    const t = setTimeout(() => {
      newAddedRef.current = true;
      // 实时脉冲同样走截断纯函数：仅当 PIV_NEW 层级在当前作用域可见时才插入，不旁路。
      const incoming = visibleByScope([PIV_NEW], projectType);
      if (incoming.length) setItems(prev => [...incoming, ...prev]);
    }, 5200);
    return () => clearTimeout(t);
  }, [loading]);

  const bkCounts = React.useMemo(() => {
    const c = { all: items.length };
    Object.keys(PIV_BK).forEach(k => c[k] = items.filter(i => i.boundary.kind === k).length);
    return c;
  }, [items]);

  const urgOrder = { '高': 0, '中': 1, '低': 2 };
  const view = React.useMemo(() => {
    let v = bk === 'all' ? items : items.filter(i => i.boundary.kind === bk);
    // 紧急度：高→中→低，同级按等待时长降序；等待时长：等得越久越靠前（pivWaitedMins 解析 waited 串）。
    v = [...v].sort((a, b) => sort === 'urgency'
      ? (urgOrder[a.urgency] - urgOrder[b.urgency]) || (pivWaitedMins(b.waited) - pivWaitedMins(a.waited))
      : pivWaitedMins(b.waited) - pivWaitedMins(a.waited));
    return v;
  }, [items, bk, sort]);

  const dispose = (item, act, reason) => {
    if (act.route) { setActive(null); onNavigate && onNavigate(act.route, item.nodeId ? { nodeId: item.nodeId } : (act.route === 'p-kapian' ? { nodeId: item.node } : undefined)); return; }
    setItems(prev => prev.filter(i => i.id !== item.id));
    setActive(null);
    const hasFix = item.fix && item.fix.kind !== 'keep';
    setToast(hasFix
      ? { msg: `已处置「${PIV_TYPE[item.type].label}」· 已生成规则${item.fix.kind === 'create' ? '沉淀' : '优化'}建议`, action: '送治理确认', onAction: () => { setToast(null); onNavigate && onNavigate('rules'); } }
      : { msg: `已处置「${PIV_TYPE[item.type].label}」· 已写入留痕`, action: '查看留痕', onAction: () => { setToast(null); onNavigate && onNavigate('trace'); } });
  };

  const filterList = [['all', '全部边界', 'layers'], ...Object.keys(PIV_BK).map(k => [k, PIV_BK[k].label, PIV_BK[k].icon])];

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: p.name }, { label: '介入工作台' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="git-pull-request-arrow" size={22} color="var(--blue-primary)" /></span>
          <div><h1 className="t-h1">介入工作台</h1></div>
        </div>
        <div className="page-head-right">
          {typeof FeedbackEntry !== 'undefined' && <FeedbackEntry context={{ scene: '项目级 · 介入工作台', did: `正在审视「${p.name}」的 AI 自治运行`, ask: '运行偏差、规则盲区或希望优化的处置逻辑' }} onClick={() => {}} />}
        </div>
      </div>

      {/* 运行模型横幅已移除（功能页不放概念说明）：
         ·「自治闭环率 / 自治处置」属项目运行健康指标 → 已落到项目主页 hero meta（PROJECT_META.autonomy）；
         ·「待拍板 N」是本页队列数据 → 下方工具行左侧呈现。 */}

      {/* 边界外 · 待人工拍板：仅排序（计数已由下方筛选 chips 的「全部边界 N」承载） */}
      <div className="ivx-q-head" style={{ justifyContent: 'flex-end' }}>
        <div className="iv-sort">
          <span className="t-micro" style={{ color: 'var(--text-400)' }}>排序</span>
          <button className="iv-sort-btn" data-on={sort === 'urgency'} onClick={() => setSort('urgency')}>紧急度</button>
          <button className="iv-sort-btn" data-on={sort === 'waited'} onClick={() => setSort('waited')}>等待时长</button>
        </div>
      </div>

      {/* 边界原因筛选 */}
      <div className="ivx-filter">
        {filterList.map(([k, label, icon]) => (
          <button key={k} className="ivx-filter-btn" data-on={bk === k} onClick={() => setBk(k)}>
            <Icon name={icon} size={14} color={bk === k ? 'var(--blue-primary)' : (PIV_BK[k] ? PIV_BK[k].c : 'var(--text-500)')} />
            {label}
            <span className="mono ivx-filter-n">{loading ? '·' : bkCounts[k]}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="iv-list">{[0, 1, 2].map(i => <PivSkel key={i} />)}</div>
      ) : view.length === 0 ? (
        <Card><EmptyState glyph="circle-check" title={bk === 'all' ? '没有超出边界的事项' : '该边界类型暂无事项'} desc="所有事务都在规则内由 AI 自治闭环，无需人工拍板。这正是流水线追求的理想状态。" action={<span className="pill" style={{ background: 'var(--success-bg)', color: 'var(--success)' }}><span className="dot" style={{ background: 'var(--success)' }} />全自治运行</span>} /></Card>
      ) : (
        <div className="iv-list">
          {view.map(item => {
            const t = PIV_TYPE[item.type];
            const lv = window.HOME_LEVEL[item.level];
            const bki = PIV_BK[item.boundary.kind];
            const barColor = item.type === 'kapian' ? PIV_SEV[item.sev] : `var(--${t.tone === 'neutral' ? 'border-300' : t.tone})`;
            return (
              <button key={item.id} className={`iv-card${item._new ? ' pulse-in' : ''}`} onClick={() => setActive(item)}>
                <span className="iv-card-bar" style={{ background: bki.c }} />
                <div className="iv-card-main">
                  <div className="iv-card-top">
                    <span className="ivx-bk" style={{ color: bki.c, background: bki.bg }}><Icon name={bki.icon} size={12} color={bki.c} />{bki.label}</span>
                    <span className="iv-proj">{item.goal}</span>
                    {lv && <span className="iv-level"><Icon name={lv.icon} size={12} color="var(--text-400)" />{lv.label}</span>}
                    <span className="iv-type-tag" style={{ color: barColor, background: item.type === 'kapian' ? (item.sev === 'red' ? 'var(--danger-bg)' : 'var(--warning-bg)') : `var(--${t.tone === 'neutral' ? 'neutral-bg' : t.tone + '-bg'})` }}>
                      <Icon name={t.icon} size={13} color={barColor} />{t.label}
                    </span>
                    {item._new && <span className="iv-new-tag">新</span>}
                    <span className="iv-waited mono"><Icon name="clock" size={13} color="var(--text-400)" />{item.waited}</span>
                  </div>
                  <div className="ivx-why-line"><Icon name="git-pull-request-arrow" size={13} color={bki.c} /><span className="ivx-why-label">为何需要你</span>{item.boundary.why}</div>
                  <div className="iv-ai"><Icon name="sparkles" size={14} color="var(--ai)" /><span className="iv-ai-label">AI 建议</span>{item.ai}</div>
                </div>
                <span className="iv-urg" data-u={item.urgency}>{item.urgency}</span>
                <Icon name="chevron-right" size={18} color="var(--text-400)" />
              </button>
            );
          })}
        </div>
      )}

      <Drawer
        open={!!active}
        onClose={() => setActive(null)}
        width={620}
        icon={active ? { name: PIV_TYPE[active.type].icon, color: active.type === 'kapian' ? PIV_SEV[active.sev] : 'var(--blue-primary)' } : null}
        title={active ? active.goal : ''}
        sub={active ? `${(window.HOME_LEVEL[active.level] || {}).label || ''} · ${PIV_TYPE[active.type].label} · 处置档案` : ''}
        headRight={active && typeof FeedbackEntry !== 'undefined' && (
          <FeedbackEntry label="反馈"
            context={{ scene: '项目级 · 介入工作台 · 处置档案', did: `当前查看「${active.goal}」的${PIV_TYPE[active.type].label}处置档案（边界原因：${PIV_BK[active.boundary.kind].label}）`, ask: 'AI 的处置建议、边界判定或系统级规则优化建议' }}
            onClick={() => {}} />
        )}
        footer={active && <PivDisposalActions item={active} onDispose={dispose} />}
      >
        {active && <PivDisposalBody item={active} onNavigate={onNavigate} />}
      </Drawer>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

Object.assign(window, { ProjectIntervene, PIV_ITEMS, PIV_TYPE, PIV_BK, visibleByScope });
