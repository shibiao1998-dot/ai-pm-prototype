/* ============================================================
   全局外壳 — shell.jsx
   ------------------------------------------------------------
   作用：workbench / project 两个模式下的外壳 UI：
         顶栏 TopBar + 两级侧边导航 Sidebar + 面包屑 Breadcrumb +
         ⌘K 命令面板 CommandPalette + AI 工作流弹层 AIWorkflow。
   数据来源：本文件里的 NAV_*、SAMPLE_PROJECT、SEARCH_DATA、AI_TASKS 均为 mock，
             真实开发需接后端（菜单权限、全局搜索、AI 任务状态）。

   ── 页面契约 · 工作台术语 SSOT（canon 红线 · 单一可信源）──
   工作台规范形仅两种：
     · 管理工作台 = 系统级 · 登录默认落点 · 承载战略对接 / 项目备选池 / 立项审批 / 跨项目治理；
                    侧栏顶层分组、工作台级面包屑根、命令面板「工作台层」副文案的唯一正确叫法。
     · 项目工作台 = 单项目正式立项后的工作台（规划 / 执行 / 验收 / 风险）。
   否决第三形「项目管理工作台」与 Avoid 词（组合级工作区 / 项目专属工作区 / 全局工作台 / portfolio 视图）严禁出现。
   ⚠后端契约点：菜单分组名、命令面板搜索结果、面包屑根均应来自后端返回的同一术语枚举，
                 前端不得各处独立硬编码工作台字面量——统一引用下方 WB_ROOT_LABEL 单一来源。
   ============================================================ */

/** @typedef {'管理工作台'|'项目工作台'} WorkbenchTier 工作台两规范形（canon 红线，禁第三形「项目管理工作台」） */
/* 工作台层名单一常量：侧栏顶层分组 / 面包屑根 / 命令面板副文案均从此渲染，杜绝术语在多处漂移。 */
const WB_ROOT_LABEL = '管理工作台';

/* ---------- 导航数据（菜单配置，驱动侧边栏渲染） ----------
   每项：{ id 路由id, label 显示名, icon lucide图标名, badge? 右侧计数徽章 }
   id 需与 app.jsx 路由分发表的 route 一致，点击后调 onNavigate(id) 切页。 */
const NAV_PORTFOLIO = [
{ group: WB_ROOT_LABEL, items: [
  { id: 'home', label: '项目总览', icon: 'layout-dashboard' },
  { id: 'projects', label: '项目列表', icon: 'box' },
  { id: 'strategy', label: '战略意图识别', icon: 'compass' },
  { id: 'mgr-intent', label: '管理者意图', icon: 'pen-line' },
  /* 「需求漏斗池」已按评审移入项目内（母/子工作台 p-funnel）——需求是提给具体项目的，
     由该项目专属 AI 判该不该做；管理工作台不再持有需求池。
     原「待落点需求」也已删除：还没落到项目的需求归提出人，AI 直接反问他把定性做完，
     不需要一个让管理者来看、来指定落点的队列。它现在只在顶栏头像 › 我的需求里。 */
  { id: 'pool', label: '项目备选池', icon: 'inbox' },
  { id: 'charter', label: '自动立项', icon: 'clipboard-check' },
  { id: 'awaiting', label: '介入工作台', icon: 'list-checks', badge: 6 },
  /* 「意见分析池」已收编为需求漏斗池按「AI 项目官网」项目集预筛的实例
     （它本就是官网这个项目自己的需求漏斗池，不是另一个池）；
     路由 'opinion' 保留为别名，旧跳转不断链（见 app.jsx） */
  { id: 'closure', label: '结项审批', icon: 'package-check', badge: 2 },
  { id: 'cost-board', label: '算力总看板', icon: 'receipt' }]
},
{ group: '治理', items: [
  { id: 'ai-staff', label: 'Skill 维护工作台', icon: 'puzzle' },
  { id: 'knowledge', label: '经验资产库', icon: 'library' },
  /* 「规则治理」已并入经验资产库（评审合并：规则＝经验资产的强制型子集，统一维护、统一 RAG 检索）；
     路由 'rules' 保留为别名指向经验资产库，旧跳转不断链（见 app.jsx） */
  { id: 'trace', label: '留痕', icon: 'history' },
  /* releases-admin = 管理者专属编辑维护台（→ ReleasesAdminPage）；公开只读入口已移至总入口右上角「发布履历」弹窗（ReleaseChangelogModal），不再单列侧栏模块。 */
  { id: 'releases-admin', label: '发布履历维护', icon: 'square-pen' },
  { id: 'portfolios', label: '项目集管理', icon: 'folder-kanban' },
  { id: 'perm', label: '权限', icon: 'user-cog' },
  { id: 'menu-admin', label: '菜单管理', icon: 'list-tree' }]
}];

/* ---------- 战略工作台导航（独立 mode='strategy' 层） ----------
   蒸馏 / 转换 / 日更与版本三模块自管理工作台迁出，独立成层；入口与管理工作台同闸
   （平台管理者 / 项目集负责人），见 TopBar 账户下拉。id 对应 app.jsx 的 STRATEGY_ROUTES。 */
/* ---------- 个人工作台导航 ----------
   每个系统用户（不分角色）都有一个自己的工作台：跟自己有关的需求 / 单据 / 消息
   自动流转到这里统一处理，不必逐个项目去看。id 对应 app.jsx 的 PERSONAL_ROUTES。 */
const NAV_PERSONAL = [
{ group: '个人工作台', items: [
  { id: 'me-home', label: '我的总览', icon: 'circle-user-round' },
  { id: 'me-reqs', label: '我提出的需求', icon: 'lightbulb' },
  { id: 'me-claims', label: '我承接的单据', icon: 'square-check-big' },
  { id: 'me-inbox', label: '通知与消息', icon: 'bell' }]
}];

const NAV_STRATEGY = [
{ group: '战略工作台', items: [
  { id: 'strategy-minutes', label: '会议纪要库', icon: 'database' },
  { id: 'strategy-distill', label: '蒸馏工作台', icon: 'filter' },
  { id: 'strategy-convert', label: '转换工作台', icon: 'network' },
  { id: 'strategy-daily', label: '日更与版本', icon: 'calendar-clock' }]
}];

/* ---------- 项目专属工作区导航 · 母子两套（DS-10 三层路由外壳） ----------
   NAV_PROJECT 拆为「母工作台 / 子工作台」两套，由 ScopeContext.subPid 决定渲染哪套
   （见 navForScope 纯函数）。**不写死两份调用、不另起平行外壳**——UI 统一从 navForScope 渲染。

   · 项目是 AI 自主运行的：【子项目工作台不设介入入口】——执行层卡点统一上报管理工作台（awaiting），
     由管理者 / 项目集负责人处置；人在子项目里只接单。
   · 母工作台（规划型）【保留介入工作台】：规划层需要人（项目主创）处置 AI 拆解出的决策点——
     如中长周期目标拆出的子项目是否进备选池等；p-home / p-tree / p-intervene 三项。
   · 子工作台（执行型）：主页 / 目标树 / 记忆库 / 事务 / 逐环审核 / 验收 / 风险 / 费用。
     子项目不设介入入口——执行层卡点（含 AI 圈定待终止）统一上报管理工作台 awaiting，由项目集负责人按项目集隔离处置。 */
const NAV_PROJECT_MOTHER = [
{ group: '规划工作台', scope: 'mother', items: [
  { id: 'p-home', label: '项目主页', icon: 'layout-dashboard' },
  { id: 'p-tree', label: '目标树', icon: 'git-fork' },
  { id: 'p-funnel', label: '需求漏斗池', icon: 'filter' },
  { id: 'p-intervene', label: '介入工作台', icon: 'hand' }]
}];

const NAV_PROJECT_CHILD = [
{ group: '项目工作台', scope: 'child', items: [
  { id: 'p-home', label: '项目主页', icon: 'box' },
  { id: 'p-tree', label: '目标树', icon: 'git-fork' },
  { id: 'p-memory', label: '记忆库', icon: 'notebook-pen' },
  /* 子项目**没有**需求漏斗池：承接需求是规划动作（判该不该做 / 排优先级 / 定承接目标），
     只发生在母项目。子项目是执行型的，它接的是母项目派下来的事务，不是原始需求。 */
  { id: 'p-task', label: '执行事务池', icon: 'square-check-big' },
  { id: 'p-review', label: '逐环审核', icon: 'list-checks' },
  { id: 'p-accept', label: '验收与闭环', icon: 'circle-check' },
  { id: 'p-risk', label: '风险事件', icon: 'alert-triangle' },
  { id: 'p-cost', label: '项目费用看板', icon: 'gauge' }]
}];

/* NAV 过滤纯函数（canon 固定）：subPid 不存在 → 母套；存在 → 子套。 */
function navForScope(subPid) { return subPid ? NAV_PROJECT_CHILD : NAV_PROJECT_MOTHER; }


const SAMPLE_PROJECT = { name: '智能履约调度中台', id: 'PRJ-2026-0137' };   // 默认示例项目（mock）

/* ---------- 侧边导航 Sidebar ----------
   作用：左侧两级导航。按 mode 分流渲染两套完全不同的菜单：
         · mode='project'   → 只显示项目专属导航 NAV_PROJECT，顶部加一张项目身份卡
         · 其余（workbench） → 显示全局菜单 NAV_PORTFOLIO（工作台 + 治理）
   props：current 当前选中路由；onNavigate 点菜单回调；collapsed 是否收起；mode 决定菜单集；project 项目信息 */
function Sidebar({ current, onNavigate, collapsed, mode = 'workbench', onExitProject, project = SAMPLE_PROJECT, scope, onPopToMother }) {
  // renderItem：渲染单个菜单项。active 决定高亮 + 图标色；collapsed 时只示图标、badge 退化为小点。
  //   locked=true（母层灰禁态注记项）：恒禁用、不可点、带「→ 子项目层」注记。
  const renderItem = (it, disabled) => {
    const locked = disabled || it.note != null;
    const active = !locked && current === it.id;
    return (
      <button
        key={it.id}
        className={`nav-item${locked ? ' nav-locked' : ''}`}
        data-active={active}
        disabled={locked}
        onClick={() => !locked && onNavigate(it.id)}
        title={collapsed ? it.label : it.note || undefined}>
        
        <span className="nav-bar" />
        <Icon name={it.icon} size={20} color={active ? 'var(--blue-primary)' : locked ? 'var(--text-400)' : 'var(--text-500)'} />
        {!collapsed && <span className="nav-label">{it.label}</span>}
        {!collapsed && it.note && <span className="nav-note"><Icon name="corner-down-right" size={11} color="var(--text-400)" />{it.note}</span>}
        {!collapsed && it.badge != null && <span className="nav-badge mono">{it.badge}</span>}
        {collapsed && it.badge != null && <span className="nav-badge-dot" />}
      </button>);

  };

  // 项目专属工作区：DS-10 三层路由外壳。由 scope.subPid 决定渲染母套 / 子套（navForScope）。
  if (mode === 'project') {
    const subPid = scope && scope.subPid;
    const inSub = !!subPid;
    const nav = navForScope(subPid);   // canon 纯函数：母 / 子 NAV 二选一
    const ptM = (window.PTYPE_META || {}).parent_planning || { label: '规划型', c: 'var(--blue-primary)' };
    const ptC = (window.PTYPE_META || {}).child_execution || { label: '执行型', c: 'var(--blue-primary)' };
    return (
      <nav className={`sidebar${collapsed ? ' collapsed' : ''}`}>
        {/* key=scope：母 / 子切换时重挂载触发滑入动效 */}
        <div className="nav-scroll nav-scope-anim" key={inSub ? 'child' : 'mother'}>
          {!collapsed &&
          <div className="nav-ws-card">
              <span className="nav-ws-ico" style={{ background: inSub ? ptC.bg : ptM.bg }}>
                <Icon name={inSub ? 'square-check-big' : 'compass'} size={18} color={inSub ? ptC.c : ptM.c} />
              </span>
              <span className="nav-ws-meta">
                <span className="nav-ws-name">{project.name}</span>
                <span className="nav-ws-id mono">{project.id}</span>
              </span>
              <span className="nav-ws-type" style={{ color: inSub ? ptC.c : ptM.c, background: inSub ? ptC.bg : ptM.bg }}>
                {inSub ? '执行型' : '规划型'}
              </span>
            </div>
          }
          {!collapsed && (() => {
            // 项目工作区按「当前项目所属项目集」解析当前人的身份（项目集负责人/主创/共创/非成员）——
            // 同一个人在不同项目集里身份不同，进入不同项目看到的身份也不同（跨身份的工作区体现）。
            // pf 优先取 project.pf；缺失则用 window.PROJECTS 按 pid 回退查项目集（兼容 pid 格式差异）。
            let pf = project.pf;
            if (!pf && window.PROJECTS) { const hit = window.PROJECTS.find(p => p.pid === project.id || p.pid === project.pid); if (hit) pf = hit.portfolio; }
            const myRole = window.roleInPortfolio ? window.roleInPortfolio(window.CURRENT_USER_ID, pf) : null;
            const cuName = (window.currentUser && window.currentUser().name) || '你';
            const rm = myRole && window.ROLE_META ? window.ROLE_META[myRole] : null;
            return (
              <div className="nav-ws-role" data-r={myRole || 'none'}>
                <Icon name={rm ? rm.icon : 'eye'} size={13} color={rm ? rm.c : 'var(--text-400)'} />
                {myRole
                  ? <span><b>{cuName}</b> · {rm ? rm.label : myRole}</span>
                  : <span><b>{cuName}</b> · 非本集成员</span>}
              </div>
            );
          })()}
          {nav.map((sec) =>
          <div className={`nav-sec${sec.locked ? ' nav-sec-locked' : ''}`} key={sec.group}>
              {!collapsed && <div className="nav-sec-title t-label-caps">{sec.group}</div>}
              {sec.items.map((it) => renderItem(it, !!sec.locked))}
            </div>
          )}
        </div>
      </nav>);
  }

  // 个人工作台：每个用户自己的层（导航集为 NAV_PERSONAL），结构同战略层
  if (mode === 'personal') {
    return (
      <nav className={`sidebar${collapsed ? ' collapsed' : ''}`}>
        <div className="nav-scroll">
          {NAV_PERSONAL.map((sec) =>
          <div className="nav-sec" key={sec.group}>
              {!collapsed && <div className="nav-sec-title t-label-caps">{sec.group}</div>}
              {/* renderItem 第二参是 disabled —— 不能直接 .map(renderItem)，index 会被当禁用位 */}
              {sec.items.map((it) => renderItem(it))}
            </div>
          )}
        </div>
      </nav>);
  }

  // 战略工作台：蒸馏 / 转换 / 日更（独立层，导航集为 NAV_STRATEGY）
  if (mode === 'strategy') {
    return (
      <nav className={`sidebar${collapsed ? ' collapsed' : ''}`}>
        <div className="nav-scroll">
          {NAV_STRATEGY.map((sec) =>
          <div className="nav-sec" key={sec.group}>
              {!collapsed && <div className="nav-sec-title t-label-caps">{sec.group}</div>}
              {sec.items.map((it) => renderItem(it, false))}
            </div>
          )}
        </div>
      </nav>);
  }

  // 管理工作台：全局视图 + 治理 + 设计系统
  return (
    <nav className={`sidebar${collapsed ? ' collapsed' : ''}`}>
      <div className="nav-scroll">
        {NAV_PORTFOLIO.map((sec) =>
        <div className="nav-sec" key={sec.group}>
            {!collapsed && <div className="nav-sec-title t-label-caps">{sec.group}</div>}
            {sec.items.map((it) => renderItem(it, false))}
          </div>
        )}
      </div>
    </nav>);

}

/* ---------- 提醒中心 NotifBell（铃铛 · 当前指引）----------
   全站复用：总入口右上角 + 管理页顶栏统一这套逻辑。
   · 红点 + 数字角标（>99 显示 99+）；hover 展开。
   · 主-从弹窗：左列消息（简介=类型·模块，正文过长截断）；点某条 → 右侧扩展详情窗。
   · 状态：未读 / 已阅；读完某条详情即标记该条已阅，对应红点/数字自动递减。
   依赖 window.getNotifs / notifUnread / markNotifRead / markNotifsRead / NOTIF_TYPE（pages_opinion_data.jsx）。 */
function NotifDot() {
  const [, setTick] = React.useState(0);
  React.useEffect(() => { const h = () => setTick(t => t + 1); window.addEventListener('opn-notif', h); return () => window.removeEventListener('opn-notif', h); }, []);
  const unread = window.notifUnread ? window.notifUnread() : 0;
  if (!unread) return null;
  return <span className="acct-dot mono">{unread > 99 ? '99+' : unread}</span>;
}

/* ============================================================
   AcctMenu — 全站唯一的账户下拉（官网 Portal 与各工作台 TopBar 共用）。
   为什么必须共用：头像菜单是「个人」的入口，无论从哪个页面点开，
   看到的身份、消息、可去的工作台都应完全一致 —— 两套实现必然漂移。
   props：onClose 收起；mode 当前层（在哪层就不再显示该层入口）；
         onGoWorkbench / onGoStrategy 跳转回调（调用方各自实现路由）。
   闸门：个人工作台无闸（每个用户都有）；管理 / 战略工作台按权限显示。
   ============================================================ */
function AcctMenu({ onClose, mode, onGoWorkbench, onGoStrategy }) {
  const CU = window.currentUser ? currentUser() : { name: '·', identities: [] };
  const ROLE_META = window.ROLE_META || {};
  const canWorkbench = (CU.identities || []).some((i) => i.role === 'admin' || i.role === 'owner');
  const topRM = ROLE_META[(CU.identities[0] || {}).role];
  const goMe = () => { onClose && onClose(); window.__crumbNav && window.__crumbNav('me-home'); };
  return (
    <div className="tb-acct-menu" role="menu">
      <div className="tb-acct-head">
        <span className="tb-acct-ava">{(CU.name || '·')[0]}</span>
        <span className="tb-acct-id">
          <span className="tb-acct-name">{CU.name}</span>
          <span className="tb-acct-role">{topRM
            ? <><Icon name={topRM.icon} size={12} color={topRM.c} />{topRM.label}</>
            : <><Icon name="id-card" size={12} color="var(--text-500)" />项目成员</>}</span>
        </span>
      </div>
      <AcctMessages />
      {/* 个人工作台：每个系统用户都有（无准入闸门）。我提出的需求 / 我承接的单据 /
          通知与消息都自动流转到这里统一处理 —— 不必逐个项目去看。 */}
      {mode !== 'personal' && (
        <div className="tb-acct-group">
          <button className="tb-acct-item tb-acct-wb" role="menuitem" title="进入个人工作台" onClick={goMe}>
            <Icon name="circle-user-round" size={16} color="var(--blue-primary)" />
            <span className="tb-acct-item-main"><span className="tb-acct-item-t">个人工作台</span></span>
            <Icon name="arrow-right" size={15} color="var(--text-400)" />
          </button>
        </div>
      )}
      {/* 管理 / 战略工作台入口：仅对有准入权限者显示；已在该层则不重复出现。 */}
      {canWorkbench && mode !== 'workbench' && (
        <div className="tb-acct-group">
          <button className="tb-acct-item tb-acct-wb" role="menuitem" title="进入管理工作台" onClick={() => { onClose && onClose(); onGoWorkbench && onGoWorkbench(); }}>
            <Icon name="layout-dashboard" size={16} color="var(--blue-primary)" />
            <span className="tb-acct-item-main"><span className="tb-acct-item-t">管理工作台</span></span>
            <Icon name="arrow-right" size={15} color="var(--text-400)" />
          </button>
        </div>
      )}
      {canWorkbench && mode !== 'strategy' && (
        <div className="tb-acct-group">
          <button className="tb-acct-item tb-acct-wb" role="menuitem" title="进入战略工作台" onClick={() => { onClose && onClose(); onGoStrategy && onGoStrategy(); }}>
            <Icon name="compass" size={16} color="var(--blue-primary)" />
            <span className="tb-acct-item-main"><span className="tb-acct-item-t">战略工作台</span></span>
            <Icon name="arrow-right" size={15} color="var(--text-400)" />
          </button>
        </div>
      )}
      {/* 「我的身份 / 我的角色」块已随线上平台删除：身份来自 UC 登录态、权限由后端返回，
          头像卡首行已显示当前身份，菜单里不再单列。 */}
      <div className="tb-acct-group">
        <button className="tb-acct-item" role="menuitem" title="退出登录（演示）">
          <Icon name="log-out" size={15} color="var(--text-500)" />
          <span>退出登录</span>
        </button>
      </div>
    </div>
  );
}

/* AcctMessages — 个人消息中心，嵌在「用户头像」下拉里（消息属于用户个人，不在全平台单列）。
   列表显简介（类型·模块 + 截断正文），点某条 → 同处内联展开详情；读完即已阅、未读递减、头像红点自动消失。
   这里只是快捷弹层；全量台账在个人工作台「通知与消息」（me-inbox），底部有直达入口。 */
function AcctMessages({ onNavigate }) {
  const [sel, setSel] = React.useState(null);
  const [, setTick] = React.useState(0);
  const goInbox = () => { window.__crumbNav && window.__crumbNav('me-inbox'); };
  React.useEffect(() => { const h = () => setTick(t => t + 1); window.addEventListener('opn-notif', h); return () => window.removeEventListener('opn-notif', h); }, []);
  React.useEffect(() => { refreshIcons(); });
  const notifs = window.getNotifs ? window.getNotifs() : [];
  const unread = window.notifUnread ? window.notifUnread() : 0;
  const NTYPE = window.NOTIF_TYPE || {};
  const openDetail = (n) => { setSel(n.id); if (!n.read && window.markNotifRead) window.markNotifRead(n.id); };
  const selN = notifs.find(n => n.id === sel) || null;
  const [showAll, setShowAll] = React.useState(false);
  const [vis, setVis] = React.useState(8);   // 懒加载：当前渲染条数
  const onListScroll = (e) => { const el = e.currentTarget; if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) setVis(v => Math.min(v + 8, notifs.length)); };
  return (
    <div className="acct-msg">
      {!selN ? (
        <>
          <div className="acct-msg-head">
            <span className="t">{showAll && <button className="acct-msg-allback" onClick={() => setShowAll(false)} title="返回"><Icon name="arrow-left" size={12} color="var(--text-500)" /></button>}<Icon name="bell" size={13} color="var(--blue-primary)" />{showAll ? `全部消息 · ${notifs.length}` : '我的消息'}{!showAll && unread > 0 && <span className="acct-msg-n mono">{unread > 99 ? '99+' : unread}</span>}</span>
            {unread > 0 && <button className="acct-msg-read" onClick={() => window.markNotifsRead && window.markNotifsRead()}>全部已读</button>}
          </div>
          {notifs.length === 0 ? <div className="acct-msg-empty">暂无消息</div> : (
            <>
              <div className={`acct-msg-list${showAll ? ' all' : ''}`} onScroll={showAll ? onListScroll : undefined}>
                {(showAll ? notifs.slice(0, vis) : notifs.slice(0, 3)).map(n => { const nt = NTYPE[n.type] || {}; return (
                  <button className="acct-msg-row" key={n.id} data-unread={!n.read} onClick={() => openDetail(n)}>
                    <span className="acct-msg-ico" style={{ background: nt.bg }}><Icon name={nt.icon || 'bell'} size={12} color={nt.c} /></span>
                    <div className="acct-msg-main"><div className="acct-msg-t">{nt.label}<span className="acct-msg-mod"> · {n.module}</span></div><div className="acct-msg-x">{n.text}</div></div>
                    {!n.read && <span className="acct-msg-udot" />}
                  </button>
                ); })}
                {showAll && vis < notifs.length && <div className="acct-msg-loading"><span className="acct-msg-spin" />加载更多…</div>}
              </div>
              {!showAll && notifs.length > 3 && (
                <button className="acct-msg-more" onClick={() => { setShowAll(true); setVis(8); }}>查看全部 {notifs.length} 条消息<Icon name="chevron-down" size={13} color="var(--blue-primary)" /></button>
              )}
            </>
          )}
        </>
      ) : (() => { const nt = NTYPE[selN.type] || {}; return (
        <div className="acct-msg-detail">
          <button className="acct-msg-back" onClick={() => setSel(null)}><Icon name="arrow-left" size={13} color="var(--text-500)" />返回消息</button>
          <div className="acct-msg-detail-h">
            <span className="acct-msg-ico" style={{ background: nt.bg }}><Icon name={nt.icon || 'bell'} size={13} color={nt.c} /></span>
            <div className="acct-msg-detail-id"><div className="acct-msg-t">{nt.label}</div><div className="acct-msg-mod">{selN.module}</div></div>
            <span className="acct-msg-readtag"><Icon name="check" size={10} color="var(--success)" />已阅</span>
          </div>
          <div className="acct-msg-detail-body">{selN.text}</div>
          <div className="acct-msg-detail-meta"><Icon name="clock" size={11} color="var(--text-400)" /><span className="mono">{selN.when}</span> · 致 {selN.to}</div>
          {/* 待介入类消息带 nav 跳转：直达介入工作台等处置入口（消息 → 工作台闭环） */}
          {selN.nav && (
            <button className="acct-msg-go" onClick={() => { setSel(null); if (window.__msgNav) window.__msgNav(selN.nav); else if (onNavigate) onNavigate(selN.nav.route); }}>
              <Icon name="arrow-right" size={13} color="var(--blue-primary)" />{selN.nav.label}
            </button>
          )}
        </div>
      ); })()}
    </div>
  );
}

/* ---------- 顶栏 TopBar ----------
   作用：顶部全局栏。包含：导航收起按钮、品牌（点回总入口）、返回总入口、
         搜索入口（开 ⌘K）、AI 状态灯、今日算力花费、通知、角色、头像。
   关键交互：
     · wsOpen/wsQ：项目切换下拉的开关与搜索词（wsResults 实时过滤 PROJECTS）。
     · 「今日算力」按钮：先写 window.__cbRange='today'，再调 __crumbNav('cost-board')
        —— 跳转到算力总看板并默认定位到「今日」区间。
     · onOpenAI 带 e.stopPropagation()（在 app.jsx 传入），避免被「点空白关闭」逻辑误伤。
   props：mode 区分是否项目内；aiBusy 控制 AI 灯闪动；onGoPortal/onGoWorkbench/onEnterProject 各级跳转。 */
function TopBar({ collapsed, onToggleNav, mode, onGoPortal, onGoWorkbench, onGoStrategy, onEnterProject, onOpenSearch, aiBusy, onOpenAI, project = SAMPLE_PROJECT }) {
  const [wsOpen, setWsOpen] = React.useState(false);
  const [wsQ, setWsQ] = React.useState('');
  const [acctOpen, setAcctOpen] = React.useState(false);   // 账户下拉（hover 控制）
  const acctHideTimer = React.useRef(null);                // 离开延迟收起，避免移到浮层时闪烁
  const openAcct = () => { clearTimeout(acctHideTimer.current); setAcctOpen(true); };
  const closeAcct = () => { acctHideTimer.current = setTimeout(() => setAcctOpen(false), 120); };
  // 当前登录用户（来自统一身份源）。一人可「同时持有」多个身份——身份是“拥有”的，不是“切换”的：
  // 进入某个项目集即自动以你在该集的身份工作（见 Sidebar 工作区角色徽章），无需也不提供手动切换。
  const CU = (window.currentUser && window.currentUser()) || { name: '管理员', identities: [{ role: 'admin', pf: null }] };
  // 角色元数据统一取自 pages_team_data.jsx 的全局 ROLE_META（owner/lead/co/admin/viewer），避免各页漂移。
  const ROLE_META = window.ROLE_META || {
    admin:  { label: '管理者',       icon: 'shield-check', c: 'var(--blue-primary)' },
    owner:  { label: '项目集负责人', icon: 'crown',        c: '#7C3AED' },
    lead:   { label: '主创',         icon: 'pen-tool',     c: 'var(--blue-primary)' },
    co:     { label: '共创',         icon: 'users-round',  c: 'var(--success)' },
    viewer: { label: '查看者',       icon: 'eye',          c: 'var(--text-500)' },
  };
  // 身份标签：主创带其负责的母项目名；其余项目集级身份带项目集名；平台级身份无后缀。
  const idLabel = (idn) => {
    const base = (ROLE_META[idn.role] || { label: idn.role }).label;
    if (idn.role === 'lead' && idn.parent && window.projName) return base + ' · ' + window.projName(idn.parent);
    return base + (idn.pf ? ' · ' + (((window.PF_NAME || {})[idn.pf]) || idn.pf) : '');
  };
  // 平台级身份（admin/viewer，pf=null）全域生效；项目集身份按进入的项目集自动生效。
  const platformId = CU.identities.find(i => !i.pf) || null;
  // 顶栏副标题 = 当前人的「最高身份」（平台级优先，否则项目集级按 负责人>主创>共创 取最高）——
  // 用真实身份而非职位头衔，避免与下方身份清单不一致。
  const ROLE_RANK = { admin: 5, owner: 4, lead: 3, co: 2, viewer: 1 };
  const topId = platformId || [...CU.identities].sort((a, b) => (ROLE_RANK[b.role] || 0) - (ROLE_RANK[a.role] || 0))[0] || null;
  const topRM = topId ? ROLE_META[topId.role] : null;
  // 管理工作台准入：持有「平台管理者」或任一「项目集负责人」身份者可进入；否则无此入口。
  const canWorkbench = CU.identities.some(i => i.role === 'admin' || i.role === 'owner');
  const inProject = mode === 'project';
  React.useEffect(() => {if (!wsOpen) setWsQ('');}, [wsOpen]);
  const wsResults = React.useMemo(() => {
    const q = wsQ.trim().toLowerCase();
    const list = q ? PROJECTS.filter((p) => p.name.toLowerCase().includes(q) || p.pid.toLowerCase().includes(q)) : PROJECTS;
    return list.slice(0, 6);
  }, [wsQ]);
  return (
    <header className="topbar">
      <button className="icon-btn" onClick={onToggleNav} title="收起 / 展开导航" aria-label="切换导航">
        <Icon name={collapsed ? 'panel-left-open' : 'panel-left-close'} size={20} color="var(--text-500)" />
      </button>

      <div className="brand" onClick={onGoPortal} style={{ cursor: 'pointer' }} title="返回总入口">
        <span className="brand-mark"><Icon name="orbit" size={18} color="#fff" /></span>
        <span className="brand-name">AI 项目官网</span>
      </div>

      <button className="tb-home" onClick={onGoPortal} title="返回总览入口">
        <Icon name="arrow-left" size={15} color="var(--text-500)" />
        <span>返回总入口</span>
      </button>

      <button className="search-entry" onClick={onOpenSearch}>
        <Icon name="search" size={15} color="var(--text-400)" sw={2} className="search-entry-ic" />
        <span>搜索项目、目标节点、事务…</span>
      </button>

      <div className="topbar-right">
        <button className={`ai-light${aiBusy ? ' busy' : ''}`} onClick={onOpenAI} title="AI 状态">
          <span className="ai-dot" />
          {aiBusy && <span className="ai-ring" />}
          <span className="ai-text">{aiBusy ? 'AI 工作中' : 'AI 空闲'}</span>
        </button>

        <button className="cost-overview" title="今日算力花费 · 进入算力总看板" onClick={() => { window.__cbRange = 'today'; window.__crumbNav && window.__crumbNav('cost-board'); }}>
          <Icon name="gauge" size={16} color="var(--text-500)" />
          <span className="mono">¥<CountUp value={48210} /></span>
          <span className="t-micro" style={{ color: 'var(--text-400)' }}>今日</span>
        </button>

        <div className="tb-acct" onMouseEnter={openAcct} onMouseLeave={closeAcct}>
          <button
            className={`avatar${acctOpen ? ' open' : ''}`}
            title="账户 · 身份 · 消息"
            aria-haspopup="menu"
            aria-expanded={acctOpen}
            onClick={() => setAcctOpen(o => !o)}
          >{(CU.name || '·')[0]}<NotifDot /></button>

          {acctOpen && <AcctMenu onClose={() => setAcctOpen(false)} mode={mode} onGoWorkbench={onGoWorkbench} onGoStrategy={onGoStrategy} />}
        </div>
      </div>
    </header>);

}

/* ---------- 面包屑 Breadcrumb ----------
   作用：页顶「你在哪里」路径，除最后一级外每级可点跳回。
   实现逻辑：CRUMB_ROUTE 是「面包屑文字 → 路由 id」的反查表（同一 id 可有多个别名）。
     crumbRoute() 决定每一级点击去哪：mono（项目编号）或其后跟编号的项目名 → 项目主页；
     其余查 CRUMB_ROUTE。点击通过 window.__crumbNav(route) 发起（见 app.jsx）。 */
const CRUMB_ROUTE = {
  [WB_ROOT_LABEL]: 'home', '项目管理工作台': 'home', /* 旧 key 仅作兼容别名：历史 label 仍可点回 home */
  '项目总览': 'home', '项目列表': 'projects', '全部项目': 'projects',
  '战略意图识别': 'strategy', '管理者意图': 'mgr-intent', '管理者意图录入': 'mgr-intent',
  '个人工作台': 'me-home', '我的总览': 'me-home', '我提出的需求': 'me-reqs', '我承接的单据': 'me-claims', '通知与消息': 'me-inbox',
  '项目备选池': 'pool', '自动立项': 'charter', '介入工作台': 'awaiting', '结项审批': 'closure', '算力总看板': 'cost-board', '发布履历': 'releases', '发布更新履历': 'releases',
  'AI 员工': 'ai-staff', 'Skill 维护工作台': 'ai-staff', '价值观对齐': 'align', '知识库': 'knowledge', '经验资产库': 'knowledge', '规则治理': 'knowledge', '规则与留痕': 'knowledge', '留痕': 'trace', '发布履历维护': 'releases-admin', '项目集管理': 'portfolios', '权限': 'perm',
  /* 战略工作台（独立 mode='strategy' 层）：根「战略工作台」回落默认蒸馏工作台；四模块各自回各页。 */
  '战略工作台': 'strategy-distill', '会议纪要库': 'strategy-minutes', '蒸馏工作台': 'strategy-distill', '转换工作台': 'strategy-convert', '日更与版本': 'strategy-daily',
  '项目主页': 'p-home', '目标树': 'p-tree', '目标书': 'p-tree', '目标树 / 目标书': 'p-tree',
  '记忆库': 'p-memory', '项目记忆库': 'p-memory',
  '执行事务': 'p-task', '执行事务池': 'p-task', '事务看板': 'p-task', '事务池': 'p-task', '共创接单台': 'p-task', '共创接单': 'p-task', '验收与闭环': 'p-accept', '逐级验收报告': 'p-accept',
  '风险事件': 'p-risk', '结项': 'closure', '结项审核': 'closure', '结项审批': 'closure', '项目费用看板': 'p-cost',
};
function crumbRoute(item, i, items) {
  if (item.route) return item.route;
  if (item.mono) return 'p-home';                          // 项目编号 → 项目主页
  if (items[i + 1] && items[i + 1].mono) return 'p-home';  // 项目名（其后紧跟编号）→ 项目主页
  return CRUMB_ROUTE[item.label] || null;
}
/* ---------- 面包屑 Breadcrumb（DS-10：项目层自动升为三级） ----------
   项目模式下，App 把 scope 推导的「项目集 > 母[规划型] > (子)」前缀挂在 window.__scopeCrumbs，
   本组件自动拼接：若页面传入的第一级正是当前项目名（window.__scopeProjName），则以前缀替换之，
   得到「项目集 > 母 > 子 > 页」。工作台页（__scopeCrumbs 为空）与自带三级的页保持原样。
   每一级可携 route（走 __crumbNav）或 onClick（scope 回跳）或 tag（规划型徽章）。 */
function Breadcrumb({ items }) {
  const prefix = window.__scopeCrumbs;
  let list = items;
  if (prefix && prefix.length && items[0] && items[0].label === window.__scopeProjName) {
    list = [...prefix, ...items.slice(1)];
  }
  return (
    <div className="crumb">
      {list.map((it, i) => {
        const last = i === list.length - 1;
        const route = last ? null : (it.route || crumbRoute(it, i, list));
        const clickable = !last && (it.onClick || route);
        const inner = (
          <>
            {it.mono ? <span className="mono">{it.label}</span> : it.label}
            {it.tag && <span className="crumb-tag" style={{ color: it.tagC || 'var(--blue-primary)', background: it.tagBg || 'var(--blue-tint)' }}>{it.tag}</span>}
          </>);
        return (
          <React.Fragment key={i}>
            {i > 0 && <Icon name="chevron-right" size={14} color="var(--text-400)" />}
            {clickable
              ? <button type="button" className="crumb-item is-link" onClick={() => { if (it.onClick) it.onClick(); else window.__crumbNav && window.__crumbNav(route); }}>{inner}</button>
              : <span className={`crumb-item${last ? ' cur' : ''}`}>{inner}</span>}
          </React.Fragment>
        );
      })}
    </div>);

}

/* ---------- ⌘K 命令面板 CommandPalette ----------
   作用：全局搜索 / 命令面板（顶栏搜索入口或 ⌘K 唤起）。
   UI 状态机：由父级 open 控制；open 变 true 时清空输入并 30ms 后自动聚焦输入框；
     Esc 键或点遮罩关闭。输入 q 后实时过滤 SEARCH_DATA 并按 cat 分组。
   数据来源：SEARCH_DATA 为 mock 搜索索引，真实开发需接后端搜索接口。 */
const SEARCH_DATA = [
{ cat: '项目', icon: 'box', label: '智能履约调度中台', sub: `PRJ-2026-0137 · ${WB_ROOT_LABEL} › 项目`, mono: 'PRJ-2026-0137' },
{ cat: '项目', icon: 'box', label: '客服知识中枢重构', sub: `PRJ-2026-0129 · ${WB_ROOT_LABEL} › 项目`, mono: 'PRJ-2026-0129' },
{ cat: '目标节点', icon: 'milestone', label: '阶段目标：履约时效 < 4h', sub: 'PRJ-2026-0137 › 目标树 › 阶段目标' },
{ cat: '事务', icon: 'square-check-big', label: '接入区域运力实时数据源', sub: 'PRJ-2026-0137 › 执行事务' },
{ cat: '留痕', icon: 'history', label: '大额成本审批 · ¥182,000', sub: 'PRJ-2026-0129 › 留痕' },
{ cat: 'AI 员工', icon: 'bot', label: '目标拆解 Agent · 调度域', sub: 'AI 员工平台 6699.com' }];

function CommandPalette({ open, onClose }) {
  const [q, setQ] = React.useState('');
  const inputRef = React.useRef(null);
  React.useEffect(() => {if (open) {setQ('');setTimeout(() => inputRef.current && inputRef.current.focus(), 30);}}, [open]);
  React.useEffect(() => {
    const h = (e) => {if (e.key === 'Escape' && open) onClose();};
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  const filtered = q ? SEARCH_DATA.filter((d) => (d.label + d.sub).toLowerCase().includes(q.toLowerCase())) : SEARCH_DATA;
  const cats = [...new Set(filtered.map((d) => d.cat))];
  return (
    <div className="cmd-overlay" onClick={onClose}>
      <div className="cmd-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="全局搜索">
        <div className="cmd-input">
          <Icon name="search" size={18} color="var(--text-400)" />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索项目（以 ID 落位）、目标节点、事务、留痕、AI 员工…  输入 > 触发命令" />
          <kbd className="mono">Esc</kbd>
        </div>
        <div className="cmd-body">
          {!q && <div className="cmd-hint t-micro">最近访问</div>}
          {filtered.length === 0 && <div className="cmd-empty t-caption">无匹配结果，换个关键词或项目 ID 试试。</div>}
          {cats.map((cat) =>
          <div key={cat} className="cmd-group">
              <div className="cmd-cat t-label-caps">{cat}</div>
              {filtered.filter((d) => d.cat === cat).map((d, i) =>
            <button key={i} className="cmd-row" onClick={onClose}>
                  <Icon name={d.icon} size={18} color="var(--text-500)" />
                  <div className="cmd-row-main">
                    <span className="cmd-row-label">{d.label}</span>
                    <span className="cmd-row-sub t-micro">{d.sub}</span>
                  </div>
                  <Icon name="corner-down-left" size={14} color="var(--text-400)" />
                </button>
            )}
            </div>
          )}
        </div>
        <div className="cmd-foot t-micro">
          <span><kbd className="mono">↑↓</kbd> 选择</span>
          <span><kbd className="mono">↵</kbd> 打开</span>
          <span><kbd className="mono">&gt;</kbd> 命令</span>
        </div>
      </div>
    </div>);

}

/* ---------- AI 工作流弹层 AIWorkflow ----------
   作用：点顶栏 AI 状态灯后弹出的浮层，列出当前所有 AI 任务及进度。
   数据来源：AI_TASKS 为 mock 初始任务；tasks 由 app.jsx 传入（与顶栏灯共享同一状态）。
     每项：{ proj 项目ID, label 任务名, step 进度文案, state 'run'|'done' }。
   state='run' 时图标转圈（spin），'done' 时变绿勾。全部完成 → 底部文案变为「已回空闲」。 */
const AI_TASKS = [
{ proj: 'PRJ-2026-0137', label: '拆解阶段目标', step: '第 3/5 步', state: 'run' },
{ proj: 'PRJ-2026-0129', label: '逐环审核 · 展示环', step: '审核中', state: 'run' },
{ proj: 'PRJ-2026-0151', label: '生成验收结论', step: '即将完成', state: 'run' },
{ proj: 'PRJ-2026-0118', label: '目标对齐校验', step: '已完成', state: 'done' }];

function AIWorkflow({ open, onClose, tasks = AI_TASKS }) {
  if (!open) return null;
  const running = tasks.filter((t) => t.state === 'run').length;
  return (
    <div className="ai-pop" onClick={(e) => e.stopPropagation()}>
      <div className="ai-pop-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Icon name="sparkles" size={18} color="var(--ai)" />
          <span className="t-h3">AI 工作流</span>
        </div>
        <span className="pill" style={{ background: running ? 'var(--ai-soft)' : 'var(--success-soft, #E8F5EC)', color: running ? 'var(--ai)' : 'var(--success)' }}>
          <span className="dot" style={{ background: running ? 'var(--ai)' : 'var(--success)' }} />{running ? `${running} 项进行中` : '全部完成'}
        </span>
      </div>
      <div className="ai-pop-list">
        {tasks.map((t, i) =>
        <div className="ai-task" key={i}>
            <span className={`ai-task-ico ${t.state}`}>
              <Icon name={t.state === 'done' ? 'circle-check' : 'loader-2'} size={16} color={t.state === 'done' ? 'var(--success)' : 'var(--ai)'} className={t.state === 'run' ? 'spin' : ''} />
            </span>
            <div className="ai-task-main">
              <span className="ai-task-label">{t.label}</span>
              <span className="mono ai-task-proj">{t.proj}</span>
            </div>
            <span className="ai-task-step t-micro" style={{ color: t.state === 'done' ? 'var(--success)' : 'var(--ai)' }}>{t.step}</span>
          </div>
        )}
      </div>
      <div className="ai-pop-foot">
        <span className="t-micro">{running ? '长任务可转入后台，完成后顶栏状态灯变绿提醒。' : '当前没有进行中的 AI 任务，顶栏状态灯已回到空闲。'}</span>
      </div>
    </div>);

}

Object.assign(window, { NAV_PERSONAL, AcctMenu, Sidebar, TopBar, NotifDot, AcctMessages, Breadcrumb, CommandPalette, AIWorkflow, AI_TASKS, SAMPLE_PROJECT, NAV_PORTFOLIO, NAV_STRATEGY, NAV_PROJECT_MOTHER, NAV_PROJECT_CHILD, navForScope });