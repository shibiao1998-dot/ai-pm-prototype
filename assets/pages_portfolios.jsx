/* ============================================================
   DS-12 · 项目集管理（治理组 · master-data 维护）
   ------------------------------------------------------------
   作用：项目集（Portfolio）实体本身的治理 / CRUD。项目集是
         「项目组合 → 母项目 → 子项目」层级里最上层的战略归类单元，
         备选池与立项都归属到某个项目集。本页是项目集名称 / 元数据的
         **唯一权威维护处**（master-data）——区别于「项目总览 home」与
         「项目列表 projects」那两个**项目视图**，职责不重叠、不合并。

   功能区：① 列表（active + 已停用 / 五项元数据截断 / 状态徽章 / 挂载计数）
           ② 新建项目集（仅 admin）
           ③ 详情·编辑抽屉（RBAC 三态字段 + 编辑履历 旧→新）
           ④ 停用 → 引导式迁移向导（state machine · 逐项处置）
           ⑤ 重新启用（仅 admin · 作用于已停用项目集）

   /* ---------- 页面契约 ---------- */
   /* ① 上游入口：左侧导航「治理」组 NAV 条目（route='portfolios'）。
         条目与页内各动作按访问者 RBAC 授权显隐（见 PF_ACTORS / pfCan*）。
      ② 下游跳转：停用向导内「改派」把 项目/候选/成员 迁到目标活跃项目集
         （无独立跳页，迁移在向导内完成并回写计数）。
      ③ 页内数据流主链路：
         portfolios(state) ──渲染──▶ 列表 / 抽屉
           · 编辑保存：pfApplyEdits() 算 diff → 追加 Revision 履历 → 更新实体（保存即生效，无审批）
           · 新建：pfNewPortfolio() → push 实体
           · 停用：向导 pfWizReduce 状态机 → 复核确认 → status=inactive + 计数清零
           · 重新启用：status=active
      ④ 后端契约点（mock 待替换，详见各 ⚠ 标注）：
         ⚠ GET  /api/portfolios?include_inactive=
         ⚠ POST /api/portfolios
         ⚠ PATCH /api/portfolios/{id}
         ⚠ GET  /api/portfolios/{id}/migration-preview
         ⚠ POST /api/portfolios/{id}/deactivate
         ⚠ POST /api/portfolios/{id}/reactivate
   */

/* ============================================================
   数据模型（@typedef · PRD 固定枚举照用）
   ------------------------------------------------------------
   @typedef {'active'|'inactive'} PortfolioStatus  项目集状态：活跃 / 已停用

   @typedef {Object} PortfolioCounts  挂载计数（只读派生 · 真实由后端聚合）
   @property {number} projects    在跑项目数
   @property {number} candidates  备选池候选数
   @property {number} members     成员数

   @typedef {Object} Portfolio  项目集实体（master-data）
   @property {string} id             PF-NNNN 主键
   @property {string} name           名称
   @property {string} owner          主负责人名（展示用 · 完整负责人列表见团队成员 tab / pfOwners）
   @property {string} definition     定义
   @property {string} boundary       边界范围 —— AI 把战略输入路由到对应项目集的权威参考
   @property {string} strategyFocus  所服务的战略方向（自由文本，非结构化战略条款链接）
   @property {PortfolioStatus} status
   @property {PortfolioCounts} counts

   @typedef {Object} Revision  编辑留痕（旧→新）
   @property {string} field      变更字段
   @property {string} oldValue   旧值
   @property {string} newValue   新值
   @property {string} actor      操作人
   @property {string} at         时间

   @typedef {'admin'|'owner'|'viewer'} PfRole  RBAC 三态角色
   @typedef {'project'|'candidate'|'member'} PfAffectKind  受影响项类型
   @typedef {Object} PfAffectItem
   @property {PfAffectKind} kind
   @property {string} id
   @property {string} name
   @property {string} [pid]
   ============================================================ */

/* ---------- 字段元数据（驱动表单 / 编辑渲染） ----------
   key 与 Portfolio 字段一一对应；boundary 标注其 AI 路由权威语义。 */
const PF_FIELDS = [
  { key: 'name',          label: '名称',         icon: 'folder-kanban', type: 'text',     ph: '项目集名称' },
  { key: 'owner',         label: '主负责人',     icon: 'user',          type: 'text',     ph: '项目集主负责人', hint: '展示用主负责人 · 完整负责人/主创/共创于「团队成员」tab 维护' },
  { key: 'definition',    label: '定义',         icon: 'file-text',     type: 'textarea', ph: '该项目集承载的业务范畴与目标' },
  { key: 'boundary',      label: '边界范围',     icon: 'scan-line',     type: 'textarea', ph: '哪些战略输入应归入本集', hint: 'AI 路由战略输入的权威参考' },
  { key: 'strategyFocus', label: '所服务战略方向', icon: 'compass',      type: 'textarea', ph: '本集服务的战略方向（自由文本）', hint: '自由文本 · 非结构化战略条款链接' },
];
const PF_ALL_FIELDS  = PF_FIELDS.map(f => f.key);            // admin 可改全字段
const PF_LEAD_FIELDS = ['definition', 'boundary', 'strategyFocus']; // owner（项目集负责人）仅可改这三项（且限本人项目集）

/* ---------- 种子项目集（service/fulfill/growth/data 为初始种子 + 1 条已停用） ----------
   复用 pages_projects.jsx 的 4 个种子身份（id/name/owner 对齐），在此扩展为完整 master-data。
   本页是这些项目集可增删改的权威来源；其余页面只是按 id 引用，不再造第二个编辑器。
   ⚠后端契约: GET /api/portfolios?include_inactive=<bool> */
const PF_SEED = [
  { id: 'PF-0001', key: 'service', name: '客户服务自助化', owner: '苏婧', status: 'active',
    definition: '面向 C 端与坐席的服务自助化能力建设，覆盖在线客服、自助工单与知识自助检索。',
    boundary: '凡涉及「客户咨询、投诉、自助办理、坐席提效」的战略输入归入本集；纯营销获客类不属此集。',
    strategyFocus: '客户自助率 ≥ 70%，降低人工坐席负载、缩短首次响应时长。',
    counts: { projects: 3, candidates: 4, members: 6 } },
  { id: 'PF-0002', key: 'fulfill', name: '履约与供应链', owner: '何沛', status: 'active',
    definition: '订单履约、运力调度、库存与供应链协同的端到端能力归集。',
    boundary: '涉及「履约时效、运力、库存、仓配、供应商协同」的战略输入归入本集；财务结算类归数据中台。',
    strategyFocus: '履约时效与成本双优，区域运力可预测、可调度。',
    counts: { projects: 4, candidates: 3, members: 8 } },
  { id: 'PF-0003', key: 'growth', name: '增长与营销', owner: '林越', status: 'active',
    definition: '获客、转化、会员运营与营销内容生产的增长能力归集。',
    boundary: '涉及「拉新、转化、会员留存、营销内容、选址拓展」的战略输入归入本集；服务自助类不属此集。',
    strategyFocus: '低成本规模化获客，会员生命周期价值最大化。',
    counts: { projects: 3, candidates: 5, members: 5 } },
  { id: 'PF-0004', key: 'data', name: '数据与财务中台', owner: '周岚', status: 'active',
    definition: '数据治理、报表、财务自动化与对账凭证识别的中台能力归集。',
    boundary: '涉及「数据资产、报表、财务结算、对账、凭证、合同抽取」的战略输入归入本集。',
    strategyFocus: '财务与数据全流程自动化，凭证与对账零人工干预。',
    counts: { projects: 4, candidates: 2, members: 7 } },
  { id: 'PF-0005', key: 'offline', name: '线下门店数字化', owner: '高远', status: 'inactive',
    definition: '线下门店 POS、巡店、导购助手等门店侧数字化能力（业务收缩后已停用）。',
    boundary: '涉及「线下门店运营、巡店、导购、门店 POS」的战略输入——已停用，新输入请改路由到增长与营销。',
    strategyFocus: '（已停用）原服务方向：门店坪效与导购转化提升。',
    counts: { projects: 0, candidates: 0, members: 0 } },
];

/* ---------- 编辑履历种子（旧→新 · 仅演示部分项目集已有履历） ----------
   ⚠后端契约: GET /api/portfolios/{id}（含 revisions）或独立 /revisions 端点 */
const PF_REVISIONS_SEED = {
  'PF-0001': [
    { field: 'boundary', oldValue: '仅覆盖在线客服会话。', newValue: '凡涉及「客户咨询、投诉、自助办理、坐席提效」的战略输入归入本集；纯营销获客类不属此集。', actor: '苏婧', at: '2026-05-22 14:08' },
    { field: 'strategyFocus', oldValue: '提升客服平均响应速度。', newValue: '客户自助率 ≥ 70%，降低人工坐席负载、缩短首次响应时长。', actor: '陈航', at: '2026-04-30 09:41' },
  ],
  'PF-0002': [
    { field: 'definition', oldValue: '订单履约与运力调度。', newValue: '订单履约、运力调度、库存与供应链协同的端到端能力归集。', actor: '何沛', at: '2026-05-09 11:20' },
  ],
};

/* ---------- 停用迁移：受影响项额外 mock（候选 / 成员；项目从 PROJECTS 派生） ----------
   ⚠后端契约: GET /api/portfolios/{id}/migration-preview */
const PF_AFFECT_EXTRA = {
  service: { candidates: [{ id: 'CND-218', name: '智能退换货助手' }, { id: 'CND-221', name: '多语种客服路由' }],
             members: [{ id: 'U-1042', name: '苏婧' }, { id: 'U-1305', name: '罗敏' }] },
  fulfill: { candidates: [{ id: 'CND-302', name: '冷链温控预警' }],
             members: [{ id: 'U-1078', name: '何沛' }, { id: 'U-1112', name: '高远' }, { id: 'U-1330', name: '蒋宇' }] },
  growth:  { candidates: [{ id: 'CND-410', name: '私域裂变引擎' }, { id: 'CND-412', name: '门店选址评分' }],
             members: [{ id: 'U-1057', name: '林越' }, { id: 'U-1126', name: '沈黎' }] },
  data:    { candidates: [{ id: 'CND-507', name: '智能预算编制' }],
             members: [{ id: 'U-1063', name: '周岚' }, { id: 'U-1120', name: '吴桐' }] },
  offline: { candidates: [], members: [] },
};

/* pfAffected(pf) — 拉取某项目集的受影响清单（项目从全平台 PROJECTS 派生 + 候选/成员 mock）。
   返回 { projects, candidates, members } 三类 PfAffectItem 数组。 */
function pfAffected(pf) {
  const all = window.PROJECTS || [];
  const projects = all.filter(p => p.portfolio === pf.key)
    .map(p => ({ kind: 'project', id: p.pid, name: p.name, pid: p.pid }));
  const extra = PF_AFFECT_EXTRA[pf.key] || { candidates: [], members: [] };
  return {
    projects,
    candidates: extra.candidates.map(c => ({ kind: 'candidate', id: c.id, name: c.name })),
    members: extra.members.map(m => ({ kind: 'member', id: m.id, name: m.name })),
  };
}

/* ============================================================
   RBAC（三态 · 纯函数 · UI 必须显式区分）
   admin(管理者)        = 新建 / 改全字段 / 改负责人 / 停用 / 重新启用
   owner(项目集负责人)  = 仅改「本人负责的」项目集的 definition/boundary/strategyFocus；无新建/停用
   viewer(查看者)       = 全只读

   ▌访问视角如何确定（重要）
   ------------------------------------------------------------
   访问视角 **不由页面提供手动切换**，而是「根据当前登录用户的角色自动决定」：
     · 真实开发：从会话 / 权限系统读取当前登录用户的角色（如 JWT claim 或
       GET /api/me），映射到下面 PF_ACTORS 的某一档（admin | owner | viewer），
       再注入本页 —— 例如登录者是某项目集负责人，则视角为 owner 且 pfKey=其负责的项目集。
     · 本演示：登录者固定为「管理者」，故 PortfolioAdmin 内 actorKey 常量写死为 'admin'
       （见该组件顶部注释）。换言之 actor 是「读」出来的身份，不是「选」出来的开关。
   所有可编辑性判定（pfCanEditField / pfCanCreate / pfCanDeactivate…）都只依赖这个
   注入的 actor，与「谁登录」一致，从而 UI 的增删改入口随登录角色显隐。
   ============================================================ */
const PF_ACTORS = {
  admin:  { role: 'admin',  name: '陈航', label: '管理者',       icon: 'shield-check',  pfKey: null,
            desc: '可新建 / 改全字段 / 改负责人 / 停用 / 重新启用全部项目集。' },
  owner:  { role: 'owner', name: '苏婧', label: '项目集负责人', icon: 'crown', pfKey: 'service',
            desc: '仅可编辑「本人负责的」项目集（客户服务自助化）的定义 / 边界范围 / 战略方向；其余只读。' },
  viewer: { role: 'viewer', name: '郑可', label: '查看者',       icon: 'eye',           pfKey: null,
            desc: '只读浏览全部项目集，不可新建 / 编辑 / 停用。' },
};

/* pfCanEditField(actor, pf, field) — 字段级三态可编辑判定（纯函数）。 */
function pfCanEditField(actor, pf, field) {
  if (!pf || pf.status === 'inactive') return false;               // 已停用项目集不可编辑字段（先重新启用）
  if (actor.role === 'admin')  return PF_ALL_FIELDS.includes(field);
  if (actor.role === 'owner')  return actor.pfKey === pf.key && PF_LEAD_FIELDS.includes(field);
  return false;                                                    // viewer 只读
}
const pfCanCreate     = (actor) => actor.role === 'admin';
const pfCanDeactivate = (actor) => actor.role === 'admin';
const pfCanReactivate = (actor) => actor.role === 'admin';
/* 抽屉是否对当前角色暴露任何可编辑入口（决定底部「保存」是否出现）。 */
function pfHasEditableField(actor, pf) {
  return PF_FIELDS.some(f => pfCanEditField(actor, pf, f.key));
}

/* pfApplyEdits(pf, draft, actor) — 算 diff，返回 { next, revisions }。
   每个变化字段生成一条 Revision（旧→新），保存即生效（无审批流）。 */
function pfApplyEdits(pf, draft, actor) {
  const revs = [];
  const next = { ...pf };
  const at = pfNow();
  PF_FIELDS.forEach(f => {
    if (!pfCanEditField(actor, pf, f.key)) return;
    const oldV = pf[f.key], newV = (draft[f.key] || '').trim();
    if (newV !== oldV) {
      next[f.key] = newV;
      revs.push({ field: f.key, oldValue: oldV, newValue: newV, actor: actor.name, at });
    }
  });
  return { next, revisions: revs };
}

/* pfNewPortfolio(form) — 由新建表单生成一个 active 项目集实体。
   ⚠后端契约: POST /api/portfolios */
function pfNewPortfolio(form) {
  const n = (window.__pfSeq = (window.__pfSeq || PF_SEED.length) + 1);
  const id = 'PF-' + String(n).padStart(4, '0');
  const key = 'pf_' + n;
  return {
    id, key, name: form.name.trim(), owner: form.owner.trim(),
    definition: form.definition.trim(), boundary: form.boundary.trim(),
    strategyFocus: form.strategyFocus.trim(),
    status: 'active', counts: { projects: 0, candidates: 0, members: 0 },
  };
}

function pfNow() {
  const d = new Date();
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* ============================================================
   停用向导 · 状态机（显式 transition map · canon 固定）
   选择停用 → impact(拉取受影响清单) → disposition(逐项处置)
            → summary(复核摘要) → confirm → 已停用
   ============================================================ */
const PF_WIZ_STEPS = ['impact', 'disposition', 'summary'];      // 三个可见步骤（confirm 落在 summary 内）
const PF_WIZ_NEXT = { impact: 'disposition', disposition: 'summary' };
const PF_WIZ_PREV = { disposition: 'impact', summary: 'disposition' };
function pfWizReduce(step, action) {                            // 纯函数状态转移
  if (action === 'next') return PF_WIZ_NEXT[step] || step;
  if (action === 'prev') return PF_WIZ_PREV[step] || step;
  return step;
}
const PF_WIZ_META = {
  impact:      { n: 1, label: '受影响清单', icon: 'list-tree' },
  disposition: { n: 2, label: '逐项处置',   icon: 'split' },
  summary:     { n: 3, label: '复核摘要',   icon: 'clipboard-check' },
};

/* 各类型可选处置（PRD 固定）。needsTarget=改派需选目标活跃项目集；
   pending=force_close 走「强制结项·待 closure 能力」灰态。 */
const PF_DISPO = {
  project:   [{ id: 'reassign', label: '改派到目标活跃项目集', icon: 'arrow-right-left', needsTarget: true },
              { id: 'force_close', label: '强制结项', icon: 'square-x', pending: true, note: '待 closure 能力' }],
  candidate: [{ id: 'reassign', label: '改派到目标活跃项目集', icon: 'arrow-right-left', needsTarget: true },
              { id: 'drop', label: '丢弃候选', icon: 'trash-2' }],
  member:    [{ id: 'reassign', label: '改派到目标活跃项目集', icon: 'arrow-right-left', needsTarget: true },
              { id: 'recall', label: '召回（解除归属）', icon: 'user-minus' }],
};
const PF_KIND_META = {
  project:   { label: '在跑项目', icon: 'box',          c: 'var(--blue-primary)' },
  candidate: { label: '备选候选', icon: 'inbox',        c: 'var(--warning)' },
  member:    { label: '成员',     icon: 'user',         c: 'var(--success)' },
};
const pfItemKey = (it) => `${it.kind}:${it.id}`;

/* pfDispoComplete(items, dispo) — 复核可确认判定：每项都已选处置，且 reassign 必须选了目标。 */
function pfDispoComplete(items, dispo) {
  return items.every(it => {
    const d = dispo[pfItemKey(it)];
    if (!d || !d.action) return false;
    if (d.action === 'reassign' && !d.target) return false;
    return true;
  });
}

/* ============================================================
   小型展示组件
   ============================================================ */
function PfStatusBadge({ status }) {
  const active = status === 'active';
  return (
    <span className={`pfm-status ${active ? 'on' : 'off'}`}>
      <span className="pfm-status-dot" />{active ? '活跃' : '已停用'}
    </span>
  );
}

function PfCounts({ counts, compact }) {
  const cells = [
    { k: 'projects', label: '在跑项目', icon: 'box' },
    { k: 'candidates', label: '候选', icon: 'inbox' },
    { k: 'members', label: '成员', icon: 'user' },
  ];
  return (
    <div className={`pfm-counts${compact ? ' compact' : ''}`}>
      {cells.map(c => (
        <span className="pfm-count" key={c.k} title={c.label}>
          <Icon name={c.icon} size={13} color="var(--text-400)" />
          <span className="mono pfm-count-n">{counts[c.k]}</span>
          {!compact && <span className="pfm-count-l">{c.label}</span>}
        </span>
      ))}
    </div>
  );
}

const PF_FIELD_LABEL = Object.fromEntries(PF_FIELDS.map(f => [f.key, f.label]));

/* ============================================================
   团队成员维护（项目集 = 人员的唯一集中维护处）
   ------------------------------------------------------------
   角色模型（全平台一致 · 三层）：
     · 项目集负责人（owner）= 对整个项目集负责。可多位、可由 VP 担任、可兼任主创。
     · 主创（lead）       = 某个母项目的负责人，覆盖其下全部子项目；一个母项目可多位主创。
     · 共创（co）         = 项目集级标签，按能力标签跨本集任意项目接单。
   能力标签（caps）是 AI 智能分配 / 人工接单匹配的依据，在此维护。
   数据来源：teamOf(pf.key) 派生自 TEAM_MEMBERS（pages_team_data.jsx）。
   本组件用本地 state 维护一份可编辑副本（演示）；真实开发回写后端：
     ⚠后端契约 POST   /api/portfolios/{id}/owners｜leads｜co       增加身份（主创须带 parent 母项目）
     ⚠后端契约 PATCH  /api/portfolios/{id}/members/{uid}          改能力标签
     ⚠后端契约 DELETE /api/portfolios/{id}/members/{uid}?role= 移除某项身份
   RBAC：admin 或「本人负责的」owner（项目集负责人）可编辑；viewer 只读。
   ============================================================ */

/* 能力标签 chip（可选删除）。 */
function CapChip({ k, onRemove }) {
  const t = (window.CAP_TAGS || {})[k] || { label: k, c: 'var(--text-500)', bg: 'var(--neutral-bg)' };
  return (
    <span className="pfm-cap" style={{ color: t.c, background: t.bg }}>
      {t.label}
      {onRemove && <button className="pfm-cap-x" onClick={(e) => { e.stopPropagation(); onRemove(k); }} title="移除能力"><Icon name="x" size={10} color={t.c} /></button>}
    </span>
  );
}

/* 单个成员行（负责人 / 主创 / 共创共用）。
   role     本行渲染的角色 'owner'|'lead'|'co'（决定徽章与配色，取自 ROLE_META）。
   ctxParent 主创行所在母项目 id（用于算「兼任」时排除当前身份）。
   「兼任」：同一人除本行之外的其它身份（跨集 / 负责人兼主创 等），从 memberships 派生。 */
function PfMemberRow({ m, role, ctxParent, canEdit, pfKey, onToggleCap, onRemove }) {
  const [editing, setEditing] = React.useState(false);
  const allCaps = window.CAP_KEYS || [];
  const RM = window.ROLE_META || {};
  const rm = RM[role] || { label: role, icon: 'user', c: 'var(--text-500)', bg: 'var(--neutral-bg)' };
  const projName = window.projName || ((x) => x);
  const pfName = (k) => (window.PF_NAME && window.PF_NAME[k]) || k;
  const others = (m.memberships || []).filter(x => !(x.pf === pfKey && x.role === role && (x.parent || null) === (ctxParent || null)));
  const otherLabel = (x) => x.role === 'lead' && x.parent
    ? '兼任 ' + projName(x.parent) + '·主创'
    : '兼任 ' + pfName(x.pf) + '·' + ((RM[x.role] || { short: x.role }).short);
  return (
    <div className={`pfm-mem${role === 'owner' ? ' lead' : ''}`}>
      <div className="pfm-mem-head">
        <span className="pfm-mem-ava">{m.name[0]}</span>
        <div className="pfm-mem-id">
          <div className="pfm-mem-name">{m.name}
            <span className={`pfm-mem-role ${role}`} style={{ color: rm.c, background: rm.bg }}><Icon name={rm.icon} size={11} color={rm.c} />{rm.label}</span>
            {others.map((x, i) => (
              <span className="pfm-mem-also" key={i} title={otherLabel(x)}>
                <Icon name="layers" size={10} color="var(--text-400)" />{otherLabel(x)}
              </span>
            ))}
          </div>
          <div className="pfm-mem-title">{m.title}</div>
        </div>
        {canEdit && (
          <div className="pfm-mem-acts">
            <button className="pfm-mem-act" onClick={() => setEditing(e => !e)} title="编辑能力标签"><Icon name="tags" size={14} color="var(--text-500)" /></button>
            {onRemove && <button className="pfm-mem-act danger" onClick={() => onRemove(m)} title="移除该身份"><Icon name="user-minus" size={14} color="var(--danger)" /></button>}
          </div>
        )}
      </div>
      <div className="pfm-mem-caps">
        {m.caps.map(k => <CapChip key={k} k={k} onRemove={canEdit && editing ? (kk) => onToggleCap(m, kk) : null} />)}
        {m.caps.length === 0 && <span className="pfm-mem-nocap">未设能力标签</span>}
      </div>
      {canEdit && editing && (
        <div className="pfm-cap-palette">
          <div className="pfm-cap-palette-t">点选增减能力标签</div>
          <div className="pfm-cap-palette-row">
            {allCaps.map(k => {
              const on = m.caps.includes(k);
              const t = window.CAP_TAGS[k];
              return (
                <button key={k} className="pfm-cap-opt" data-on={on} onClick={() => onToggleCap(m, k)}
                  style={on ? { color: t.c, background: t.bg, borderColor: t.c } : null}>
                  {on && <Icon name="check" size={11} color={t.c} />}{t.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* 团队成员 tab 主体：三区——项目集负责人 / 主创（按母项目分组）/ 共创。 */
function PfTeamTab({ pf, actor }) {
  const canEdit = pf.status === 'active' && (actor.role === 'admin' || (actor.role === 'owner' && actor.pfKey === pf.key));
  // 本地可编辑副本（演示）：从 teamOf 派生，深拷贝 caps。
  const seed = React.useMemo(() => {
    const t = (window.teamOf && teamOf(pf.key)) || { owners: [], leadGroups: [], co: [] };
    const clone = (m) => ({ ...m, caps: [...m.caps] });
    return {
      owners: t.owners.map(clone),
      leadGroups: t.leadGroups.map(g => ({ parent: g.parent, parentName: g.parentName, members: g.members.map(clone) })),
      co: t.co.map(clone),
    };
  }, [pf.key]);
  const [team, setTeam] = React.useState(seed);
  React.useEffect(() => { setTeam(seed); }, [seed]);
  const [adding, setAdding] = React.useState(null);   // null | 'owner' | 'co' | 母项目 id
  const [newName, setNewName] = React.useState('');

  const leadSeats = team.leadGroups.reduce((n, g) => n + g.members.length, 0);
  const allMembers = [...team.owners, ...team.leadGroups.flatMap(g => g.members), ...team.co];
  const capCover = new Set(allMembers.flatMap(m => m.caps)).size;

  // 能力标签编辑：同一 id 成员在三区的多个克隆体一并更新，保证能力一致。
  const toggleCap = (mem, k) => setTeam(t => {
    const upd = (m) => m.id === mem.id ? { ...m, caps: m.caps.includes(k) ? m.caps.filter(c => c !== k) : [...m.caps, k] } : m;
    return {
      owners: t.owners.map(upd),
      leadGroups: t.leadGroups.map(g => ({ ...g, members: g.members.map(upd) })),
      co: t.co.map(upd),
    };
  });
  const removeOwner = (mem) => setTeam(t => ({ ...t, owners: t.owners.filter(m => m.id !== mem.id) }));
  const removeLead = (parentId, mem) => setTeam(t => ({ ...t, leadGroups: t.leadGroups.map(g => g.parent === parentId ? { ...g, members: g.members.filter(m => m.id !== mem.id) } : g) }));
  const removeCo = (mem) => setTeam(t => ({ ...t, co: t.co.filter(m => m.id !== mem.id) }));
  const addMember = (bucket) => {
    const name = newName.trim(); if (!name) return;
    const id = 'U-' + Math.floor(2000 + Math.random() * 7000);
    setTeam(t => {
      if (bucket === 'owner') return { ...t, owners: [...t.owners, { id, name, title: '项目集负责人', caps: [], memberships: [{ pf: pf.key, role: 'owner' }] }] };
      if (bucket === 'co') return { ...t, co: [...t.co, { id, name, title: '共创成员', caps: [], memberships: [{ pf: pf.key, role: 'co' }] }] };
      // 其余：bucket = 母项目 id → 加主创
      return { ...t, leadGroups: t.leadGroups.map(g => g.parent === bucket ? { ...g, members: [...g.members, { id, name, title: '主创', caps: [], memberships: [{ pf: pf.key, role: 'lead', parent: bucket }] }] } : g) };
    });
    setNewName(''); setAdding(null);
  };
  const addBar = (bucket, label) => !canEdit ? null : (
    adding === bucket ? (
      <div className="pfm-team-add">
        <input className="pfm-input" autoFocus value={newName} placeholder={`输入${label}姓名…`}
          onChange={e => setNewName(e.target.value)} onKeyDown={e => e.key === 'Enter' && addMember(bucket)} />
        <Button variant="primary" size="sm" icon="check" onClick={() => addMember(bucket)} disabled={!newName.trim()}>添加</Button>
        <Button variant="text" size="sm" onClick={() => { setAdding(null); setNewName(''); }}>取消</Button>
      </div>
    ) : (
      <button className="pfm-team-addbtn" onClick={() => { setAdding(bucket); setNewName(''); }}><Icon name="user-plus" size={15} color="var(--blue-primary)" />添加{label}</button>
    )
  );

  return (
    <div className="pfm-team">
      <div className="pfm-team-note">
        <Icon name="info" size={13} color="var(--blue-primary)" />
        项目集是人员的集中维护处。<b>项目集负责人</b>对整个项目集负责（可多位、可由 VP 担任）；<b>主创</b>是各母项目的负责人（覆盖其下子项目、可多位）；<b>共创</b>按能力标签跨本集任意项目接单。
      </div>

      <div className="pfm-team-stats">
        <span className="pfm-team-stat"><Icon name="crown" size={13} color="#7C3AED" />负责人 <b className="mono">{team.owners.length}</b></span>
        <span className="pfm-team-stat"><Icon name="pen-tool" size={13} color="var(--blue-primary)" />主创席位 <b className="mono">{leadSeats}</b></span>
        <span className="pfm-team-stat"><Icon name="users-round" size={13} color="var(--success)" />共创 <b className="mono">{team.co.length}</b></span>
        <span className="pfm-team-stat"><Icon name="tags" size={13} color="var(--ai)" />能力覆盖 <b className="mono">{capCover}</b> 项</span>
      </div>

      {/* 项目集负责人 */}
      <div className="pfm-team-sec-t"><Icon name="crown" size={13} color="#7C3AED" />项目集负责人 · {team.owners.length}</div>
      {team.owners.map(m => <PfMemberRow key={m.id} m={m} role="owner" canEdit={canEdit} pfKey={pf.key} onToggleCap={toggleCap} onRemove={removeOwner} />)}
      {team.owners.length === 0 && <div className="pfm-team-empty">尚未指定项目集负责人</div>}
      {addBar('owner', '负责人')}

      {/* 主创（按母项目分组） */}
      <div className="pfm-team-sec-t"><Icon name="pen-tool" size={13} color="var(--blue-primary)" />主创 · 按母项目（{team.leadGroups.length} 个）</div>
      {team.leadGroups.length === 0 && <div className="pfm-team-empty">本项目集暂无母项目</div>}
      {team.leadGroups.map(g => (
        <div className="pfm-team-leadgroup" key={g.parent}>
          <div className="pfm-team-parent"><Icon name="box" size={12} color="var(--text-500)" /><span className="pfm-team-parent-nm">{g.parentName}</span><span className="mono pfm-team-parent-id">{g.parent}</span><span className="pfm-team-parent-n">主创 {g.members.length}</span></div>
          {g.members.map(m => <PfMemberRow key={m.id} m={m} role="lead" ctxParent={g.parent} canEdit={canEdit} pfKey={pf.key} onToggleCap={toggleCap} onRemove={(mm) => removeLead(g.parent, mm)} />)}
          {g.members.length === 0 && <div className="pfm-team-empty sm">该母项目暂无主创</div>}
          {addBar(g.parent, '主创')}
        </div>
      ))}

      {/* 共创 */}
      <div className="pfm-team-sec-t"><Icon name="users-round" size={13} color="var(--success)" />共创成员 · {team.co.length}</div>
      {team.co.map(m => <PfMemberRow key={m.id} m={m} role="co" canEdit={canEdit} pfKey={pf.key} onToggleCap={toggleCap} onRemove={removeCo} />)}
      {team.co.length === 0 && <div className="pfm-team-empty">暂无共创成员</div>}
      {addBar('co', '共创成员')}
    </div>
  );
}

/* ---------- 编辑履历时间线（旧→新） ---------- */
function PfHistory({ revisions }) {
  if (!revisions || revisions.length === 0) {
    return <div className="pfm-hist-empty"><Icon name="history" size={15} color="var(--text-400)" />暂无编辑记录</div>;
  }
  return (
    <div className="pfm-hist">
      {revisions.map((r, i) => (
        <div className="pfm-hist-row" key={i}>
          <span className="pfm-hist-rail"><span className="pfm-hist-dot" /></span>
          <div className="pfm-hist-body">
            <div className="pfm-hist-head">
              <span className="pfm-hist-field">{PF_FIELD_LABEL[r.field] || r.field}</span>
              <span className="pfm-hist-meta"><span className="pfm-hist-actor">{r.actor}</span><span className="mono">{r.at}</span></span>
            </div>
            <div className="pfm-hist-diff">
              <span className="pfm-hist-old">{r.oldValue}</span>
              <Icon name="arrow-right" size={13} color="var(--text-400)" />
              <span className="pfm-hist-new">{r.newValue}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ============================================================
   详情 / 编辑抽屉
   - 三态字段：可编辑→输入框；不可编辑→只读展示（并标注原因）
   - 保存即生效：算 diff、追加履历、回调更新
   - admin：active→「停用」启动向导；inactive→「重新启用」
   ============================================================ */
function PfDrawer({ pf, actor, revisions, onSave, onDeactivate, onReactivate, onClose }) {
  const [tab, setTab] = React.useState('fields');
  const [draft, setDraft] = React.useState(() => pf ? Object.fromEntries(PF_FIELDS.map(f => [f.key, pf[f.key] ?? ''])) : {});
  React.useEffect(() => {
    setTab('fields');
    if (pf) setDraft(Object.fromEntries(PF_FIELDS.map(f => [f.key, pf[f.key] ?? ''])));
  }, [pf && pf.id]);
  React.useEffect(() => { refreshIcons(); });
  if (!pf) return null;

  const editable = pfHasEditableField(actor, pf);
  const inactive = pf.status === 'inactive';
  const dirty = editable && PF_FIELDS.some(f => pfCanEditField(actor, pf, f.key) && (draft[f.key] || '').trim() !== pf[f.key]);
  const revs = revisions || [];

  const reasonFor = (f) => {
    if (inactive) return '项目集已停用 · 重新启用后可编辑';
    if (actor.role === 'viewer') return '查看者只读';
    if (actor.role === 'owner' && actor.pfKey !== pf.key) return '仅可编辑本人负责的项目集';
    if (actor.role === 'owner' && !PF_LEAD_FIELDS.includes(f)) return '负责人不可改此字段（限管理者）';
    return '只读';
  };

  const footer = (
    <div className="pfm-dr-foot">
      <span className="pfm-dr-foot-hint">
        {inactive ? '已停用项目集为只读存档。'
          : editable ? '保存即生效，无审批流；变更写入编辑履历（旧→新）。'
          : `当前视角「${actor.label}」对本项目集为只读。`}
      </span>
      <div className="pfm-dr-foot-acts">
        {pfCanDeactivate(actor) && !inactive &&
          <Button variant="secondary" size="sm" icon="power" onClick={() => onDeactivate(pf)}>停用…</Button>}
        {pfCanReactivate(actor) && inactive &&
          <Button variant="secondary" size="sm" icon="rotate-ccw" onClick={() => onReactivate(pf)}>重新启用</Button>}
        {editable && !inactive &&
          <Button variant="primary" size="sm" icon="check" disabled={!dirty}
            onClick={() => onSave(pf, draft)}>保存变更</Button>}
      </div>
    </div>
  );

  return (
    <Drawer open={!!pf} onClose={onClose} width={580}
      title={pf.name} sub={`${pf.id} · 项目集 master-data`}
      icon={{ name: 'folder-kanban', color: inactive ? 'var(--text-400)' : 'var(--blue-primary)' }}
      headRight={<PfStatusBadge status={pf.status} />}
      footer={footer}>

      <div className="pfm-dr-hero">
        <div className="pfm-dr-hero-main">
          <PfCounts counts={pf.counts} />
        </div>
        {actor.role === 'owner' && actor.pfKey === pf.key &&
          <span className="pfm-dr-youown"><Icon name="badge-check" size={13} color="#7C3AED" />你负责的项目集</span>}
      </div>

      <div className="pfm-tabs">
        <button className="pfm-tab" data-on={tab === 'fields'} onClick={() => setTab('fields')}>
          <Icon name="sliders-horizontal" size={14} color={tab === 'fields' ? 'var(--blue-primary)' : 'var(--text-500)'} />基础元数据
        </button>
        <button className="pfm-tab" data-on={tab === 'history'} onClick={() => setTab('history')}>
          <Icon name="history" size={14} color={tab === 'history' ? 'var(--blue-primary)' : 'var(--text-500)'} />编辑履历
          {revs.length > 0 && <span className="pfm-tab-badge mono">{revs.length}</span>}
        </button>
        <button className="pfm-tab" data-on={tab === 'team'} onClick={() => setTab('team')}>
          <Icon name="users-round" size={14} color={tab === 'team' ? 'var(--blue-primary)' : 'var(--text-500)'} />团队成员
        </button>
      </div>

      {tab === 'team' ? (
        <PfTeamTab pf={pf} actor={actor} />
      ) : tab === 'fields' ? (
        <div className="pfm-fields">
          {PF_FIELDS.map(f => {
            const canEdit = pfCanEditField(actor, pf, f.key);
            return (
              <div className="pfm-field" key={f.key}>
                <div className="pfm-field-label">
                  <Icon name={f.icon} size={14} color="var(--text-400)" />{f.label}
                  {f.hint && <span className="pfm-field-hint">{f.hint}</span>}
                  {!canEdit && <span className="pfm-field-ro"><Icon name="lock" size={10} color="var(--text-400)" />{reasonFor(f.key)}</span>}
                </div>
                {canEdit ? (
                  f.type === 'textarea'
                    ? <textarea className="pfm-input pfm-textarea" value={draft[f.key]} placeholder={f.ph}
                        onChange={e => setDraft(d => ({ ...d, [f.key]: e.target.value }))} />
                    : <input className="pfm-input" value={draft[f.key]} placeholder={f.ph}
                        onChange={e => setDraft(d => ({ ...d, [f.key]: e.target.value }))} />
                ) : (
                  <div className={`pfm-field-val${inactive ? ' off' : ''}`}>{pf[f.key]}</div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="pfm-histwrap">
          <div className="pfm-hist-note"><Icon name="info" size={13} color="var(--blue-primary)" />留痕仅记录字段变更，旧值 → 新值。保存即生效、即落痕。</div>
          <PfHistory revisions={revs} />
        </div>
      )}
    </Drawer>
  );
}

/* ============================================================
   新建项目集抽屉（仅 admin）
   ============================================================ */
function PfCreateDrawer({ open, onCreate, onClose }) {
  const blank = { name: '', owner: '', definition: '', boundary: '', strategyFocus: '' };
  const [form, setForm] = React.useState(blank);
  React.useEffect(() => { if (open) setForm(blank); }, [open]);
  React.useEffect(() => { refreshIcons(); });
  const valid = form.name.trim() && form.owner.trim();
  return (
    <Drawer open={open} onClose={onClose} width={560}
      title="新建项目集" sub="创建一个新的战略归类单元 · POST /api/portfolios"
      icon={{ name: 'folder-plus', color: 'var(--blue-primary)' }}
      footer={
        <div className="pfm-dr-foot">
          <span className="pfm-dr-foot-hint">名称与负责人为必填；创建后即为「活跃」状态，可被立项归属。</span>
          <Button variant="primary" size="sm" icon="check" disabled={!valid} onClick={() => onCreate(form)}>创建项目集</Button>
        </div>
      }>
      <div className="pfm-fields">
        {PF_FIELDS.map(f => (
          <div className="pfm-field" key={f.key}>
            <div className="pfm-field-label">
              <Icon name={f.icon} size={14} color="var(--text-400)" />{f.label}
              {(f.key === 'name' || f.key === 'owner') && <span className="pfm-field-req">必填</span>}
              {f.hint && <span className="pfm-field-hint">{f.hint}</span>}
            </div>
            {f.type === 'textarea'
              ? <textarea className="pfm-input pfm-textarea" value={form[f.key]} placeholder={f.ph}
                  onChange={e => setForm(s => ({ ...s, [f.key]: e.target.value }))} />
              : <input className="pfm-input" value={form[f.key]} placeholder={f.ph}
                  onChange={e => setForm(s => ({ ...s, [f.key]: e.target.value }))} />}
          </div>
        ))}
      </div>
    </Drawer>
  );
}

/* ============================================================
   停用向导（state machine · 逐项处置）
   ============================================================ */
function PfWizard({ pf, targets, onConfirm, onClose }) {
  const [step, setStep] = React.useState('impact');
  const [loading, setLoading] = React.useState(true);
  const [affected, setAffected] = React.useState(null);
  const [dispo, setDispo] = React.useState({});
  React.useEffect(() => { refreshIcons(); });
  React.useEffect(() => {
    if (!pf) return;
    setStep('impact'); setLoading(true); setDispo({});
    // ⚠后端契约: GET /api/portfolios/{id}/migration-preview
    const t = setTimeout(() => { setAffected(pfAffected(pf)); setLoading(false); }, 650);
    return () => clearTimeout(t);
  }, [pf && pf.id]);
  if (!pf) return null;

  const items = affected ? [...affected.projects, ...affected.candidates, ...affected.members] : [];
  const total = items.length;
  const setItem = (it, patch) => setDispo(d => ({ ...d, [pfItemKey(it)]: { ...d[pfItemKey(it)], ...patch } }));
  const complete = affected && pfDispoComplete(items, dispo);
  const hasForceClose = items.some(it => (dispo[pfItemKey(it)] || {}).action === 'force_close');

  const groups = affected ? [
    { kind: 'project', list: affected.projects },
    { kind: 'candidate', list: affected.candidates },
    { kind: 'member', list: affected.members },
  ].filter(g => g.list.length) : [];

  /* 处置项渲染（disposition 步） */
  const renderDispoItem = (it) => {
    const km = PF_KIND_META[it.kind];
    const d = dispo[pfItemKey(it)] || {};
    const opts = PF_DISPO[it.kind];
    return (
      <div className="pfm-wz-item" key={pfItemKey(it)} data-done={!!d.action && (d.action !== 'reassign' || !!d.target)}>
        <div className="pfm-wz-item-head">
          <span className="pfm-wz-item-ico" style={{ background: 'var(--canvas)' }}><Icon name={km.icon} size={15} color={km.c} /></span>
          <span className="pfm-wz-item-name">{it.name}</span>
          {it.pid && <span className="mono pfm-wz-item-id">{it.pid}</span>}
        </div>
        <div className="pfm-wz-opts">
          {opts.map(o => {
            const on = d.action === o.id;
            return (
              <button key={o.id} className={`pfm-wz-opt${o.pending ? ' pending' : ''}`} data-on={on}
                onClick={() => setItem(it, { action: o.id, target: o.needsTarget ? d.target : null })}>
                <Icon name={o.icon} size={14} color={on ? (o.pending ? 'var(--text-500)' : 'var(--blue-primary)') : 'var(--text-500)'} />
                {o.label}
                {o.note && <span className="pfm-wz-opt-note">{o.note}</span>}
              </button>
            );
          })}
        </div>
        {d.action === 'reassign' &&
          <div className="pfm-wz-target">
            <Icon name="corner-down-right" size={14} color="var(--text-400)" />
            <span className="pfm-wz-target-l">改派至</span>
            <select className="pfm-select" value={d.target || ''} onChange={e => setItem(it, { target: e.target.value })}>
              <option value="" disabled>选择目标活跃项目集…</option>
              {targets.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>}
      </div>
    );
  };

  /* 复核摘要行 */
  const summaryRow = (it) => {
    const d = dispo[pfItemKey(it)] || {};
    const opt = PF_DISPO[it.kind].find(o => o.id === d.action);
    const tgt = d.target ? targets.find(t => t.id === d.target) : null;
    return (
      <div className="pfm-sum-row" key={pfItemKey(it)}>
        <span className="pfm-sum-kind" style={{ color: PF_KIND_META[it.kind].c }}><Icon name={PF_KIND_META[it.kind].icon} size={13} color={PF_KIND_META[it.kind].c} /></span>
        <span className="pfm-sum-name">{it.name}</span>
        <Icon name="arrow-right" size={13} color="var(--text-400)" />
        {opt && opt.pending
          ? <span className="pfm-sum-dispo pending"><Icon name="square-x" size={12} color="var(--text-500)" />强制结项 · 待 closure 能力</span>
          : <span className="pfm-sum-dispo">{opt ? opt.label.replace('到目标活跃项目集', '') : '—'}{tgt && <span className="pfm-sum-tgt">{tgt.name}</span>}</span>}
      </div>
    );
  };

  const footer = (
    <div className="pfm-dr-foot">
      <span className="pfm-dr-foot-hint">
        {step === 'impact' && (loading ? '正在拉取受影响清单…' : `共 ${total} 项需处置后方可停用。`)}
        {step === 'disposition' && (complete ? '全部已处置，可进入复核。' : '请为每一项选择处置方式（改派需选目标项目集）。')}
        {step === 'summary' && (hasForceClose ? '含「强制结项」项：待 closure 能力上线后生效。' : '确认后项目集将被停用、不再接收新立项。')}
      </span>
      <div className="pfm-dr-foot-acts">
        {step !== 'impact' && <Button variant="text" size="sm" icon="arrow-left" onClick={() => setStep(s => pfWizReduce(s, 'prev'))}>上一步</Button>}
        {step === 'impact' &&
          <Button variant="primary" size="sm" iconRight="arrow-right" disabled={loading} onClick={() => setStep(s => pfWizReduce(s, 'next'))}>开始逐项处置</Button>}
        {step === 'disposition' &&
          <Button variant="primary" size="sm" iconRight="arrow-right" disabled={!complete} onClick={() => setStep(s => pfWizReduce(s, 'next'))}>复核摘要</Button>}
        {step === 'summary' &&
          <Button variant="primary" size="sm" icon="power" onClick={() => onConfirm(pf, dispo, items)}>确认停用</Button>}
      </div>
    </div>
  );

  return (
    <Drawer open={!!pf} onClose={onClose} width={620}
      title={`停用 · ${pf.name}`} sub={`${pf.id} · 引导式迁移向导`}
      icon={{ name: 'power', color: 'var(--danger)' }}
      footer={footer}>

      {/* 步骤指示器 */}
      <div className="pfm-stepper">
        {PF_WIZ_STEPS.map((s, i) => {
          const m = PF_WIZ_META[s];
          const cur = s === step;
          const done = PF_WIZ_STEPS.indexOf(step) > i;
          return (
            <React.Fragment key={s}>
              {i > 0 && <span className={`pfm-step-line${done || cur ? ' on' : ''}`} />}
              <span className={`pfm-step${cur ? ' cur' : ''}${done ? ' done' : ''}`}>
                <span className="pfm-step-n">{done ? <Icon name="check" size={13} color="#fff" /> : m.n}</span>
                <span className="pfm-step-l">{m.label}</span>
              </span>
            </React.Fragment>
          );
        })}
      </div>

      {step === 'impact' && (
        loading ? (
          <div className="pfm-wz-loading">
            <Icon name="loader-2" size={20} color="var(--blue-primary)" className="spin" />
            正在拉取受影响清单（项目 / 候选 / 成员）…
          </div>
        ) : total === 0 ? (
          <StatusBar tone="success" icon="check-circle-2" title="无挂载项">该项目集当前没有在跑项目、候选或成员，可直接停用。</StatusBar>
        ) : (
          <>
            <StatusBar tone="warning" icon="alert-triangle" title={`停用前需处置 ${total} 项挂载`}>
              停用后本集不再接收新立项；以下挂载项须先迁移或处置。边界范围将不再参与 AI 战略路由。
            </StatusBar>
            <div className="pfm-impact">
              {groups.map(g => (
                <div className="pfm-impact-group" key={g.kind}>
                  <div className="pfm-impact-gt">
                    <Icon name={PF_KIND_META[g.kind].icon} size={14} color={PF_KIND_META[g.kind].c} />
                    {PF_KIND_META[g.kind].label}<span className="mono pfm-impact-gn">{g.list.length}</span>
                  </div>
                  <div className="pfm-impact-list">
                    {g.list.map(it => (
                      <div className="pfm-impact-row" key={pfItemKey(it)}>
                        <span className="pfm-impact-name">{it.name}</span>
                        {it.pid && <span className="mono pfm-impact-id">{it.pid}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )
      )}

      {step === 'disposition' && (
        <div className="pfm-wz-dispo">
          {groups.map(g => (
            <div className="pfm-wz-group" key={g.kind}>
              <div className="pfm-wz-gt"><Icon name={PF_KIND_META[g.kind].icon} size={14} color={PF_KIND_META[g.kind].c} />{PF_KIND_META[g.kind].label}<span className="mono pfm-impact-gn">{g.list.length}</span></div>
              {g.list.map(renderDispoItem)}
            </div>
          ))}
        </div>
      )}

      {step === 'summary' && (
        <div className="pfm-summary">
          <div className="pfm-sum-card">
            <div className="pfm-sum-card-t"><Icon name="folder-minus" size={15} color="var(--danger)" />停用对象</div>
            <div className="pfm-sum-pf"><span className="pfm-sum-pf-name">{pf.name}</span><span className="mono pfm-sum-pf-id">{pf.id}</span></div>
          </div>
          <div className="pfm-sum-label"><Icon name="list-checks" size={13} color="var(--text-400)" />处置清单 · {total} 项</div>
          <div className="pfm-sum-list">{items.map(summaryRow)}</div>
          {hasForceClose &&
            <StatusBar tone="neutral" icon="clock" title="含「强制结项 · 待 closure 能力」项">
              这些项标记为待处理灰态：closure（结项）能力上线后将自动走强制结项流程。
            </StatusBar>}
        </div>
      )}
    </Drawer>
  );
}

/* ============================================================
   主页面 · 项目集管理
   ============================================================ */
function PortfolioAdmin({ onNavigate }) {
  const [loading, setLoading] = React.useState(true);
  /* 访问视角 actor 由「当前登录用户的角色」决定，而非页面手动切换（详见上方 RBAC 注释块）。
     真实开发：actorKey = 把 GET /api/me 返回的角色映射为 'admin' | 'owner' | 'viewer'
       （owner 还需带其负责的项目集 pfKey）。本演示登录者固定为「管理者」，故写死为 'admin'。
     下游所有可编辑性判定（pfCanEditField / pfCanCreate / pfCanDeactivate…）只依赖这个 actor，
     使页内增删改入口随登录角色自动显隐，无需也不再提供视角切换 UI。 */
  const actorKey = 'admin';
  const [includeInactive, setIncludeInactive] = React.useState(true);
  const [q, setQ] = React.useState('');
  const [portfolios, setPortfolios] = React.useState(PF_SEED);
  const [revisions, setRevisions] = React.useState(PF_REVISIONS_SEED);
  const [activeId, setActiveId] = React.useState(null);        // 详情/编辑抽屉
  const [createOpen, setCreateOpen] = React.useState(false);
  const [wizardId, setWizardId] = React.useState(null);        // 停用向导
  const [toast, setToast] = React.useState(null);
  React.useEffect(() => { const t = setTimeout(() => setLoading(false), 600); return () => clearTimeout(t); }, []);
  React.useEffect(() => { refreshIcons(); });

  const actor = PF_ACTORS[actorKey];
  const active = portfolios.find(p => p.id === activeId) || null;
  const wizardPf = portfolios.find(p => p.id === wizardId) || null;
  const targets = portfolios.filter(p => p.status === 'active' && p.id !== wizardId);

  const rows = portfolios.filter(p => {
    if (!includeInactive && p.status === 'inactive') return false;
    if (q) { const s = (p.name + p.owner + p.id + p.definition + p.boundary + p.strategyFocus).toLowerCase(); if (!s.includes(q.toLowerCase())) return false; }
    return true;
  });
  const activeN = portfolios.filter(p => p.status === 'active').length;
  const inactiveN = portfolios.filter(p => p.status === 'inactive').length;

  /* ---- 动作处理 ---- */
  const handleSave = (pf, draft) => {
    const { next, revisions: revs } = pfApplyEdits(pf, draft, actor);   // ⚠后端契约: PATCH /api/portfolios/{id}
    if (revs.length === 0) { setToast({ msg: '没有字段变更' }); return; }
    setPortfolios(list => list.map(p => p.id === pf.id ? next : p));
    setRevisions(m => ({ ...m, [pf.id]: [...revs, ...(m[pf.id] || [])] }));
    setToast({ msg: `已保存 ${revs.length} 处变更 · 已写入编辑履历` });
  };
  const handleCreate = (form) => {
    const np = pfNewPortfolio(form);
    setPortfolios(list => [np, ...list]);
    setCreateOpen(false);
    setToast({ msg: `已创建项目集「${np.name}」（${np.id}）` });
  };
  const handleReactivate = (pf) => {
    // ⚠后端契约: POST /api/portfolios/{id}/reactivate
    setPortfolios(list => list.map(p => p.id === pf.id ? { ...p, status: 'active' } : p));
    setActiveId(null);
    setToast({ msg: `已重新启用「${pf.name}」· 可重新接收立项` });
  };
  const handleStartDeactivate = (pf) => { setActiveId(null); setWizardId(pf.id); };
  const handleConfirmDeactivate = (pf, dispo, items) => {
    // ⚠后端契约: POST /api/portfolios/{id}/deactivate { dispositions }
    setPortfolios(list => list.map(p => p.id === pf.id ? { ...p, status: 'inactive', counts: { projects: 0, candidates: 0, members: 0 } } : p));
    setWizardId(null);
    setToast({ msg: `已停用「${pf.name}」· 处置 ${items.length} 项挂载（含改派 / 强制结项）` });
  };

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: '管理工作台' }, { label: '治理' }, { label: '项目集管理' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="folder-kanban" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">项目集管理</h1>
          </div>
        </div>
        <div className="page-head-right">
          {pfCanCreate(actor) && <Button variant="primary" icon="folder-plus" onClick={() => setCreateOpen(true)}>新建项目集</Button>}
        </div>
      </div>

      {/* RBAC 视角由当前登录用户角色决定（本例为管理者），不再提供手动切换。 */}

      {/* 工具条：检索 + 含已停用 */}
      <div className="b8-toolbar">
        <div className="b8-search">
          <Icon name="search" size={17} color="var(--text-400)" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="检索项目集：名称 / 负责人 / 定义 / 边界 / 战略方向…" />
          {q && <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => setQ('')}><Icon name="x" size={15} color="var(--text-400)" /></button>}
        </div>
        <button className="pfm-incl" data-on={includeInactive} onClick={() => setIncludeInactive(v => !v)} title="GET /api/portfolios?include_inactive=">
          <span className="pm-switch" data-on={includeInactive}><span className="pm-switch-knob" /></span>
          包含已停用
        </button>
      </div>
      <div className="b8-count">共 <span className="mono">{rows.length}</span> 个项目集 · 活跃 <span className="mono">{activeN}</span> · 已停用 <span className="mono">{inactiveN}</span>{q && <> · 匹配「{q}」</>}</div>

      {loading ? (
        <div className="st-tablewrap"><div style={{ padding: 16 }}>{[0,1,2,3,4].map(i => <Skel key={i} w="100%" h={46} style={{ marginBottom: 10 }} />)}</div></div>
      ) : rows.length === 0 ? (
        <Card><EmptyState glyph="folder-search" title="无匹配项目集" desc="换个关键词，或开启「包含已停用」试试。" action={<Button variant="secondary" icon="rotate-ccw" onClick={() => { setQ(''); setIncludeInactive(true); }}>清除筛选</Button>} /></Card>
      ) : (
        <div className="st-tablewrap">
          <table className="dtable pfm-table">
            <thead><tr>
              <th><span className="th-in">项目集 / 负责人</span></th>
              <th><span className="th-in">定义</span></th>
              <th><span className="th-in">边界范围</span></th>
              <th><span className="th-in">战略方向</span></th>
              <th><span className="th-in">状态</span></th>
              <th><span className="th-in">挂载计数</span></th>
              <th style={{ width: 40 }}></th>
            </tr></thead>
            <tbody>
              {rows.map(p => {
                const off = p.status === 'inactive';
                return (
                  <tr key={p.id} className={off ? 'pfm-row-off' : ''} style={{ cursor: 'pointer' }} onClick={() => setActiveId(p.id)}>
                    <td>
                      <div className="pfm-cell-name">
                        <span className="pfm-cell-ico" style={{ background: off ? 'var(--neutral-bg)' : 'var(--blue-tint)' }}>
                          <Icon name="folder-kanban" size={17} color={off ? 'var(--text-400)' : 'var(--blue-primary)'} />
                        </span>
                        <div className="pfm-cell-main">
                          <div className="pfm-cell-t">{p.name}</div>
                          <div className="pfm-cell-sub"><span className="mono">{p.id}</span> · <span className="pfm-cell-owner"><Icon name="user" size={11} color="var(--text-400)" />{p.owner}</span></div>
                        </div>
                      </div>
                    </td>
                    <td><span className="pfm-trunc">{p.definition}</span></td>
                    <td><span className="pfm-trunc">{p.boundary}</span></td>
                    <td><span className="pfm-trunc">{p.strategyFocus}</span></td>
                    <td><PfStatusBadge status={p.status} /></td>
                    <td><PfCounts counts={p.counts} compact /></td>
                    <td><Icon name="chevron-right" size={16} color="var(--text-400)" /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <PfDrawer pf={active} actor={actor} revisions={active ? revisions[active.id] : null}
        onSave={handleSave} onDeactivate={handleStartDeactivate} onReactivate={handleReactivate}
        onClose={() => setActiveId(null)} />
      <PfCreateDrawer open={createOpen} onCreate={handleCreate} onClose={() => setCreateOpen(false)} />
      <PfWizard pf={wizardPf} targets={targets} onConfirm={handleConfirmDeactivate} onClose={() => setWizardId(null)} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

Object.assign(window, { PortfolioAdmin, PF_SEED });
