/* ============================================================
   主应用 / 路由总控 — app.jsx
   ------------------------------------------------------------
   作用：整个原型的根组件与「路由器」。所有页面都是在这里根据 route 状态
         切换渲染的——本项目是单页原型，没有真正的 URL 路由，「跳转」=改 route 状态。

   三个层级（mode），互为独立的整体：
     · portal    — 总入口官网（全屏，无侧边导航）
     · workbench — 管理工作台（全局视角：总览/立项/治理等）
     · project   — 项目专属工作区（进入单个项目后的独立空间，导航以项目为中心）
     路由前缀 'p-' = 项目内页面（见 PROJECT_ROUTES）。

   数据来源：顶层用到的 SAMPLE_PROJECT / AI_TASKS / NAV_* 都在 shell.jsx 里定义（mock 数据）。
   ============================================================ */

function App() {
  // ---- 全局 UI 状态 ----
  const [route, setRoute] = React.useState('home');        // 当前页面 id（见下方 page 分发）
  const [collapsed, setCollapsed] = React.useState(false); // 侧边导航是否收起
  const [mode, setMode] = React.useState('portal');        // 层级：'portal' | 'workbench' | 'project'
  const [project, setProject] = React.useState(DS10_MOTHER); // 当前进入的项目（默认 = DS-10 规划型母项目）
  // ---- DS-10 三层路由：ScopeContext + 母项目缓存 ----
  const [scope, setScope] = React.useState(scopeOfProject(DS10_MOTHER)); // { portfolioId, motherPid, subPid? }
  const [motherProject, setMotherProject] = React.useState(DS10_MOTHER);  // 母项目实体（面包屑回母 / 身份卡用）
  const [cmdOpen, setCmdOpen] = React.useState(false);     // ⌘K 命令面板开关
  const [aiOpen, setAiOpen] = React.useState(false);       // 顶栏 AI 工作流弹层开关
  const [aiTasks, setAiTasks] = React.useState(AI_TASKS);  // AI 任务列表（顶栏状态灯与弹层共用同一数据源）
  const aiBusy = aiTasks.some(t => t.state === 'run');     // 派生状态：只要有任务在跑，顶栏灯亮为「忙」
  const [fadeKey, setFadeKey] = React.useState(0);         // 页面切换动画 key：改它会让 <main> 重挂载触发淡入

  // AI 状态生命周期（纯演示）：挂载后给每个「进行中」任务排一个定时器，错峰逐个置为完成。
  // 顶栏灯与弹层共享同一 aiTasks，全部完成后 aiBusy 自然变 false，灯回到「空闲」。
  // ⚠ 真实开发：这里的 setTimeout 需替换为后端任务状态轮询 / WebSocket 推送。
  React.useEffect(() => {
    const timers = [];
    aiTasks.forEach((t, i) => {
      if (t.state !== 'run') return;
      timers.push(setTimeout(() => {
        setAiTasks(prev => prev.map((p, j) => j === i ? { ...p, state: 'done', step: '已完成' } : p));
      }, 4000 + i * 3500));   // 错峰完成，造成「逐个完成」的观感
    });
    return () => timers.forEach(clearTimeout);   // 卸载时清理所有定时器
  }, []);
  const [focusNode, setFocusNode] = React.useState('phase-a1');  // 「当前聚焦的目标节点」id，跨页传递（复盘/卡片处置页用）

  // ⌘K / Ctrl+K 全局快捷键：切换命令面板。preventDefault 阻止浏览器默认行为。
  React.useEffect(() => {
    const h = e => {
      // e.key 可能为 undefined（宿主/扩展转发的合成键盘事件只带 keyCode）——先兜底为空串，避免 toLowerCase 崩溃
      if ((e.metaKey || e.ctrlKey) && (e.key || '').toLowerCase() === 'k') { e.preventDefault(); setCmdOpen(o => !o); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  // 点击页面任意空白处关闭 AI 弹层（开层时才挂监听）。
  // 配合顶栏按钮里的 e.stopPropagation()，避免「点按钮打开」同一事件又被此处关闭。
  React.useEffect(() => {
    if (!aiOpen) return;
    const h = () => setAiOpen(false);
    window.addEventListener('click', h);
    return () => window.removeEventListener('click', h);
  }, [aiOpen]);

  React.useEffect(() => { refreshIcons(); });   // 每次渲染后补一次图标扫描（新增的 <Icon> 生效）

  // navigate — 最常用的页内跳转入口，传给每个页面的 onNavigate。
  // payload.nodeId 可携带「要聚焦哪个目标节点」，用于「点某节点 → 跳复盘/卡片处置页」的跨页传参。
  const navigate = (id, payload) => {
    if (payload && payload.nodeId) setFocusNode(payload.nodeId);
    setRoute(id);
  };

  // 面包屑导航：点面包屑任一层级回到对应界面。与 navigate 不同点：它会根据目标路由
  // 是否在 PROJECT_ROUTES 里，自动切换 mode（项目内页 → project；其余 → workbench）。
  const PROJECT_ROUTES = ['p-home', 'p-tree', 'p-funnel', 'p-memory', 'p-intervene', 'p-task', 'p-claim', 'p-accept', 'p-risk', 'p-cost', 'p-review', 'p-kapian'];
  // 战略工作台路由集（独立 mode='strategy'）：面包屑 / 路由分发据此判定层级。
  const STRATEGY_ROUTES = ['strategy-minutes', 'strategy-distill', 'strategy-convert', 'strategy-daily'];
  // 个人工作台路由集（独立 mode='personal'）：每个用户自己的层。
  const PERSONAL_ROUTES = ['me-home', 'me-reqs', 'me-claims', 'me-inbox'];
  const crumbNavigate = (id) => {
    setMode(PROJECT_ROUTES.includes(id) ? 'project' : STRATEGY_ROUTES.includes(id) ? 'strategy' : PERSONAL_ROUTES.includes(id) ? 'personal' : 'workbench');
    setFadeKey(k => k + 1);     // 触发页面淡入
    setRoute(id);
    setAiOpen(false);
  };
  // 把 crumbNavigate 挂到 window.__crumbNav：让「不持有 onNavigate 的深层组件」（如
  // shell.jsx 里的面包屑、顶栏算力按钮）也能发起跳转，免去层层透传 props。
  React.useEffect(() => { window.__crumbNav = crumbNavigate; window.__drillToSub = drillToSub;
    // 消息中心跳转：nav 带 pid（项目内路由）→ 先 enterProject 建立项目上下文，再落到目标页；
    // 不带 pid → 当作工作台级路由走面包屑导航。这样从总入口 / 任意页面点消息都能直达处置现场。
    window.__msgNav = (nav) => {
      if (!nav || !nav.route) return;
      /* 'my-reqs'（旧抽屉别名）与 'me-reqs' 统一落到个人工作台「我提出的需求」页：
         AI 反问提出人的消息全部走这条 —— 个人的事在个人工作台处理，不进任何项目。 */
      if (nav.route === 'my-reqs' || nav.route === 'me-reqs') {
        crumbNavigate('me-reqs');
        if (nav.clarifyId) setTimeout(() => window.__meOpenClarify && window.__meOpenClarify(nav.clarifyId), 80);
        return;
      }
      if (nav.pid) { enterProject({ pid: nav.pid, name: nav.pname || '' }); setRoute(nav.route); }
      else crumbNavigate(nav.route);
      // 需求澄清类消息：带 clarifyId → 落页后由目标页注册的 __rfOpenClarify 打开对应澄清抽屉。
      // 延迟一帧等目标页挂载完成（钩子在其 useEffect 里注册）。
      if (nav.clarifyId) setTimeout(() => window.__rfOpenClarify && window.__rfOpenClarify(nav.clarifyId), 60);
    };
  });
  // 把「当前路由 / 模式 / 项目名」挂到 window：供「异步反馈」入口自动识别用户所在模块与来源。
  React.useEffect(() => { window.__currentRoute = route; window.__currentMode = mode; window.__currentProjName = (project && project.name) || ''; });

  // 三个层级之间的切换：总入口 ↔ 管理工作台 ↔ 项目专属工作区。
  const goPortal = () => { setMode('portal'); setAiOpen(false); };          // 回总入口官网
  const goWorkbench = () => {                                               // 进入/返回管理工作台
    setMode('workbench');
    setFadeKey(k => k + 1);
    if (route.startsWith('p-') || route.startsWith('strategy-') || !route) setRoute('home');   // 若从项目内页/战略层返回，复位到总览
  };
  // 进入/返回战略工作台（与管理工作台同闸）：默认落蒸馏工作台。
  const goStrategy = () => {
    setMode('strategy');
    setFadeKey(k => k + 1);
    if (!STRATEGY_ROUTES.includes(route)) setRoute('strategy-distill');
  };
  const enterProject = (p) => {                                            // 进入某个项目的专属工作区
    // 从总览传入多为 {name, pid}；按 pid 回查项目树补全 parent/pf，推导初始 scope。
    const pid = p && (p.pid || p.id);
    // 兼容两套 id：OB 项目树用 P-XXXX；扁平项目列表用 PRJ-2026-XXXX。
    // 按原 id 或「P- + 末 4 位」双重匹配——同一批项目两套编号不再错位。
    const OB = window.OB_PROJECTS || [];
    const obIdOf = (s) => !s ? s : (String(s).startsWith('P-') ? s : 'P-' + String(s).slice(-4));
    const full = OB.find(x => x.id === pid) || OB.find(x => x.id === obIdOf(pid)) || {};
    const projType = full.parent ? 'child_execution' : 'parent_planning';
    // 命中 OB 则采用其规范 id / 名称 / pf，保证后续 scope / 子树查询一致；未命中保留原始值。
    const proj = { ...p, name: full.name || p.name, id: full.id || pid, pf: full.pf, parent_project_id: full.parent || null, project_type: projType };
    const sc = scopeOfProject(proj);   // { portfolioId, motherPid, subPid? }
    // 记下母项目实体（子项目则回查其母）
    const motherRec = full.parent
      ? ((window.OB_PROJECTS || []).find(x => x.id === full.parent) || DS10_MOTHER)
      : full;
    // 命中 OB → 用对应母项目；未命中（不在树里的项目）→ 以项目自身为母，而非回退默认示例项目。
    setMotherProject(motherRec.id ? { name: motherRec.name, id: motherRec.id, pf: motherRec.pf } : { name: proj.name, id: proj.id, pf: proj.pf });
    setProject(proj);
    setScope(sc);
    setMode('project');
    setFadeKey(k => k + 1);
    setRoute('p-home');   // 进项目默认落在工作台总览（母 → MotherWorkbench；子 → ProjectHome）
  };

  // 下钻：母工作台点某子项目 →（纯函数）注入 subPid → 切子工作台，项目切到子项目。
  const drillToSub = (child) => {
    setScope(s => scopeDrillDown(s, child.id));
    setProject({ ...child, name: child.name, id: child.id });
    setFadeKey(k => k + 1);
    setRoute('p-home');
  };
  // 回母：面包屑点「母项目」级 →（纯函数）清除 subPid → 切回母工作台。
  const popToMother = () => {
    setScope(s => scopePopToMother(s));
    setProject(motherProject);
    setFadeKey(k => k + 1);
    setRoute('p-home');
  };

  // ===== DS-10 三级面包屑前缀（项目集 > 母[规划型] > 子）=====
  // 仅项目模式下构造，挂到 window 供深层 Breadcrumb 自动拼接（见 shell.jsx）。
  const pfName = (window.OB_PF_MAP && scope.portfolioId && window.OB_PF_MAP[scope.portfolioId] && window.OB_PF_MAP[scope.portfolioId].name)
    || (window.DS10_PF && scope.portfolioId === window.DS10_PF.id ? window.DS10_PF.name : '管理工作台');
  if (mode === 'project') {
    const crumbs = [
      { label: pfName, onClick: goWorkbench },
      { label: motherProject.name, tag: '规划型', tagC: 'oklch(0.52 0.15 300)', tagBg: 'oklch(0.966 0.020 300)', onClick: popToMother },
    ];
    if (scope.subPid) crumbs.push({ label: (project && project.name) || scope.subPid, onClick: () => crumbNavigate('p-home') });
    window.__scopeCrumbs = crumbs;
    window.__scopeProjName = scope.subPid ? ((project && project.name) || '') : motherProject.name;
  } else {
    window.__scopeCrumbs = null;
    window.__scopeProjName = null;
  }

  // ===== 路由分发表 =====
  // route 状态 → 页面组件的一串 if/else。这就是全应用的「路由表」：
  //   想知道某个 route id 对应哪个页面组件、传了什么 props，看这里即可。
  //   p-* 开头为项目内页（传 project）；其余为工作台页。未命中走底部 PlaceholderPage 占位。
  let page;
  if (route === 'home') page = <HomePage onNavigate={navigate} onEnterProject={enterProject} />;
  else if (route === 'projects') page = <ProjectsList onEnterProject={enterProject} />;
  else if (route === 'awaiting') page = <AwaitingQueue onNavigate={navigate} />;
  /* 'funnel'（原「待落点需求」）与 'opinion'（原「意见分析池」）两个工作台级路由**已删除**：
     还没落到项目的需求归提出人、由 AI 直接与他把定性做完，不存在一个等人来看的队列。
     两个旧路由保留为别名，落到当前项目的需求池，免得旧跳转断链。 */
  else if (route === 'funnel' || route === 'opinion') page = <ProjectFunnel project={motherProject} onNavigate={navigate} />;
  /* 个人工作台四页（mode='personal'）：每个用户自己的层，见 pages_me.jsx */
  else if (route === 'me-home') page = <MeHome onNavigate={(id, payload) => { crumbNavigate(id); if (payload && payload.clarifyId) setTimeout(() => window.__meOpenClarify && window.__meOpenClarify(payload.clarifyId), 80); }} />;
  else if (route === 'me-reqs') page = <MeReqs onNavigate={navigate} />;
  else if (route === 'me-claims') page = <MeClaims onNavigate={navigate} />;
  else if (route === 'me-inbox') page = <MeInbox onNavigate={navigate} />;
  else if (route === 'strategy') page = <StrategyLayer onNavigate={navigate} />;
  else if (route === 'strategy-minutes') page = <StrategyMinutesPage onNavigate={navigate} />;
  else if (route === 'strategy-distill') page = <StrategyDistillPage onNavigate={navigate} />;
  else if (route === 'strategy-convert') page = <StrategyConvertPage onNavigate={navigate} />;
  else if (route === 'strategy-daily') page = <StrategyDailyPage onNavigate={navigate} />;
  else if (route === 'mgr-intent') page = <ManagerIntent onNavigate={navigate} />;
  else if (route === 'pool') page = <CandidatePool />;
  else if (route === 'charter') page = <Charter />;
  else if (route === 'p-home') page = scope.subPid
    ? <ProjectHome project={project} onNavigate={navigate} />
    : <ProjectHome project={motherProject} isMother={true} onNavigate={navigate} onDrill={drillToSub} />;
  else if (route === 'p-tree') page = scope.subPid
    ? <GoalTreeBook project={project} onNavigate={navigate} />
    : <MotherGoalTree project={motherProject} onNavigate={navigate} onDrill={drillToSub} />;
  /* p-funnel 恒指向**母项目**：需求漏斗池只属于母项目（承接需求是规划动作）。
     子工作台侧栏已不列这一项；即使从旧链接进来，也落到子项目所属的母项目的池。 */
  else if (route === 'p-funnel') page = <ProjectFunnel project={motherProject} onNavigate={navigate} />;
  else if (route === 'p-memory') page = <ProjectMemory project={scope.subPid ? project : motherProject} onNavigate={navigate} />;
  else if (route === 'p-intervene') page = <ProjectIntervene project={project} onNavigate={navigate} />;
  else if (route === 'p-review') page = <LoopReview nodeId={focusNode} onNavigate={navigate} />;
  else if (route === 'p-kapian') page = <KapianDisposal nodeId={focusNode} onNavigate={navigate} />;
  else if (route === 'p-task') page = <ExecClaimBoard project={project} onNavigate={navigate} />;   // 执行事务池（认领台）· 四泳道看板 · 事务挂阶段结项目标 · 断点角标 · 共享 exec store
  else if (route === 'p-claim') page = <ClaimDesk project={project} onNavigate={navigate} />;  // 旧路由兼容 → 富原型接单台（AI 协商/结构化回填/自动验收/周报）
  else if (route === 'p-task-be') page = <TaskPool project={project} onNavigate={navigate} />; // 保留：BE-15 事务层真后端精简视图（列表/详情/三态回写），暂不挂侧栏
  else if (route === 'p-accept') page = <AcceptanceLoop project={project} onNavigate={navigate} />;
  else if (route === 'p-risk') page = <RiskRegister project={project} onNavigate={navigate} />;
  else if (route === 'closure') page = <ClosurePage onNavigate={navigate} onEnterProject={enterProject} />;
  else if (route === 'knowledge') page = <KnowledgeStandalone onNavigate={navigate} />;
  else if (route === 'releases') page = <ReleasesPage onNavigate={navigate} />;
  else if (route === 'releases-admin') page = <ReleasesAdminPage onNavigate={navigate} />;
  else if (route === 'ai-staff') page = <AiStaffPage onNavigate={navigate} />;
  else if (route === 'align') page = <ValueAlignment onNavigate={navigate} />;
  /* 'rules' 保留为路由别名（评审合并：规则治理已并入经验资产库）——介入工作台「关联规则 /
     送治理确认」等旧跳转不断链；window.__openRuleId 由 ExperienceAssets 消费直达资产详情 */
  else if (route === 'rules') page = <KnowledgeStandalone onNavigate={navigate} />;
  else if (route === 'trace') page = <AuditTrail onNavigate={navigate} />;
  else if (route === 'cost-board') page = <PortfolioCostBoard onNavigate={navigate} onEnterProject={enterProject} />;
  else if (route === 'p-cost') page = <ProjectCostBoard project={project} onNavigate={navigate} />;
  else if (route === 'perm') page = <PermissionSettings onNavigate={navigate} onEnterProject={enterProject} />;
  else if (route === 'menu-admin') page = <MenuAdmin onNavigate={navigate} />;
  else if (route === 'portfolios') page = <PortfolioAdmin onNavigate={navigate} />;
  else if (route === 'design-system') page = <DesignSystemPage />;
  else page = <PlaceholderPage id={route} inProject={mode === 'project'} project={project} />;

  // portal 模式：全屏官网，不渲染顶栏/侧边外壳，独立一层。
  if (mode === 'portal') {
    /* 官网不再挂「我的需求」抽屉：它已收编为个人工作台（me-reqs）；点消息「去回答」会跳过去 */
    return <>
      <Portal onEnterProject={enterProject} onEnterWorkbench={goWorkbench} onEnterStrategy={goStrategy} onOpenReleases={() => crumbNavigate('releases')} />
    </>;
  }

  // workbench / project 模式：完整外壳 = 顶栏 + 侧边导航 + 主内容区（加命令面板/AI 弹层）。
  return (
    <div className="app-shell">
      <TopBar
        collapsed={collapsed}
        onToggleNav={() => setCollapsed(c => !c)}
        mode={mode}
        onGoPortal={goPortal}
        onGoWorkbench={goWorkbench}
        onGoStrategy={goStrategy}
        onEnterProject={enterProject}
        onOpenSearch={() => setCmdOpen(true)}
        aiBusy={aiBusy}
        onOpenAI={(e) => { e.stopPropagation(); setAiOpen(o => !o); }}
        project={project}
      />
      {aiOpen && <div className="ai-pop-wrap"><AIWorkflow open={aiOpen} onClose={() => setAiOpen(false)} tasks={aiTasks} /></div>}
      <div className="app-body">
        <Sidebar current={route} onNavigate={navigate} collapsed={collapsed} mode={mode} onExitProject={goPortal} project={project} scope={scope} onPopToMother={popToMother} />
        {/* key={fadeKey} ：fadeKey 变化时 React 会销毁重建 <main>，从而重跑入场动画形成页面淡入 */}
        <main className="content" key={fadeKey}>
          {page}
        </main>
      </div>
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
      {/* 「我的需求」抽屉已收编为个人工作台的 me-reqs 页（pages_me.jsx），宿主下线 */}
    </div>
  );
}

// 挂载到 #root（见 HTML），启动整个原型。
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
