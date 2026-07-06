/* ============================================================
   人员与共创 · 数据层（pages_team_data.jsx）
   ------------------------------------------------------------
   作用：定义「人」在本平台的角色模型与接单（共创）数据。纯数据 + 派生工具，无 UI。
   ⚠ 真实开发：TEAM_* / CLAIM_* 均为 mock，需换为后端「成员 / 能力标签 / 接单事务」接口。

   页面契约（上游·下游·数据流·后端契约点）：
     · 上游：本文件是全系统「人 / 角色 / 身份」的唯一事实来源（master-data）。
     · 下游：权限页(pages_b9_perm) / 项目集管理(pages_portfolios) / 共创接单台(pages_claim)
             / 总览看板(pages_home_board) / 顶栏身份(shell) / 项目主页(pages_b3_home) 等，
             一律按本文件导出的「派生选择器」只读引用，绝不另造平行人员名册。
     · 数据流：TEAM_MEMBERS(master) ──选择器──▶ 各页面展示 / 接单匹配 / 权限并集。
     · 后端契约：见各 ⚠后端契约 标注。

   ============================================================
   ▌核心角色模型（本次重构总纲 —— 三层人类角色 + 两个平台角色）
   ------------------------------------------------------------
   全平台事务一律由 AI 自上而下拆解、AI 自治编排执行（无「AI vs 人工」负责模式之分）。
   「人」围绕项目集与母项目分三层角色，权限自高到低：

     ① 项目集负责人（owner）—— 作用域 = 整个项目集
        · 对整个项目集负责、统筹全集所有母项目 / 子项目 / 成员（常由 VP / 总监担任）。
        · 一个项目集可同时存在 **1 位或多位** 负责人（见 fulfill / data 各 2 位）。
        · 可 **兼任主创**（同时承担某个母项目的主创角色，见 何沛 / 苏婧 / 林越 / 周岚）。
        · 项目集内最高业务权限。

     ② 主创（lead）—— 作用域 = 某个「母项目」（自动覆盖其下全部子项目）
        · 主创是母项目的负责人；母项目下所有子项目都由该主创负责，
          不再为子项目单独设负责人（**取消「子项目级」责任层**）。
        · 一个母项目可同时存在 **多位主创**（见 P-0137 何沛+蒋宇 / P-0144 林越+毕然）。

     ③ 共创（co）—— 角色标签，作用域 = 整个项目集
        · 共创人员可在整个项目集内活动：交叉参与本集下任意项目事务、感知项目状态、接单完成。
        · 不绑定单一母项目；按能力标签接单（AI 智能分配 / 人工接单）。

   平台级角色（不归属任何项目集，跨全域）：
     · 管理者（admin）  —— 全平台最高权限。
     · 查看者（viewer） —— 全平台只读。

   ⇒ 角色 = 「人 × 作用域」的关系，不是人的全局属性。一人可叠加多重身份：
      既是 A 集负责人、又兼 A 集某母项目主创、还在 B 集做共创（见 苏婧 / 林越）。

   ▌接单（共创）闭环
   ------------------------------------------------------------
      AI 拆解目标 → 生成「可接单事务」（带所需能力 reqCaps）
        → ① 人工接单：成员在项目「共创接单台」自行领取匹配自己能力的事务
        → ② AI 智能分配：AI 按 reqCaps × 成员 caps 匹配度，把未接单事务推荐 / 直接派给最合适的人
      事务状态机：open 待接单 → doing 进行中 → checking AI 验收 → done 已完成（详见 pages_claim_data.jsx）
      成员领取后回填「完成情况」（自然语言 + 附件链接），提交后由验收 AI 自动验收，无人工确认。
   ============================================================ */

/* ---------- 能力标签 taxonomy ----------
   每个标签：key → { label 中文, c 主色, bg 背景 }。低饱和 oklch，与状态语义色区分。
   AI 自动分配 / 接单匹配都以这套标签为「人岗匹配」的最小粒度。 */
const CAP_TAGS = {
  supply:   { label: '履约供应链', c: 'oklch(0.52 0.10 185)', bg: 'oklch(0.962 0.020 185)' },
  algo:     { label: '算法建模',   c: 'oklch(0.52 0.13 285)', bg: 'oklch(0.967 0.018 285)' },
  data:     { label: '数据工程',   c: 'oklch(0.50 0.12 250)', bg: 'oklch(0.965 0.018 250)' },
  analysis: { label: '数据分析',   c: 'oklch(0.52 0.11 230)', bg: 'oklch(0.964 0.020 230)' },
  product:  { label: '产品设计',   c: 'oklch(0.54 0.12 300)', bg: 'oklch(0.966 0.018 300)' },
  design:   { label: '体验设计',   c: 'oklch(0.55 0.13 330)', bg: 'oklch(0.967 0.018 330)' },
  content:  { label: '内容创作',   c: 'oklch(0.56 0.11 55)',  bg: 'oklch(0.966 0.022 60)' },
  ops:      { label: '运营策略',   c: 'oklch(0.55 0.10 145)', bg: 'oklch(0.962 0.020 150)' },
  service:  { label: '客户服务',   c: 'oklch(0.55 0.12 25)',  bg: 'oklch(0.966 0.020 30)' },
  finance:  { label: '财务核算',   c: 'oklch(0.50 0.09 160)', bg: 'oklch(0.960 0.020 165)' },
  risk:     { label: '风控合规',   c: 'oklch(0.52 0.12 15)',  bg: 'oklch(0.966 0.020 20)' },
  growth:   { label: '增长营销',   c: 'oklch(0.55 0.13 0)',   bg: 'oklch(0.967 0.018 5)' },
};
const CAP_LABEL = (k) => (CAP_TAGS[k] || { label: k }).label;
const CAP_KEYS = Object.keys(CAP_TAGS);

/* ---------- 角色元数据（全系统统一来源：标签 / 图标 / 配色） ----------
   @typedef {'admin'|'owner'|'lead'|'co'|'viewer'} RoleKey
     owner  项目集负责人（项目集级 · 可多位 · 可兼任主创 · 最高业务权限）
     lead   主创（母项目级 · 可多位 · 覆盖其下子项目）
     co     共创（项目集级标签 · 跨本集任意项目接单）
     admin  管理者（平台级）  viewer 查看者（平台级）
   所有展示「角色徽章 / 药丸 / 头像配色」都从这里取，避免各页面各写一份漂移。 */
const ROLE_META = {
  admin:  { key: 'admin',  label: '管理者',       short: '管理者', icon: 'shield-check', c: 'var(--blue-primary)', bg: 'var(--blue-tint)',   badge: 'ADMIN',  scope: 'platform'  },
  owner:  { key: 'owner',  label: '项目集负责人', short: '负责人', icon: 'crown',        c: '#7C3AED',             bg: '#F1ECFE',            badge: 'OWNER',  scope: 'portfolio' },
  lead:   { key: 'lead',   label: '主创',         short: '主创',   icon: 'pen-tool',     c: 'var(--blue-primary)', bg: 'var(--blue-tint)',   badge: 'LEAD',   scope: 'parent'    },
  co:     { key: 'co',     label: '共创',         short: '共创',   icon: 'users-round',  c: 'var(--success)',      bg: 'var(--success-bg)',  badge: 'CO',     scope: 'portfolio' },
  viewer: { key: 'viewer', label: '查看者',       short: '查看者', icon: 'eye',          c: 'var(--text-500)',     bg: 'var(--neutral-bg)',  badge: 'VIEWER', scope: 'platform'  },
};
/* 角色等级（用于「主身份 / 头像配色」取最高、权限并集排序）。 */
const ROLE_RANK = { admin: 5, owner: 4, lead: 3, co: 2, viewer: 1 };

/* ---------- 母项目主键常量（主创身份绑定的对象） ----------
   主创身份 memberships 里的 parent 引用这些母项目 id（与 OB_PROJECTS 的 parent===null 行对齐）。
   集中成常量便于核对，避免散落字符串拼写漂移。 */
const PARENT_PROJECTS = {
  P0137: 'P-0137', // 智能履约调度中台（fulfill）
  P0133: 'P-0133', // 全国仓网布局优化（fulfill）
  P0129: 'P-0129', // 客服知识中枢重构（service）
  P0181: 'P-0181', // 全渠道自助应答（service）
  P0144: 'P-0144', // 营销内容生成平台（growth）
  P0118: 'P-0118', // 财务自动化中台（data）
};

/* ---------- 团队成员（master-data · 一人可叠加多重身份） ----------
   字段：
     id          成员主键（与权限 / 留痕系统的 user id 对齐）
     name        姓名
     caps        能力标签 key 数组（AI 分配 / 接单匹配的依据）
     title       岗位说明（自由文本）
     grade       职级（VP / 总监 / P8…）⚠后端契约：待 UC 系统接入后下发
     position    职位（自由文本）        ⚠后端契约：待 UC 系统接入后下发
     load        当前在手接单数（派生展示用的负载度，mock）
     memberships 身份数组，每条 = 一个「角色 × 作用域」：
                   { pf, role:'owner' }                 项目集负责人（pf 级）
                   { pf, role:'lead', parent:'P-XXXX' } 主创（绑定某母项目 parent）
                   { pf, role:'co' }                    共创（pf 级标签）
                 —— 一人可在同集叠加多条（如 owner + lead），也可跨集（A 集 owner、B 集 co）。
   ⚠后端契约: GET /api/portfolios/{id}/members（按集查）；GET /api/users/{id}/memberships（按人查，一人多行）；
              POST /api/portfolios/{id}/owners｜leads｜co（增减身份）；职级/职位待 UC 系统接入 */
const TEAM_MEMBERS = [
  /* ===== 履约与供应链（fulfill）===== 母项目：P-0137 / P-0133；负责人 2 位（VP 文涛 + 何沛） */
  { id: 'U-1003', name: '文涛', caps: ['ops', 'supply', 'finance'], title: '事业部 VP · 履约与数据中台', grade: 'VP', position: '事业部负责人', load: 0,
    memberships: [{ pf: 'fulfill', role: 'owner' }, { pf: 'data', role: 'owner' }] },                                  // VP · 双集负责人（跨集示例 + 多负责人示例）
  { id: 'U-1078', name: '何沛', caps: ['supply', 'ops', 'analysis'], title: '履约运营负责人', grade: 'P8', position: '履约运营负责人', load: 2,
    memberships: [{ pf: 'fulfill', role: 'owner' }, { pf: 'fulfill', role: 'lead', parent: PARENT_PROJECTS.P0137 }] }, // 负责人「兼任主创」示例
  { id: 'U-1112', name: '高远', caps: ['supply', 'ops'], title: '履约运营 · 区域调度', grade: 'P6', position: '履约运营专家', load: 3,
    memberships: [{ pf: 'fulfill', role: 'lead', parent: PARENT_PROJECTS.P0133 }, { pf: 'fulfill', role: 'co' }] },     // P-0133 主创 + 共创
  { id: 'U-1330', name: '蒋宇', caps: ['algo', 'data'], title: '算法工程 · 调度策略', grade: 'P7', position: '高级算法工程师', load: 1,
    memberships: [{ pf: 'fulfill', role: 'lead', parent: PARENT_PROJECTS.P0137 }, { pf: 'fulfill', role: 'co' }] },     // P-0137 共同主创（多主创示例）
  { id: 'U-1361', name: '韦珊', caps: ['analysis', 'product'], title: '数据分析 · 履约洞察', grade: 'P6', position: '数据分析师', load: 2,
    memberships: [{ pf: 'fulfill', role: 'co' }] },                                                                     // 纯共创

  /* ===== 客户服务自助化（service）===== 母项目：P-0129 / P-0181；负责人 1 位（苏婧，兼 P-0129 主创） */
  { id: 'U-1042', name: '苏婧', caps: ['service', 'content', 'product'], title: '服务体验负责人', grade: 'P8', position: '服务体验负责人', load: 1,
    memberships: [{ pf: 'service', role: 'owner' }, { pf: 'service', role: 'lead', parent: PARENT_PROJECTS.P0129 }, { pf: 'growth', role: 'co' }] }, // 负责人兼主创 + 跨集共创
  { id: 'U-1305', name: '罗敏', caps: ['service', 'risk'], title: '客服运营 · 质检合规', grade: 'P6', position: '客服质检专家', load: 2,
    memberships: [{ pf: 'service', role: 'co' }] },
  { id: 'U-1318', name: '沈黎', caps: ['design', 'content'], title: '体验设计 · 内容', grade: 'P7', position: '高级体验设计师', load: 2,
    memberships: [{ pf: 'service', role: 'lead', parent: PARENT_PROJECTS.P0181 }, { pf: 'service', role: 'co' }] },     // P-0181 主创 + 共创

  /* ===== 增长与营销（growth）===== 母项目：P-0144；负责人 1 位（林越，兼 P-0144 主创） */
  { id: 'U-1057', name: '林越', caps: ['growth', 'content', 'analysis'], title: '增长负责人', grade: 'P8', position: '增长负责人', load: 2,
    memberships: [{ pf: 'growth', role: 'owner' }, { pf: 'growth', role: 'lead', parent: PARENT_PROJECTS.P0144 }, { pf: 'data', role: 'co' }] }, // 负责人兼主创 + 跨集共创
  { id: 'U-1126', name: '韩苏', caps: ['growth', 'ops'], title: '增长运营 · 投放', grade: 'P6', position: '增长投放运营', load: 3,
    memberships: [{ pf: 'growth', role: 'co' }] },
  { id: 'U-1208', name: '毕然', caps: ['content', 'design'], title: '营销内容 · 创意', grade: 'P6', position: '营销创意设计师', load: 1,
    memberships: [{ pf: 'growth', role: 'lead', parent: PARENT_PROJECTS.P0144 }, { pf: 'growth', role: 'co' }] },       // P-0144 共同主创（多主创示例）

  /* ===== 数据与财务中台（data）===== 母项目：P-0118；负责人 2 位（周岚 + VP 文涛） */
  { id: 'U-1063', name: '周岚', caps: ['finance', 'data', 'risk'], title: '财务数据负责人', grade: 'P8', position: '财务数据负责人', load: 1,
    memberships: [{ pf: 'data', role: 'owner' }, { pf: 'data', role: 'lead', parent: PARENT_PROJECTS.P0118 }] },        // 负责人兼主创
  { id: 'U-1120', name: '吴桐', caps: ['finance', 'analysis'], title: '财务核算 · 对账', grade: 'P6', position: '财务核算专员', load: 2,
    memberships: [{ pf: 'data', role: 'co' }] },
  { id: 'U-1247', name: '郑可', caps: ['data', 'analysis'], title: '数据治理 · 报表', grade: 'P7', position: '高级数据治理工程师', load: 2,
    memberships: [{ pf: 'data', role: 'lead', parent: PARENT_PROJECTS.P0118 }, { pf: 'data', role: 'co' }] },           // P-0118 共同主创
];
const TEAM_MAP = Object.fromEntries(TEAM_MEMBERS.map(m => [m.id, m]));

/* ---------- 平台级角色人（不归属任何项目集：管理者 / 查看者） ----------
   与 TEAM_MEMBERS（项目集成员）合并即全平台人员名册。
   ⚠后端契约: 平台级角色由「用户-平台角色」表下发（与项目集成员关系表并列）。 */
const PLATFORM_PEOPLE = [
  { id: 'U-1001', name: '陈航', role: 'admin',  title: '平台管理员' },
  { id: 'U-1090', name: '陆衡', role: 'viewer', title: '业务观察员' },
  { id: 'U-1095', name: '陈屿', role: 'viewer', title: '财务审阅' },
];
const PLATFORM_MAP = Object.fromEntries(PLATFORM_PEOPLE.map(p => [p.id, p]));

/* 当前登录演示用户（多重身份样本：客户服务自助化负责人 + P-0129 主创 + 增长与营销共创）。
   ⚠后端契约: 真实由会话 / JWT 解析当前登录者 id。 */
const CURRENT_USER_ID = 'U-1042';

/* ============================================================
   派生选择器（纯函数 · 全系统唯一身份口径）
   ------------------------------------------------------------
   母项目 / 子项目的归属树来自 window.OB_PROJECTS（pages_home_board_data.jsx，
   本文件按加载顺序在其之前，故这些函数都在「调用时」惰性读取 window，不在模块求值期引用）。
   ============================================================ */

/* 母项目名（惰性查 OB 树）。 */
function projName(id) { const p = (window.OB_PROJECTS || []).find(x => x.id === id); return p ? p.name : id; }
/* 沿 parent 链上溯到母项目 id（子 / 二级子项目都归并到其母项目）。 */
function rootParentId(projId) {
  const list = window.OB_PROJECTS || [];
  let cur = list.find(p => p.id === projId);
  if (!cur) return projId;
  while (cur && cur.parent) { const nx = list.find(p => p.id === cur.parent); if (!nx) break; cur = nx; }
  return cur ? cur.id : projId;
}

/* 项目集负责人（owner）数组 —— 一个项目集可 1+ 位。 */
const pfOwners = (pf) => TEAM_MEMBERS.filter(m => m.memberships.some(x => x.pf === pf && x.role === 'owner'));
/* 某母项目的主创（lead）数组 —— 一个母项目可多位。 */
const parentLeads = (parentId) => TEAM_MEMBERS.filter(m => m.memberships.some(x => x.role === 'lead' && x.parent === parentId));
/* 某项目（含子 / 二级子）继承的主创 = 其母项目的主创。 */
const projectLeads = (projId) => parentLeads(rootParentId(projId));
/* 某项目集的全部主创（去重，跨该集所有母项目）。 */
function pfLeads(pf) {
  const map = new Map();
  TEAM_MEMBERS.forEach(m => m.memberships.forEach(x => { if (x.role === 'lead' && x.pf === pf) map.set(m.id, m); }));
  return [...map.values()];
}
/* 某项目集的共创（co）数组（标签级，跨本集任意项目活动）。 */
const pfCo = (pf) => TEAM_MEMBERS.filter(m => m.memberships.some(x => x.pf === pf && x.role === 'co'));
/* 某项目集触及的全部成员（owner ∪ lead ∪ co，去重）—— 接单池 / 团队总览用。 */
function pfMembers(pf) {
  const map = new Map();
  TEAM_MEMBERS.forEach(m => { if (m.memberships.some(x => x.pf === pf)) map.set(m.id, m); });
  return [...map.values()];
}

/* teamOf(pf) —— 一次取齐某项目集团队的结构化视图：
     owners      项目集负责人数组
     leadGroups  按母项目分组的主创 [{ parent, parentName, members[] }]
     co          共创数组
     all         去重的全体成员（接单池）
     leadIds     全体主创 id 集合（快速判定） */
function teamOf(pf) {
  const owners = pfOwners(pf);
  const co = pfCo(pf);
  const parents = (window.OB_PARENTS_OF ? window.OB_PARENTS_OF(pf) : []);
  const leadGroups = parents.map(par => ({ parent: par.id, parentName: par.name, members: parentLeads(par.id) }));
  const leadIds = new Set(leadGroups.flatMap(g => g.members.map(m => m.id)));
  const map = new Map();
  [...owners, ...leadGroups.flatMap(g => g.members), ...co].forEach(m => map.set(m.id, m));
  return { owners, leadGroups, co, all: [...map.values()], leadIds };
}

/* ---------- 向后兼容选择器（旧调用方仍在用，语义已对齐新模型） ----------
   teamLead(pf)  返回该项目集「首位负责人」（owner），无则 null —— 旧「主创」展示位现指负责人。
   teamCo(pf)    返回该项目集共创数组（= pfCo）。 */
const teamLead = (pf) => pfOwners(pf)[0] || null;
const teamCo = (pf) => pfCo(pf);

/* ---------- 统一身份选择器 ----------
   roleInPortfolio(userId, pf)  某人在某项目集的「最高」角色：'owner'|'lead'|'co'|null
   canConfirmClaim(userId, pf)  能否确认接单完成（项目集负责人 owner 或 主创 lead）
   portfoliosOfPerson(userId)   某人所属的全部项目集去重 id
   personIdentities(userId)     汇总成权限页 identity 格式 [{ role, pf, parent }]
                                （项目集级身份带 pf；主创身份额外带 parent 母项目；平台角色 pf:null）
   personById(userId)           取人（先项目集成员，再平台角色人）
   allPeople()                  全平台人员名册（去重，含 name/title/caps） */
function roleInPortfolio(userId, pf) {
  const m = TEAM_MAP[userId];
  if (!m) return null;
  const roles = m.memberships.filter(x => x.pf === pf).map(x => x.role);
  if (roles.includes('owner')) return 'owner';
  if (roles.includes('lead')) return 'lead';
  if (roles.includes('co')) return 'co';
  return null;
}
const canConfirmClaim = (userId, pf) => { const r = roleInPortfolio(userId, pf); return r === 'owner' || r === 'lead'; };
function portfoliosOfPerson(userId) {
  const m = TEAM_MAP[userId];
  return m ? [...new Set(m.memberships.map(x => x.pf))] : [];
}
function personIdentities(userId) {
  const out = [];
  const m = TEAM_MAP[userId];
  if (m) m.memberships.forEach(x => out.push({ role: x.role, pf: x.pf, parent: x.parent || null }));
  const p = PLATFORM_MAP[userId];
  if (p) out.push({ role: p.role, pf: null });
  return out;
}
function personById(userId) { return TEAM_MAP[userId] || PLATFORM_MAP[userId] || null; }
function allPeople() {
  const map = new Map();
  TEAM_MEMBERS.forEach(m => map.set(m.id, { id: m.id, name: m.name, title: m.title, caps: m.caps, memberships: m.memberships }));
  PLATFORM_PEOPLE.forEach(p => { if (!map.has(p.id)) map.set(p.id, { id: p.id, name: p.name, title: p.title }); });
  return [...map.values()];
}
function currentUser() {
  const p = personById(CURRENT_USER_ID) || {};
  return { ...p, identities: personIdentities(CURRENT_USER_ID) };
}

/* 组织级团队汇总（看板顶部「人机协同」块用）。
   owners=各集负责人席位数；leads=各母项目主创席位数；co=共创身份人次。 */
function teamOrgStats() {
  let owners = 0, leads = 0, co = 0;
  TEAM_MEMBERS.forEach(m => m.memberships.forEach(x => {
    if (x.role === 'owner') owners++; else if (x.role === 'lead') leads++; else if (x.role === 'co') co++;
  }));
  const capCover = new Set(TEAM_MEMBERS.flatMap(m => m.caps)).size;
  return { owners, leads, co, total: TEAM_MEMBERS.length, capCover };
}

/* ============================================================
   接单事务（AI 拆解 → 人接单完成）· 项目级
   ------------------------------------------------------------
   样板项目「客服知识中枢重构」（客户服务自助化项目集 service · 母项目 P-0129）。
   当前登录演示用户（苏婧 U-1042）是该集负责人兼 P-0129 主创——接单台的身份与角色都由
   「登录者在本项目集的成员身份」自动判定，不需手动切换（见 pages_claim.jsx）。
   字段：
     id        事务号                 title  事务名
     desc      AI 拆解出的事务说明     reqCaps 所需能力标签（AI 分配 / 人工接单匹配依据）
     est       预估工时               status open 待接单 | doing 进行中 | checking AI 验收 | done 已完成
     by        接单成员 id（open 为空） progress 完成进度 %        note 完成情况说明（成员填写）
     assignBy  'self' 人工接单 | 'ai' AI 智能分配（审计来源）
   ⚠后端契约: GET /api/projects/{pid}/claim-tasks
   ============================================================ */
const CLAIM_PF = 'service';   // 样板接单池所属项目集（接单池 = 该集 owner+lead+co；与登录者苏婧的负责项目集一致）
/* CLAIM_TASKS（事务单数据）已迁至 pages_claim_data.jsx（含六要素 / 截止 / 结构化完成报告）。 */

/* ---------- 接单匹配度（AI 智能分配的核心打分） ----------
   capMatch(reqCaps, member)：所需能力中被该成员覆盖的比例（0~1）。
   suggestAssignees(task, pool, n)：按匹配度降序、并列时负载升序，取前 n 名 AI 推荐人选。
   bestAssignee(task, pool)：AI 智能分配直接选取的最优人选（推荐第一名）。 */
function capMatch(reqCaps, member) {
  if (!reqCaps || reqCaps.length === 0) return 0;
  const hit = reqCaps.filter(c => member.caps.includes(c)).length;
  return hit / reqCaps.length;
}
function suggestAssignees(task, pool, n = 3) {
  return pool
    .map(m => ({ m, score: capMatch(task.reqCaps, m) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || a.m.load - b.m.load)
    .slice(0, n);
}
function bestAssignee(task, pool) {
  const s = suggestAssignees(task, pool, 1);
  return s.length ? s[0].m : null;
}

/* CLAIM_STATUS / CLAIM_LANES（状态机元数据）已迁至 pages_claim_data.jsx。 */

Object.assign(window, {
  CAP_TAGS, CAP_LABEL, CAP_KEYS, ROLE_META, ROLE_RANK, PARENT_PROJECTS,
  TEAM_MEMBERS, TEAM_MAP, PLATFORM_PEOPLE, PLATFORM_MAP, CURRENT_USER_ID,
  pfOwners, parentLeads, projectLeads, pfLeads, pfCo, pfMembers, teamOf,
  teamLead, teamCo, teamOrgStats, projName, rootParentId,
  roleInPortfolio, canConfirmClaim, portfoliosOfPerson, personIdentities, personById, allPeople, currentUser,
  CLAIM_PF,
  capMatch, suggestAssignees, bestAssignee,
});
