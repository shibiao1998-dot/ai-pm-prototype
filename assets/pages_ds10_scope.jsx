/* ============================================================
   DS-10 · 母子三层路由外壳 — 数据 / 状态机 / 母工作台总览
   ------------------------------------------------------------
   页面契约（上游 / 下游 / 数据流 / 后端契约点）：
     · 上游：项目总览（首页思维导图）点「母项目」→ enterProject(母) → 进入项目专属工作区，
            scope.subPid 为空 → 母工作台 NAV → p-home 渲染 MotherWorkbench（见 pages_ds09.jsx）。
     · 下游：点母节点下的某个子项目「下钻到子项目」→ App.drillToSub(子)
            → 把 subPid 注入 ScopeContext → 侧栏从母套切到子套、面包屑追加子级
            → p-home 改渲染既有 ProjectHome（执行型子项目主页）。
     · 数据流：本文件只提供 mock（DS10_*）；真实开发替换为后端「项目树 / 项目档案」接口。
     · 后端契约点：GET /api/projects?parent_project_id=母  取直接子项目；
                  项目实体须返回 project_type / parent_project_id / domain / version / progress。

   去重说明：本文件**不另起一套外壳/路由**。NAV 过滤与面包屑均改在既有 shell.jsx 上；
            本文件仅承载 canon 数据模型 + 母工作台总览页（母 p-home）。
   ============================================================ */

/* ------------------------------------------------------------
   数据模型（JSDoc @typedef · canon 固定枚举逐字照用）
   ------------------------------------------------------------ */

/**
 * 作用域上下文：决定「当前在三层路由的哪一层」。三处联动（侧栏 NAV / 面包屑 / p-home 分发）都读它。
 * @typedef {Object} ScopeContext
 * @property {string}  portfolioId  所属项目集 id（最外层）
 * @property {string}  motherPid    母项目 id（规划型 · 第二层，恒定存在）
 * @property {string=} subPid       子项目 id（执行型 · 第三层）。**不存在 → 母工作台；存在 → 子工作台。**
 */

/**
 * 项目实体（母 / 子共用一套结构，靠 project_type + parent_project_id 自引用区分层级）。
 * @typedef {Object} Project
 * @property {string}      id
 * @property {string}      name
 * @property {'parent_planning'|'child_execution'} project_type  parent_planning=规划型/母；child_execution=执行型/子
 * @property {string|null} parent_project_id  自引用：母项目=null；子项目=其母项目 id
 * @property {'operation'|'rd'|'business'|null} domain  运营 / 研发 / 商务；规划型母项目无单一域 → null
 * @property {string=}     version   版本号（仅执行型子项目携带；规划型母项目无版本，改携 cycle 规划周期）
 * @property {number}      prog      推进度百分比 0–100
 */

/* ------------------------------------------------------------
   canon 枚举元数据
   ------------------------------------------------------------ */

/* project_type → 中文标签 / 配色（母=规划型 紫；子=执行型 蓝） */
const PTYPE_META = {
  parent_planning: { label: '规划型', short: '母', icon: 'compass',     c: 'oklch(0.52 0.15 300)', bg: 'oklch(0.966 0.020 300)', bd: 'oklch(0.86 0.05 300)' },
  child_execution: { label: '执行型', short: '子', icon: 'square-check-big', c: 'var(--blue-primary)', bg: 'var(--blue-tint)', bd: 'var(--blue-border)' },
};

/* domain → 三色徽章（运营 青 / 研发 蓝 / 商务 琥珀）。规划型母项目 domain=null，不渲染徽章。 */
const DOMAIN_META = {
  operation: { label: '运营', icon: 'route',     c: 'oklch(0.52 0.10 185)', bg: 'oklch(0.965 0.022 185)', bd: 'oklch(0.85 0.05 185)' },
  rd:        { label: '研发', icon: 'cpu',       c: 'var(--blue-primary)',  bg: 'var(--blue-tint)',       bd: 'var(--blue-border)' },
  business:  { label: '商务', icon: 'handshake', c: 'oklch(0.56 0.12 65)',  bg: 'oklch(0.968 0.030 70)',  bd: 'oklch(0.84 0.06 70)' },
};

/* ------------------------------------------------------------
   mock：一母 + 三子（覆盖 operation / rd / business）
   ⚠ 真实开发：换为后端项目树接口。
   ------------------------------------------------------------ */
const DS10_PF = { id: 'pf-logi', name: '智能物流项目集', owner: '何沛', north: '履约时效与成本双优' };

/** @type {Project} 母项目（规划型）：只做战略 / 目标拆解 / AICEO 干预，执行细节下沉子项目。
    ⚠ 规划型母项目无版本概念：规划周期 6–12 月，期间不做版本更替，只复盘与进度推进。版本只存在于执行型子项目内部。 */
const DS10_MOTHER = {
  id: 'P-0137', name: '智能履约调度中台', project_type: 'parent_planning', parent_project_id: null,
  domain: null, cycle: '6–12 月规划周期', prog: 64, owner: '何沛', pf: 'pf-logi',
  north: '履约时效 ↑30% · 综合成本 ↓15%',
};

/** @type {Project[]} 子项目（执行型）：覆盖运营 / 研发 / 商务三域，承接母项目的中短期目标。
    mid_term_node_id ⚠后端契约：标记本子项目派生自母项目的哪条中短期节点（up_alignment 溯源）。 */
const DS10_CHILDREN = [
  { id: 'P-0137-OP', name: '区域运力实时调度', project_type: 'child_execution', parent_project_id: 'P-0137', domain: 'operation', mid_term_node_id: 'm-mid-a', version: 'v1.4.2', prog: 78, owner: '何沛', pf: 'pf-logi', gt: '调度命中率 ↑20%' },
  { id: 'P-0137-OP2', name: '履约异常自愈中心', project_type: 'child_execution', parent_project_id: 'P-0137', domain: 'operation', mid_term_node_id: 'm-mid-c', version: 'v1.2.0', prog: 88, owner: '黄世彪', pf: 'pf-logi', gt: '异常自愈率 ≥ 90%' },
  { id: 'P-0137-RD', name: '调度算法灰度引擎', project_type: 'child_execution', parent_project_id: 'P-0137', domain: 'rd',        mid_term_node_id: 'm-mid-a', version: 'v0.9.1', prog: 52, owner: '林越', pf: 'pf-logi', gt: '算法迭代周期 < 1 周' },
  { id: 'P-0137-BZ', name: '承运商商务结算',   project_type: 'child_execution', parent_project_id: 'P-0137', domain: 'business',  mid_term_node_id: 'm-mid-b', version: 'v1.1.0', prog: 41, owner: '周岚', pf: 'pf-logi', gt: '对账自动化率 ≥95%' },
];

/* ------------------------------------------------------------
   scope 状态机 / 纯函数（显式逻辑：母 / 子切换、下钻注入 subPid）
   ------------------------------------------------------------ */

/** 是否处于母工作台层（subPid 不存在）。 @param {ScopeContext} s */
const isMotherScope = (s) => !s || !s.subPid;

/** 下钻：把子项目 id 注入 scope.subPid（母 → 子）。纯函数。 @param {ScopeContext} s @param {string} subPid */
const scopeDrillDown = (s, subPid) => ({ ...s, subPid });

/** 回母：清除 subPid（子 → 母）。纯函数。 @param {ScopeContext} s */
const scopePopToMother = (s) => { const rest = { ...(s || {}) }; delete rest.subPid; return rest; }; // 防 Babel-standalone 多脚本 _excluded 冲突：不用 rest 解构

/** 由一个项目实体推导其初始 scope（进入项目时用）。@param {Project} p @returns {ScopeContext} */
const scopeOfProject = (p) => {
  const isChild = !!p.parent_project_id;
  return {
    portfolioId: p.pf || DS10_PF.id,
    motherPid: isChild ? p.parent_project_id : p.id,
    subPid: isChild ? p.id : undefined,
  };
};

/* 中短期汇聚进度：母项目自身不直接执行，进度由子项目汇聚（此处取均值演示）。 */
const ds10RollupProg = (children) =>
  children.length ? Math.round(children.reduce((s, c) => s + (c.prog || 0), 0) / children.length) : 0;

/* ⚠ 去重说明：母工作台总览页（MotherWorkbench / 母 p-home）与母目标树（MotherGoalTree / 母 p-tree）
   已迁移到 DS-09「母/子两套版面」文件 pages_ds09.jsx 并整页替换旧逻辑。本文件只保留
   ScopeContext 数据模型 + 状态机纯函数 + 母子项目 mock，供 DS-09 页面与 shell.jsx / app.jsx 引用。 */

Object.assign(window, {
  PTYPE_META, DOMAIN_META, DS10_PF, DS10_MOTHER, DS10_CHILDREN,
  isMotherScope, scopeDrillDown, scopePopToMother, scopeOfProject, ds10RollupProg,
});

/* ============================================================
   数据模型
   ------------------------------------------------------------
   ScopeContext { portfolioId, motherPid, subPid? }
     · subPid 缺省 = 母工作台层；subPid 存在 = 子工作台层。三处（NAV / 面包屑 / p-home 分发）同读。
   Project {
     id, name,
     project_type: 'parent_planning'(规划型/母) | 'child_execution'(执行型/子),
     parent_project_id: 自引用（母=null，子=母 id）,
     domain: 'operation'(运营) | 'rd'(研发) | 'business'(商务) | null（规划型母无单一域）,
     version: 版本号占位, prog: 推进度 %
   }
   ============================================================ */

/* ============================================================
   流转说明
   ------------------------------------------------------------
   1. 总览点母项目 → enterProject(母) → scope = scopeOfProject(母) = { portfolioId, motherPid, subPid: undefined }
      → navForScope(undefined) 返回母套 NAV（p-home/p-tree/p-intervene）→ p-home 渲染 MotherWorkbench（pages_ds09.jsx）。
   2. 母工作台点某子项目「下钻到子项目」→ App.drillToSub(子)
      → scope = scopeDrillDown(scope, 子.id)（注入 subPid）+ project = 子
      → navForScope(子.id) 返回子套完整 NAV → 面包屑追加子级 → p-home 改渲染 ProjectHome（执行型）。
   3. 面包屑点「母项目」级 → App.popToMother() → scope = scopePopToMother(scope)（清 subPid）+ project = 母
      → 回到母工作台层（侧栏切回母套、面包屑去掉子级）。
   4. 面包屑点「项目集」级 → 回管理工作台总览（goWorkbench → home）。
   ⚠ 真实开发：scope 应来自 URL（/portfolio/:pf/mother/:mid/sub/:sid?/...），mock 用 React 状态演示。
   ============================================================ */
