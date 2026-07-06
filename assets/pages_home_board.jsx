/* ============================================================
   项目总览看板 · 组件（pages_home_board.jsx）
   ------------------------------------------------------------
   作用：首页总览看板的主体 UI。顶部统计带 + 项目集「思维导图」（母→子→二级子，
         递归渲染，含目标承接关系）。点节点进入该项目专属工作区。
   依赖：components.jsx + pages_home_board_data.jsx（OB_* 数据与派生工具）。
   ============================================================ */

// 健康态 / 进度 → 颜色的本页取色工具。
const obHealthColor = (h) => h === '健康' ? 'var(--success)' : h === '关注' ? 'var(--warning)' : 'var(--danger)';
const obProgColor = (p) => p >= 80 ? 'var(--success)' : p >= 45 ? 'var(--blue-primary)' : 'var(--warning)';

/* ---------- 顶部统计带 ObStats ----------
   作用：三块概览 — 项目总数（含母/子比）、简化状态分布（三桶）、AI 执行占比。
   数据：s 由 obStats(项目列表) 生成（见 board_data）。 */
function ObStats({ s }) {
  const team = teamOrgStats();
  return (
    <div className="ob-stats">
      <div className="ob-stat">
        <div className="ob-stat-head">
          <span className="ob-stat-ico" style={{ background: 'var(--blue-tint)' }}><Icon name="box" size={16} color="var(--blue-primary)" /></span>
          在运行项目总数
        </div>
        <div className="ob-stat-main">
          <span className="ob-stat-num"><CountUp value={s.total} /></span>
          <span className="ob-stat-unit">个项目</span>
          {s.kapian > 0 && <span className="ob-stat-flag"><Icon name="alert-triangle" size={12} color="var(--danger)" />{s.kapian} 卡点</span>}
        </div>
        <div className="ob-stat-foot">
          <div className="ob-mini-bar">
            <i style={{ width: (s.parents / s.total * 100) + '%', background: 'var(--text-700)' }} />
            <i style={{ width: (s.children / s.total * 100) + '%', background: 'var(--border-300)' }} />
          </div>
          <div className="ob-stat-legend">
            <span><span className="ob-rel-dot" style={{ background: 'var(--text-700)' }} />母项目 <b>{s.parents}</b></span>
            <span><span className="ob-rel-dot" style={{ background: 'var(--border-300)' }} />子项目 <b>{s.children}</b></span>
          </div>
        </div>
      </div>

      {/* 简化状态分布（三类，取代原先 6 个阶段标签） */}
      <div className="ob-stat">
        <div className="ob-stat-head">
          <span className="ob-stat-ico" style={{ background: 'var(--success-bg)' }}><Icon name="activity" size={16} color="var(--success)" /></span>
          状态分布
        </div>
        <div className="ob-stat-buckets">
          {OB_BUCKETS.map(b => (
            <div className="ob-bk" key={b.k}>
              <span className="ob-bk-ico" style={{ background: b.bg }}><Icon name={b.icon} size={14} color={b.c} /></span>
              <div className="ob-bk-main">
                <span className="ob-bk-n" style={{ color: b.c }}>{s.byBucket[b.k].length}</span>
                <span className="ob-bk-lbl">{b.label}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="ob-stat-foot">
          <div className="ob-mini-bar">
            {OB_BUCKETS.map(b => <i key={b.k} style={{ width: (s.byBucket[b.k].length / s.total * 100) + '%', background: b.c }} />)}
          </div>
        </div>
      </div>

      {/* 人机协同：AI 自治拆解执行 + 人类共创团队（取代原 AI/人工执行占比） */}
      <div className="ob-ai">
        <div className="ob-ai-ring">
          <Ring value={100} size={84} stroke={9} color="var(--ai)" track="var(--ai-soft)" showVal={false} />
          <div className="ob-ai-ring-cap">
            <span className="ob-ai-ring-pct">100%</span>
            <span className="ob-ai-ring-lbl">AI 自治</span>
          </div>
        </div>
        <div className="ob-ai-body">
          <div className="ob-ai-title"><Icon name="bot" size={15} color="var(--ai)" />人机协同</div>
          <span className="ob-live"><span className="ob-ai-live-dot" />实时</span>
          <div className="ob-coop">
            <div className="ob-coop-item">
              <span className="ob-coop-ico" style={{ background: '#F1ECFE' }}><Icon name="crown" size={14} color="#7C3AED" /></span>
              <span className="ob-coop-k">负责人</span>
              <span className="ob-coop-v">{team.owners}<small>席</small></span>
            </div>
            <div className="ob-coop-item">
              <span className="ob-coop-ico" style={{ background: 'var(--blue-tint)' }}><Icon name="pen-tool" size={14} color="var(--blue-primary)" /></span>
              <span className="ob-coop-k">主创</span>
              <span className="ob-coop-v">{team.leads}<small>席</small></span>
            </div>
            <div className="ob-coop-item">
              <span className="ob-coop-ico" style={{ background: 'var(--success-bg)' }}><Icon name="users-round" size={14} color="var(--success)" /></span>
              <span className="ob-coop-k">共创</span>
              <span className="ob-coop-v">{team.co}<small>人次</small></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- 思维导图：项目卡（无递归，仅渲染单卡） ----------
   卡上显示：层级标签/ID/卡点、名称与健康点、承接的上级目标、状态桶/主创/进度。
   主创 = 该项目继承的主创（projectLeads 上溯到母项目；可多位，超出首位以 +N 折叠）。
   交互：点卡调 onOpen(p)（看板主体里 = 进入该项目专属工作区）。 */
function ObProjCard({ p, onOpen }) {
  const pf = OB_PF_MAP[p.pf];
  const bucket = OB_BUCKET_MAP[OB_BUCKET_OF(p.stage)];
  // 承接目标层级（两层封顶，不依赖静态 p.gk）：
  //   母项目(depth0)=规划型，自身规划「中短期目标」、无上级可承接（不显示承接行）；
  //   子项目(depth1)=执行型，承接母项目的某条「中短期目标」。阶段 / 周下沉子项目内部，不在此树展开。
  const gk = OB_GOAL_KIND.mid;
  const kindLabel = OB_KIND_LABEL(p);
  // 主创：本项目继承的主创（子项目自动上溯到母项目的主创）。
  const leads = (window.projectLeads && projectLeads(p.id)) || [];
  const leadLabel = leads.length ? leads[0].name + (leads.length > 1 ? ' 等 ' + leads.length + ' 人' : '') : null;
  return (
    <button className="obm-card" data-mode={p.mode} onClick={() => onOpen(p)}>
      <span className="obm-card-rail" style={{ background: pf.c }} />
      <div className="obm-card-head">
        <span className="obm-kind">{kindLabel}</span>
        <span className="obm-id mono">{p.id}</span>
        {p.kapian > 0 && <span className="obm-kapian"><Icon name="alert-triangle" size={10} color="var(--danger)" />{p.kapian}</span>}
      </div>
      <div className="obm-card-title">
        <span className="obm-health" style={{ background: obHealthColor(p.health) }} />
        {p.name}
      </div>
      {/* 承接目标行：仅子项目显示（母项目位于顶层、无上级目标可承接，故不显示）。
         子项目展示其承接的上级目标（中短期 / 阶段目标）标签 + 描述；描述超宽截断，hover 看全文。 */}
      {p.parent !== null && (
        <div className="obm-goal">
          <Icon name="corner-down-right" size={12} color="var(--text-400)" />
          <span className="obm-goal-kind" style={{ color: gk.c, background: 'color-mix(in oklch, ' + gk.c + ' 12%, white)' }}>{gk.label}</span>
          <span className="obm-goal-txt" title={p.gt}>{p.gt}</span>
        </div>
      )}
      <div className="obm-card-foot">
        <span className="obm-bucket" style={{ color: bucket.c, background: bucket.bg }}>
          <Icon name={bucket.icon} size={11} color={bucket.c} className={bucket.spin ? 'spin' : ''} />{bucket.label}
        </span>
        {leadLabel && <span className="obm-lead" title={`主创 · ${leads.map(l => l.name).join('、')}`}><Icon name="pen-tool" size={11} color="var(--blue-primary)" />{leadLabel}</span>}
        <span className="obm-prog" style={{ color: obProgColor(p.prog) }}>{p.prog}%</span>
      </div>
    </button>
  );
}

/* ---------- 项目集卡（作为根或「组织」下的一级节点） ----------
   元信息：项目集负责人（owners，可多位）· 母/子项目数 · 主创席位数 · 共创人数。 */
function ObPfCard({ pf, onOpen }) {
  const st = obPfStats(pf.id);
  const t = (window.teamOf && teamOf(pf.id)) || { owners: [], co: [] };
  const leadCount = (window.pfLeads && pfLeads(pf.id).length) || 0;
  const ownersLabel = t.owners.length ? t.owners.map(o => o.name).join('、') : (pf.owner || '未指定');
  return (
    <button className="obm-root-card obm-pf-card" style={{ borderColor: pf.c, background: 'color-mix(in oklch, ' + pf.c + ' 7%, white)' }} onClick={() => onOpen && onOpen(pf)}>
      <div className="obm-root-top">
        <span className="obm-root-badge" style={{ background: pf.c }}><Icon name="folder-tree" size={17} color="#fff" /></span>
        <div className="obm-root-titles">
          <div className="obm-root-kind">项目集</div>
          <div className="obm-root-name">{pf.name}</div>
        </div>
      </div>
      <div className="obm-root-meta">
        <span title={`项目集负责人 · ${ownersLabel}`}><Icon name="crown" size={12} color="#7C3AED" />{ownersLabel} · 负责人</span>
        <span><Icon name="layers" size={12} color="var(--text-400)" />{st.parents} 母 / {st.children} 子</span>
        <span><Icon name="pen-tool" size={12} color="var(--blue-primary)" />主创 {leadCount}</span>
        <span><Icon name="users-round" size={12} color="var(--success)" />共创 {t.co.length}</span>
      </div>
    </button>
  );
}

/* ---------- 组织根卡（全部项目集视图） ---------- */
function ObOrgCard() {
  const st = obStats(OB_PROJECTS);
  const team = (window.teamOrgStats && teamOrgStats()) || { total: 0 };
  return (
    <div className="obm-root-card obm-org-card">
      <div className="obm-root-top">
        <span className="obm-root-badge" style={{ background: 'var(--text-800, #2A323E)' }}><Icon name="building-2" size={17} color="#fff" /></span>
        <div className="obm-root-titles">
          <div className="obm-root-kind">全部项目集</div>
          <div className="obm-root-name">组织</div>
        </div>
      </div>
      <div className="obm-root-meta">
        <span><Icon name="folder-tree" size={12} color="var(--text-400)" />{OB_PORTFOLIOS.length} 个项目集</span>
        <span><Icon name="box" size={12} color="var(--text-400)" />{st.total} 个项目</span>
        <span><Icon name="users-round" size={12} color="var(--success)" />{team.total} 位成员</span>
      </div>
    </div>
  );
}

/* ---------- 思维导图：递归节点（逐层可展开 / 收起） ----------
   node：{ id, kind, data, children }（见 obBuildTree）。
   collapsedSet：被收起的节点 id 集合；toggle(id) 切换。
   有子节点时在卡右侧渲染一个展开/收起按钮：收起态显子节点数量，展开态显「−」。 */
function MMTreeNode({ node, isRoot, collapsedSet, toggle, onOpen }) {
  const hasKids = node.children && node.children.length > 0;
  const isCollapsed = collapsedSet.has(node.id);
  const card = node.kind === 'org' ? <ObOrgCard />
    : node.kind === 'pf' ? <ObPfCard pf={node.data} onOpen={onOpen} />
    : <ObProjCard p={node.data} onOpen={onOpen} />;
  return (
    <div className={`obm-node${isRoot ? ' obm-root' : ''}`}>
      <div className="obm-node-self">
        {card}
        {hasKids && (
          <button
            className="obm-toggle"
            data-collapsed={isCollapsed}
            onClick={(e) => { e.stopPropagation(); toggle(node.id); }}
            title={isCollapsed ? `展开 ${node.children.length} 个子项` : '收起'}
            aria-label={isCollapsed ? '展开' : '收起'}
          >
            {isCollapsed
              ? <span className="obm-toggle-n">{node.children.length}</span>
              : <Icon name="minus" size={13} color="var(--text-600, #4A5462)" />}
          </button>
        )}
      </div>
      {hasKids && !isCollapsed && (
        <div className="obm-kids">
          {node.children.map(ch => (
            <div className="obm-subtree" key={ch.id}>
              <MMTreeNode node={ch} collapsedSet={collapsedSet} toggle={toggle} onOpen={onOpen} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- 思维导图 MindMap ----------
   作用：按 pfId 构建树（'all' → 组织根；具体项目集 → 项目集根）并递归渲染。
   细节：挂载/切换/进入全屏时，用 useEffect 重算 scrollTop 把根卡垂直居中。
     onExpand 存在时显示「全屏查看」按钮；fullscreen 控制画布是否为全屏样式。 */
function MindMap({ pfId, collapsedSet, toggle, onOpen, fullscreen, onExpand }) {
  const tree = React.useMemo(() => obBuildTree(pfId), [pfId]);
  const wrapRef = React.useRef(null);

  React.useEffect(() => {
    const w = wrapRef.current; if (!w) return;
    const rc = w.querySelector('.obm-root-card'); if (!rc) return;
    const wb = w.getBoundingClientRect(), cb = rc.getBoundingClientRect();
    w.scrollTop += (cb.top - wb.top) - (w.clientHeight - cb.height) / 2;
    w.scrollLeft = 0;
  }, [pfId, fullscreen]);

  return (
    <div className="obm-canvas">
      {onExpand && (
        <button className="obm-expand" onClick={onExpand} title="全屏查看">
          <Icon name="maximize" size={14} color="var(--text-700)" />全屏查看
        </button>
      )}
      <div className={`obm-wrap${fullscreen ? ' obm-wrap--fs' : ''}`} ref={wrapRef}>
        <MMTreeNode node={tree} isRoot collapsedSet={collapsedSet} toggle={toggle} onOpen={onOpen} />
      </div>
    </div>
  );
}

/* ---------- 项目集下拉选择器（自定义下拉，对齐系统设计规范） ----------
   用系统统一的「按钮 + 浮层菜单 + 背板关闭 + 选中打勾」范式替代原生 <select>，
   视觉与 cb-pf / ob-select 等选择器一致。含「全部项目集」（组织视图）选项。 */
function ObmPfSelect({ pfId, setPfId }) {
  const [open, setOpen] = React.useState(false);
  const isAll = pfId === 'all';
  const pf = OB_PF_MAP[pfId];
  const curLabel = isAll ? '全部项目集' : pf.name;
  const curColor = isAll ? 'var(--text-700)' : pf.c;
  const opts = [
    { id: 'all', name: '全部项目集', c: 'var(--text-700)', n: OB_PROJECTS.length },
    ...OB_PORTFOLIOS.map(p => ({ id: p.id, name: p.name, c: p.c, n: OB_PROJECTS.filter(x => x.pf === p.id).length })),
  ];
  const choose = (id) => { setPfId(id); setOpen(false); };
  return (
    <div className="obm-pf">
      <button className="obm-pf-btn" data-on={open} onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open}>
        <span className="obm-pf-btn-lab">项目集</span>
        <span className="obm-pf-dot" style={{ background: curColor }} />
        <span className="obm-pf-cur">{curLabel}</span>
        <Icon name="chevron-down" size={15} color="var(--text-400)" />
      </button>
      {open && (
        <>
          <div className="obm-pf-backdrop" onClick={() => setOpen(false)} />
          <div className="obm-pf-menu" role="listbox">
            {opts.map(o => (
              <button
                key={o.id}
                className="obm-pf-opt"
                data-on={o.id === pfId}
                role="option"
                aria-selected={o.id === pfId}
                onClick={() => choose(o.id)}
              >
                <span className="obm-pf-dot" style={{ background: o.c }} />
                <span className="obm-pf-opt-main">
                  <span className="obm-pf-opt-t">{o.name}</span>
                </span>
                <span className="obm-pf-opt-n">{o.n} 个项目</span>
                {o.id === pfId
                  ? <Icon name="check" size={15} color="var(--blue-primary)" />
                  : <span className="obm-pf-opt-spacer" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* 默认展开态：'all'（组织视图）下，除根「组织」外所有有子节点的节点默认收起，
   实现逐层渐进展开（先看到有哪些项目集，再点开看母项目、子项目…）；
   指定单个项目集时默认全展开。 */
function obDefaultCollapsed(pfId) {
  if (pfId !== 'all') return new Set();
  const ids = new Set();
  const walk = (n, isRoot) => {
    if (!isRoot && n.children && n.children.length) ids.add(n.id);
    if (n.children) n.children.forEach(c => walk(c, false));
  };
  walk(obBuildTree('all'), true);
  return ids;
}

/* ---------- 看板主体 OverviewBoard ----------
   作用：组装统计带 + 工具栏（项目集选择）+ 思维导图，并提供全屏查看。
   状态：pfId 当前项目集（'all' = 组织视图）；collapsedSet 逐层展开/收起；fs 全屏。 */
function OverviewBoard({ onNavigate, onEnterProject }) {
  const [pfId, setPfId] = React.useState('all');
  const [collapsedSet, setCollapsedSet] = React.useState(() => obDefaultCollapsed('all'));
  const [fs, setFs] = React.useState(false);
  const fullStats = React.useMemo(() => obStats(OB_PROJECTS), []);
  const openProject = (p) => onEnterProject && onEnterProject({ name: p.name, pid: p.id });
  const toggle = (id) => setCollapsedSet(prev => {
    const n = new Set(prev);
    n.has(id) ? n.delete(id) : n.add(id);
    return n;
  });

  // 切换项目集时重置默认展开态
  React.useEffect(() => {
    setCollapsedSet(obDefaultCollapsed(pfId));
  }, [pfId]);

  React.useEffect(() => {
    if (!fs) return;
    const onKey = (e) => { if (e.key === 'Escape') setFs(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fs]);

  return (
    <>
      <ObStats s={fullStats} />

      <div className="obm-toolbar">
        <ObmPfSelect pfId={pfId} setPfId={setPfId} />
      </div>

      <MindMap pfId={pfId} collapsedSet={collapsedSet} toggle={toggle} onOpen={openProject} onExpand={() => setFs(true)} />

      {fs && ReactDOM.createPortal((
        <div className="obm-fs" role="dialog" aria-modal="true">
          <div className="obm-fs-head">
            <div className="obm-fs-title"><Icon name="folder-tree" size={18} color="var(--blue-primary)" />项目集思维导图</div>
            <ObmPfSelect pfId={pfId} setPfId={setPfId} />
            <button className="obm-fs-close" onClick={() => setFs(false)} aria-label="关闭全屏" title="关闭（Esc）">
              <Icon name="x" size={18} color="var(--text-700)" />
            </button>
          </div>
          <MindMap pfId={pfId} collapsedSet={collapsedSet} toggle={toggle} onOpen={openProject} fullscreen />
        </div>
      ), document.body)}
    </>
  );
}

Object.assign(window, { OverviewBoard, ObStats, MindMap, MMTreeNode, ObProjCard, ObPfCard, ObOrgCard, ObmPfSelect, obHealthColor, obProgColor });
