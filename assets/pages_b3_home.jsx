/* ============================================================
   页面 3.1 · 项目主页（重构）
   ------------------------------------------------------------
   作用：进入某项目后的主页。模块逐区陈列的无限滚动画布 + 实时目标数看板。
         顶部：版本切换 / 历史数据；任一目标可弹出「上层继承 + 下层拆解」详情。
   依赖：pages_home_modules.jsx（六大模块）、GOAL_TREE / NODE_STATUS（目标树数据）。
   ============================================================ */

/* 项目元数据（以 SAMPLE_PROJECT 为主，按 ID 兜底；多页共用，须保留导出）。
   charterKey 关联到 CHARTER_DOCS 里的立项章程（项目简介处读取）。 */
const PROJECT_META = {
  name: '智能履约调度中台', pid: 'PRJ-2026-0137', charterKey: 'sched',
  health: '健康', mode: 'AI 自治', owner: '何沛', stage: '执行 · v2.3', version: 'v2.3',
  progress: 82, cost: 318400, started: '2026-03-12', goals: 14, tasks: 38, kapian: 1, aiStaff: 5,
  /* 近 7 日 AI 自治运行指标（项目主页 hero meta 呈现，点击跳介入工作台；原介入工作台横幅指标迁入）。
     ⚠后端契约：GET /api/projects/{pid}/autonomy/summary → { loop_rate_7d, handled_7d }。 */
  autonomy: { loop7: '96.2%', handled7: 248 }
};
const HEALTH_TONE = { 健康: 'success', 关注: 'warning', 卡点: 'danger' };

/* ---------- 目标树 → 实时看板（按层归集，up=父 / down=子） ----------
   buildBoard：递归遍历全局 GOAL_TREE，按 level 把节点归入 byLevel 五个泳道，
     同时记录每个节点的父（parent 映射），供详情抽屉展示「继承于上层」。 */
function buildBoard() {
  const byLevel = { ideal: [], mid: [], phase: [], task: [] };
  const parent = {};
  (function walk(nodes, par) {
    nodes.forEach((n) => {
      parent[n.id] = par;
      if (byLevel[n.level]) byLevel[n.level].push(n);
      if (n.children) walk(n.children, n);
    });
  })(window.GOAL_TREE || [], null);
  return { byLevel, parent };
}
const BOARD_LANES = [
{ level: 'ideal', label: '理想化状态', icon: 'target', c: 'var(--blue-primary)' },
{ level: 'mid', label: '中短期目标', icon: 'flag', c: 'var(--blue-primary)' },
{ level: 'phase', label: '阶段结项目标', icon: 'milestone', c: 'var(--info)' },
{ level: 'task', label: '执行事务', icon: 'square-check-big', c: 'var(--success)' }];


/* ---------- 滚动到模块 ----------
   scrollToSection：在 .content 容器内平滑滚动到指定 id 的模块（预留 70px 顶部偏移避让工具条）。 */
function scrollToSection(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const c = el.closest('.content');
  if (c) c.scrollTo({ top: el.offsetTop - 70, behavior: 'smooth' });
}
const LEVEL_SECTION = { ideal: 'sec-ideal', mid: 'sec-mid', phase: 'sec-phase', task: 'sec-phase' };

/* ---------- 项目简介 · 立项初衷与目标 ----------
   ProjectBrief：精简展示立项目的 + 核心指标；点「查看更多」展开完整立项章程（CharterDoc）。
   内容动态取自 AI 立项章程 CHARTER_DOCS[charterKey]（与「自动立项」页同源）。 */
function ProjectBrief({ project }) {
  const [open, setOpen] = React.useState(false);
  const key = (project && project.charterKey) || PROJECT_META.charterKey || 'sched';
  const d = (window.CHARTER_DOCS || {})[key];
  React.useEffect(() => { refreshIcons(); });
  if (!d) return null;
  const CharterDocCmp = window.CharterDoc;
  return (
    <section className={`ph-brief${open ? ' is-open' : ''}`} id="sec-brief">
      <div className="ph-brief-head">
        <span className="ph-brief-ico"><Icon name="scroll-text" size={16} color="var(--blue-primary)" /></span>
        <span className="ph-brief-title">项目简介</span>
      </div>

      {/* 精简：立项初衷 */}
      <p className="ph-brief-lead">{d.purpose}</p>

      {/* 精简：核心目标（动态取自立项指标） */}
      <div className="ph-brief-objs">
        {d.objectives.map((o, i) => (
          <div className="ph-brief-obj" key={i}>
            <span className="ph-brief-obj-k">{o.goal}</span>
            <span className="ph-brief-obj-v">
              <span className="ph-brief-obj-base mono">{o.baseline}</span>
              <Icon name="arrow-right" size={12} color="var(--text-400)" />
              <span className="ph-brief-obj-target mono">{o.target}</span>
            </span>
          </div>
        ))}
      </div>

      {/* 展开：完整立项章程 */}
      {open && CharterDocCmp && (
        <div className="ph-brief-full">
          <div className="ph-brief-divider"><span>完整立项章程</span></div>
          <CharterDocCmp docKey={key} status="chartered" />
        </div>
      )}

      <button className="ph-brief-more" onClick={() => setOpen(o => !o)}>
        {open ? '收起' : '查看更多 · 完整立项信息'}
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={15} color="var(--blue-primary)" />
      </button>
    </section>
  );
}

/* ---------- 实时目标数看板 ----------
   GoalBoard：把目标树按五层排成泳道，每个节点一个 chip。
   交互：openNode 组装该节点的详情（含 up 父/down 子/卡点）调 onOpen 开详情抽屉。 */
function GoalBoard({ onOpen, onNavigate, levels }) {
  const { byLevel, parent } = React.useMemo(buildBoard, []);
  const NS = window.NODE_STATUS;
  // 母项目（规划型）只看到中短期；传 levels=['ideal','mid'] 截断泳道，与子项目共用同一看板组件。
  const lanes = BOARD_LANES.filter(l => !levels || levels.includes(l.level));
  const openNode = (n) => {
    const par = parent[n.id];
    onOpen({
      level: n.level, title: n.title, def: n.def, prog: n.progress,
      statusPill: NS[n.status],
      meta: [{ k: 'AI 员工', v: n.ai }],
      kapian: n.kapian ? n.kapian.reason : null,
      up: par ? { level: par.level, id: par.id, title: window.NODE_LEVEL[par.level].label + '：' + par.title } : null,
      down: (n.children || []).map((c) => ({ level: c.level, id: c.id, title: c.title }))
    });
  };
  return (
    <section className="hm-board" id="sec-board">
      <div className="hm-board-head">
        <div className="hm-board-tt">
          <span className="hm-live"><span className="hm-live-dot" />实时</span>
          <span className="hm-board-title">当前执行看板</span>
        </div>
        <button className="hm-board-link" onClick={() => onNavigate && onNavigate('p-tree')}>进入完整目标树<Icon name="arrow-up-right" size={14} color="var(--blue-primary)" /></button>
      </div>
      <div className="hm-lanes">
        {lanes.map((lane, li) => {
          const items = byLevel[lane.level] || [];
          return (
            <div className="hm-lane" key={lane.level}>
              <div className="hm-lane-head" style={{ '--lane-c': lane.c }}>
                <Icon name={lane.icon} size={15} color={lane.c} />
                <span className="hm-lane-label">{lane.label}</span>
                <span className="hm-lane-n mono">{items.length}</span>
              </div>
              <div className="hm-lane-body">
                {items.map((n) => {
                  const st = NS[n.status];
                  return (
                    <button key={n.id} className="hm-chip" data-kapian={n.status === 'kapian'} onClick={() => openNode(n)}>
                      <span className="hm-chip-top">
                        <span className="hm-chip-status" style={{ background: st.bg, color: st.c }}><Icon name={st.icon} size={10} color={st.c} className={st.spin ? 'spin' : ''} />{st.label}</span>
                        <span className="hm-chip-prog mono" style={{ color: window.PROG_COLOR(n.status) }}>{n.progress}%</span>
                      </span>
                      <span className="hm-chip-title">{n.title}</span>
                      <span className="hm-chip-ai"><span className="hm-chip-ava">{n.ai[0]}</span>{n.ai}</span>
                    </button>);

                })}
              </div>
              {li < lanes.length - 1 && <span className="hm-lane-arrow"><Icon name="chevron-right" size={16} color="var(--border-300)" /></span>}
            </div>);

        })}
      </div>
    </section>);

}

/* ---------- 统一详情抽屉 · 上层继承 + 下层拆解 ----------
   GoalDetail：任一目标点击后的详情抽屉，展示状态/进度/卡点/定义，以及上下层关系。
   关键交互：jump(level) — 点上层/下层目标：先关闭抽屉，再滚动到对应模块（LEVEL_SECTION 映射）。
   props：detail 详情对象（由各模块的 onOpen 拼装）。 */
function GoalDetail({ detail, onClose, onJump, onNavigate }) {
  // 事务详情二级抽屉：复用「执行事务池」的 TpTaskDrawer（六要素 / 交付物规格 / 输入引用 / 依赖 / 沉淀留痕）。
  // 事务与阶段目标强绑定——在目标详情里直接下钻查看，无需另设事务展示模块。
  const [openTask, setOpenTask] = React.useState(null);
  React.useEffect(() => { setOpenTask(null); }, [detail]);
  if (!detail) return null;
  const lvl = HOME_LEVEL[detail.level] || HOME_LEVEL.mid;
  // 进入逐环审核：事务不审（level==='task' 不出口）；按标题反查目标树节点 id（NODE_TITLE_MAP，容前缀匹配）。
  const _titleMap = window.NODE_TITLE_MAP || {};
  let reviewId = detail.reviewId || _titleMap[detail.title];
  if (!reviewId && detail.title) {
    const k = Object.keys(_titleMap).find(t => detail.title === t || detail.title.indexOf(t) === 0);
    if (k) reviewId = _titleMap[k];
  }
  const canReview = onNavigate && reviewId && detail.level !== 'task';
  const sp = detail.statusPill || detail.status && HOME_STATUS[detail.status] || null;
  // 季 / 阶段目标 → 全量拆解事务归集：最新口径已无「周计划」概念——
  //   · 中短期目标（mid，90 天周期）：homeMidTasks(midId)，事务按其关联的阶段结项目标分组；
  //   · 阶段结项目标（phase）：homePhaseTasks(phaseId)，即本目标拆解出、且关联在本目标下的全部事务。
  //   状态视觉与「执行事务池」8 态同源（TP_STATUS_META）；有事务时取代「向下拆解」，无事务则回落。
  const taskRollup = (detail.level === 'mid' && detail.midId && window.homeMidTasks) ? window.homeMidTasks(detail.midId)
    : (detail.level === 'phase' && detail.phaseId && window.homePhaseTasks) ? window.homePhaseTasks(detail.phaseId) : null;
  const showTaskRollup = !!(taskRollup && taskRollup.total > 0);
  const TK_STATUS = window.TP_STATUS_META || {};
  // 依赖边（与事务池 DAG 同构）：行内呈现「前置 n · 下游 n」概况，二级抽屉内展示完整依赖关系
  const TK_DEPS = window.HOME_MID_TASK_DEPS || [];
  // 向下拆解列表：周计划已从体系中移除，任何来源残留的 week 层引用一律过滤
  const downList = (detail.down || []).filter(d => d.level !== 'week');
  const LevelTag = ({ level, label }) => {
    const l = HOME_LEVEL[level] || HOME_LEVEL.mid;
    return <span className="gd-lvtag" style={{ color: l.c }}><Icon name={l.icon} size={11} color={l.c} />{label || l.label}</span>;
  };
  const jump = (level) => {onClose();setTimeout(() => scrollToSection(LEVEL_SECTION[level] || 'sec-ideal'), 80);};
  return (
    <>
    <Drawer open={!!detail} onClose={onClose} width={520}
    icon={{ name: lvl.icon, color: lvl.c }} title={lvl.label}
    sub="点击上层 / 下层目标可定位到对应模块">
      <div className="gd-title">{detail.title}</div>
      <div className="gd-pills">
        {sp && <span className="hm-statuspill" style={{ background: sp.bg, color: sp.c }}><Icon name={sp.icon} size={11} color={sp.c} className={sp.spin ? 'spin' : ''} />{sp.label}</span>}
        {detail.imp != null && <ImpBadge v={detail.imp} />}
        {detail.prog != null && <span className="gd-progpill mono" style={{ color: progColor(detail.prog) }}>推进度 {detail.prog}%</span>}
      </div>

      {detail.meta &&
      <div className="gd-meta">
          {detail.meta.map((m, i) =>
        <div className="gd-meta-item" key={i}><span className="gd-meta-k">{m.k}</span><span className={`gd-meta-v${m.mono ? ' mono' : ''}`}>{m.v}</span></div>
        )}
        </div>
      }

      {detail.kapian &&
      <div className="gd-kapian"><Icon name="alert-triangle" size={15} color="var(--warning)" /><div><div className="gd-kapian-h">卡点</div><div className="gd-kapian-b">{detail.kapian}</div></div></div>
      }

      {detail.prog != null &&
      <div className="gd-sec">
          <div className="hm-sub-label">推进度</div>
          <div className="gd-progrow"><span className="gd-progbar"><span style={{ width: detail.prog + '%', background: progColor(detail.prog) }} /></span><span className="mono" style={{ fontWeight: 600 }}>{detail.prog}%</span></div>
        </div>
      }

      <div className="gd-sec">
        <div className="hm-sub-label">定义 / 内容</div>
        <div className="gd-def">{detail.def}</div>
        {detail.note && <div className="gd-note"><Icon name="info" size={13} color="var(--text-400)" />{detail.note}</div>}
      </div>

      {/* 上层继承 */}
      {detail.up &&
      <div className="gd-sec">
          <div className="hm-sub-label"><Icon name="corner-left-up" size={12} color="var(--text-400)" style={{ marginRight: 4 }} />继承于上层目标</div>
          <button className="gd-rel up" onClick={() => jump(detail.up.level)}>
            <LevelTag level={detail.up.level} />
            <span className="gd-rel-t">{detail.up.title}</span>
            <Icon name="arrow-right" size={14} color="var(--text-400)" />
          </button>
        </div>
      }

      {/* 下层拆解（季目标已改由下方「拆解事务·全量归集」呈现，故 showTaskRollup 时不再列阶段目标） */}
      {downList.length > 0 && !showTaskRollup &&
      <div className="gd-sec">
          <div className="hm-sub-label"><Icon name="git-fork" size={12} color="var(--text-400)" style={{ marginRight: 4 }} />向下拆解（{downList.length}）</div>
          <div className="gd-downs">
            {downList.map((d, i) =>
          <button className="gd-rel" key={i} onClick={() => jump(d.level)}>
                <LevelTag level={d.level} />
                <span className="gd-rel-t">{d.title}</span>
                <Icon name="arrow-right" size={14} color="var(--text-400)" />
              </button>
          )}
          </div>
        </div>
      }

      {/* 拆解事务 · 全量归集（季目标专属）：本季目标向下拆解出的全部执行事务，按其关联的阶段结项目标分组。
          回答「拆了多少事务 + 每条挂在哪个目标下」；状态口径与「执行事务池」8 态一致。 */}
      {showTaskRollup &&
      <div className="gd-sec">
          <div className="hm-sub-label"><Icon name="list-checks" size={12} color="var(--success)" style={{ marginRight: 4 }} />拆解事务 · 全量归集（{taskRollup.total}）</div>
          <div className="gd-tk-summary">
            <span className="gd-tk-sumline">{detail.level === 'phase'
            ? <>本阶段目标共拆解 <b className="mono">{taskRollup.total}</b> 项事务，均关联在本目标下</>
            : <>本期目标共拆解 <b className="mono">{taskRollup.total}</b> 项事务，归属 <b className="mono">{taskRollup.groupCount}</b> 个阶段目标</>}</span>
            <span className="gd-tk-lanes">
              {['waiting', 'open', 'doing', 'checking', 'blocked', 'done', 'failed', 'terminated'].map((k) => {
                const st = TK_STATUS[k];
                const n = taskRollup.statusStats[k];
                if (!st || !n) return null;
                return <span className="gd-tk-lanechip" key={k} style={{ color: st.c, background: st.bg }}><Icon name={st.icon} size={10} color={st.c} className={st.spin ? 'spin' : ''} />{st.label} {n}</span>;
              })}
            </span>
          </div>
          <div className="gd-tk-groups">
            {taskRollup.groups.map((g) =>
            <div className="gd-tk-group" key={g.phaseId}>
                <button className="gd-tk-ghead" onClick={() => jump('phase')}>
                  <Icon name="milestone" size={13} color="var(--info)" />
                  <span className="gd-tk-glabel">关联目标</span>
                  <span className="gd-tk-gtitle">{g.phaseTitle}</span>
                  <span className="gd-tk-gcount mono">{g.tasks.length}</span>
                  <Icon name="arrow-right" size={13} color="var(--text-400)" />
                </button>
                <div className="gd-tk-list">
                  {g.tasks.map((t) => {
                  const st = TK_STATUS[t.status] || {};
                  const isBlocked = t.status === 'blocked';
                  // 事务池映射概况：依赖项（前置/下游条数）+ 完成情况（状态/进度）；点击整行下钻事务详情
                  const preN = TK_DEPS.filter(e => e.to === t.id).length;
                  const sucN = TK_DEPS.filter(e => e.from === t.id).length;
                  return (
                    <button type="button" className="gd-tk-item" key={t.id} data-blocked={isBlocked ? 'true' : 'false'}
                      title="查看事务详情（事务说明书 · 依赖 · 沉淀留痕）" onClick={() => setOpenTask(t)}>
                        <span className="gd-tk-lane" style={{ color: st.c, background: st.bg }} title={st.label}>
                          <Icon name={st.icon || 'circle'} size={11} color={st.c} className={st.spin ? 'spin' : ''} />
                        </span>
                        <span className="gd-tk-main">
                          <span className="gd-tk-title">{t.title}</span>
                          <span className="gd-tk-sub">
                            <span className="gd-tk-ai">{t.ai || '待认领'}</span>
                            <span className="gd-tk-imp">重要度 {t.importance}</span>
                            <span className="mono" style={{ color: progColor(t.progress) }}>{t.progress}%</span>
                            {(preN > 0 || sucN > 0) && <span className="gd-tk-dep"><Icon name="git-commit-horizontal" size={11} color="var(--text-400)" />前置 {preN} · 下游 {sucN}</span>}
                            {isBlocked && <span className="gd-tk-bp">{st.label || '卡点'}</span>}
                          </span>
                        </span>
                        <span className="gd-tk-id mono">{t.id}</span>
                        <Icon name="chevron-right" size={14} color="var(--text-400)" />
                      </button>);

                })}
                </div>
              </div>
            )}
          </div>
        </div>
      }

      {canReview &&
      <div className="gd-sec">
          <button className="gd-rel" style={{ borderColor: 'var(--blue-border)', background: 'var(--blue-tint)' }} onClick={() => { onClose(); onNavigate('p-review', { nodeId: reviewId }); }}>
            <span className="gd-lvtag" style={{ color: 'var(--blue-primary)' }}><Icon name="shield-check" size={12} color="var(--blue-primary)" />逐环审核</span>
            <span className="gd-rel-t">进入该要素的「编写 → 审核 → 展示」往返</span>
            <Icon name="arrow-right" size={14} color="var(--blue-primary)" />
          </button>
        </div>
      }
    </Drawer>

      {/* 事务详情二级抽屉：与「执行事务池」同一组件（TpTaskDrawer），传本项目目标域的 tasks/deps 作用域；
          不传 onOpenDag → 不出「查看完整依赖 DAG」按钮（DAG 视图属事务池页）。 */}
      {window.TpTaskDrawer &&
      <window.TpTaskDrawer task={openTask} onClose={() => setOpenTask(null)}
        tasks={window.HOME_MID_TASKS || []} deps={window.HOME_MID_TASK_DEPS || []} />
      }
    </>);

}

/* ---------- 共创成员弹窗 ----------
   点项目主页 Hero 的「共创成员」打开。展示当前项目集的共创成员：是谁 + 能力标签。
   数据与「项目集管理」同源（window.teamCo / CAP_TAGS），此处只读引用，维护仍在项目集管理。
   props：open/onClose；members 共创成员数组（teamCo(pfKey)）；pfName 项目集名；onNavigate 跳项目集管理。 */
function CoCreatorModal({ open, onClose, members, pfName, onNavigate }) {
  React.useEffect(() => {
    const h = e => { if (e.key === 'Escape' && open) onClose(); };
    if (open) { window.addEventListener('keydown', h); refreshIcons(); }
    return () => window.removeEventListener('keydown', h);
  }, [open]);
  if (!open) return null;
  const CAP = window.CAP_TAGS || {};
  return ReactDOM.createPortal((
    <div className="cc-modal-overlay" onClick={onClose}>
      <div className="cc-modal" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="共创成员">
        <header className="cc-modal-head">
          <span className="cc-modal-ico"><Icon name="users-round" size={17} color="var(--success)" /></span>
          <div className="cc-modal-tt">
            <div className="cc-modal-title">共创成员</div>
            <div className="cc-modal-sub">{pfName}{pfName && ' · '}{members.length} 位</div>
          </div>
          <button className="cc-modal-x" onClick={onClose} aria-label="关闭"><Icon name="x" size={18} color="var(--text-500)" /></button>
        </header>
        <div className="cc-modal-body">
          {members.length === 0 ? (
            <div className="cc-empty"><Icon name="users-round" size={24} color="var(--text-400)" />该项目集暂无共创成员</div>
          ) : members.map(m => (
            <div className="cc-mem" key={m.id}>
              <span className="cc-mem-ava">{m.name[0]}</span>
              <div className="cc-mem-main">
                <div className="cc-mem-top">
                  <span className="cc-mem-name">{m.name}</span>
                  <span className="cc-mem-title">{m.grade ? `${m.grade}，${m.position || m.title}` : (m.position || m.title)}</span>
                </div>
                <div className="cc-mem-caps">
                  {(m.caps || []).map(k => {
                    const t = CAP[k] || { label: k, c: 'var(--text-500)', bg: 'var(--canvas)' };
                    return <span className="cc-cap" key={k} style={{ color: t.c, background: t.bg }}>{t.label}</span>;
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  ), document.body);
}

/* ---------- 主组件 · ProjectHome ----------
   状态：loading；detail 当前详情抽屉；activeSec 当前高亮模块（滚动监听）；
     quarter/month = 90 天周期 → 30 天阶段版本（changeQuarter 联动下级；变量名沿用，无季度语义）。
   滚动监听：监听 .content 滚动，根据各 section 的 offsetTop 高亮当前锚点导航项。 */
function ProjectHome({ project, onNavigate, isMother, onDrill }) {
  const [loading, setLoading] = React.useState(true);
  const ver = (project && project.version) || PROJECT_META.version;
  const [detail, setDetail] = React.useState(null);
  const [activeSec, setActiveSec] = React.useState('sec-ideal');
  const [toast, setToast] = React.useState(null);
  // 90 天周期 → 30 天阶段版本 的嵌套版本（动态联动；已去季度化 / 无周层）
  const [quarter, setQuarter] = React.useState('1.0');
  const [month, setMonth] = React.useState('1.1');   // 默认 = 当前进行中的 30 天段（v1.1）
  const changeQuarter = (q) => { setQuarter(q); const ms = MONTHS_OF(q); setMonth((ms[0] || {}).id); };
  const changeMonth = (m) => { setMonth(m); };
  const p = { ...PROJECT_META, ...(project || {}) };
  // DS-09：执行型子项目识别（携 parent_project_id 或 domain）→ 页头加 domain/执行型徽章、显「自身执行进度」、出 up_alignment 面板
  const dm = (window.DOMAIN_META || {})[p.domain];
  // 母项目（规划型）：与子项目共用本页基础版面，仅「截断于中短期 + 额外挂子项目模块」与子项目区分。
  const isMotherMode = !!isMother || p.project_type === 'parent_planning';
  const isSub = !isMotherMode && !!(p.parent_project_id || dm);
  const selfProg = p.prog != null ? p.prog : p.progress;
  // 中短期汇聚进度：由子项目逐级上卷（非母项目自身执行进度）。
  const rollup = window.ds10RollupProg ? window.ds10RollupProg(window.DS10_CHILDREN || []) : selfProg;
  // 中短期详情：母项目不向下展示阶段结项目标（去掉 down，改提示由子项目承载）。
  const midOpen = isMotherMode
    ? (d) => setDetail({ ...d, down: [], note: (d.note ? d.note + ' ' : '') + '母项目止于中短期；其执行由下方「子项目」承载。' })
    : setDetail;
  // 团队成员（与「项目集管理」维护的成员同源）：按项目集解析主创 / 共创。
  const pfKey = ['service', 'fulfill', 'growth', 'data'].includes(p.portfolio) ? p.portfolio : 'fulfill';
  const co = (window.teamCo && window.teamCo(pfKey)) || [];
  // 本项目的主创（可多位）：按名称匹配 OB 项目树拿到其 id，再 projectLeads 上溯到母项目的主创。
  const obp = (window.OB_PROJECTS || []).find(x => x.name === p.name);
  const leads = (window.projectLeads && obp) ? projectLeads(obp.id) : [];
  const [coOpen, setCoOpen] = React.useState(false);

  React.useEffect(() => {const t = setTimeout(() => setLoading(false), 800);return () => clearTimeout(t);}, []);
  React.useEffect(() => {refreshIcons();});

  // 滚动监听：高亮当前模块
  React.useEffect(() => {
    const c = document.querySelector('.content');
    if (!c) return;
    const ids = NAV.map(n => n.id);
    const onScroll = () => {
      let cur = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.offsetTop - 80 <= c.scrollTop) cur = id;
      }
      setActiveSec(cur);
    };
    c.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => c.removeEventListener('scroll', onScroll);
  }, [loading]);

  const NAV = isMotherMode ? [
  { id: 'sec-ideal', label: '理想化状态', icon: 'target' },
  { id: 'sec-users', label: '目标用户', icon: 'users' },
  { id: 'sec-value', label: '核心价值', icon: 'gem' },
  { id: 'sec-mid', label: '中短期目标', icon: 'flag' },
] : [
  { id: 'sec-ideal', label: '理想化状态', icon: 'target' },
  { id: 'sec-users', label: '目标用户', icon: 'users' },
  { id: 'sec-value', label: '核心价值', icon: 'gem' },
  { id: 'sec-mid', label: '中短期目标', icon: 'flag' },
  { id: 'sec-phase', label: '阶段结项目标', icon: 'milestone' }];


  if (loading) return <ProjectHomeSkel project={p} />;

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: p.name }, { label: '项目主页' }]} />

      {/* Hero */}
      <div className="ph-hero">
        <div className="ph-hero-top">
          <div className="ph-hero-id">
            <span className="ph-hero-mark"><Icon name="box" size={24} color="var(--blue-primary)" /></span>
            <div>
              <div className="ph-hero-name">{p.name}</div>
              {isMotherMode && (
                <div className="ph-hero-badges">
                  <span className="ds10-ptype" style={{ color: 'oklch(0.52 0.15 300)', background: 'oklch(0.966 0.020 300)', borderColor: 'oklch(0.86 0.05 300)' }}><Icon name="compass" size={12} color="oklch(0.52 0.15 300)" />规划型 · 母项目</span>
                  <span className="t-micro" style={{ color: 'var(--text-400)', whiteSpace: 'nowrap' }}>战略根基 + 中短期规划 · 执行下沉子项目</span>
                </div>
              )}
              {isSub && (
                <div className="ph-hero-badges">
                  {dm && <span className="ds10-domain" style={{ color: dm.c, background: dm.bg, borderColor: dm.bd }}><Icon name={dm.icon} size={12} color={dm.c} />{dm.label}</span>}
                  <span className="ds10-ptype" style={{ color: 'var(--blue-primary)', background: 'var(--blue-tint)', borderColor: 'var(--blue-border)' }}><Icon name="square-check-big" size={12} color="var(--blue-primary)" />执行型</span>
                </div>
              )}
            </div>
          </div>
          <div className="ph-hero-actions">
            <FeedbackEntry onClick={() => setToast({ msg: '异步反馈入口已打开（演示）' })} />
            <Button variant="primary" icon="git-fork" onClick={() => onNavigate('p-tree')}>进入目标树</Button>
          </div>
        </div>
        <div className="ph-meta">
          <div className="ph-meta-item"><span className="ph-meta-k">健康度</span><span className="ph-meta-v"><span className="ph-health" data-tone={HEALTH_TONE[p.health]}><span className="ph-health-dot" />{p.health}</span></span></div>
          <div className="ph-meta-item"><span className="ph-meta-k">主创</span><span className="ph-meta-v" title={leads.length ? leads.map(l => l.name).join('、') : p.owner}><Icon name="pen-tool" size={15} color="var(--blue-primary)" />{leads.length ? leads[0].name + (leads.length > 1 ? ' 等 ' + leads.length + ' 人' : '') : p.owner}</span></div>
          <button className="ph-meta-item ph-meta-click" onClick={() => setCoOpen(true)}><span className="ph-meta-k">共创成员</span><span className="ph-meta-v"><Icon name="users-round" size={15} color="var(--success)" />{co.length} 位<Icon name="chevron-right" size={14} color="var(--text-400)" /></span></button>
          <div className="ph-meta-item"><span className="ph-meta-k">目标 / 事务数</span><span className="ph-meta-v mono">{p.goals} / {p.tasks}</span></div>
          {/* 近 7 日 AI 自治运行：闭环率 + 自治处置件数（仅执行型；点击跳介入工作台看待拍板事项） */}
          {p.autonomy && !isMotherMode && (
            <button className="ph-meta-item ph-meta-click" onClick={() => onNavigate('p-intervene')} title="近 7 日 AI 自治闭环率与处置量 · 点击去介入工作台">
              <span className="ph-meta-k">AI 自治 · 近 7 日</span>
              <span className="ph-meta-v">
                <Icon name="workflow" size={15} color="var(--success)" />
                <span className="mono" style={{ color: 'var(--success)' }}>{p.autonomy.loop7}</span> 闭环 · <span className="mono">{p.autonomy.handled7}</span> 件
                <Icon name="chevron-right" size={14} color="var(--text-400)" />
              </span>
            </button>
          )}
          <div className="ph-meta-item"><span className="ph-meta-k">累计算力成本</span><span className="ph-meta-v mono">¥{p.cost.toLocaleString('en-US')}</span></div>
          <div className="ph-progress-wrap">
            <Ring value={isMotherMode ? rollup : selfProg} size={58} stroke={6} color={(isMotherMode ? rollup : selfProg) >= 80 ? 'var(--success)' : 'var(--blue-primary)'} />
            <div><div className="ph-meta-k">{isMotherMode ? '中短期汇聚进度' : (isSub ? '自身执行进度' : '整体推进度')}</div></div>
          </div>
        </div>
      </div>

      {/* 向上对齐母项目 · up_alignment 五问（仅执行型子项目） */}
      {!isMotherMode && window.UpAlignmentPanel && <window.UpAlignmentPanel project={p} />}

      {/* 项目简介 · 立项初衷与目标 */}
      <ProjectBrief project={p} />

      {/* 模块画布：实时目标看板已改由「目标树」页面承载，本页不再重复 */}
      <div className="hm-canvas">
        <nav className="hm-rail">
          <div className="hm-rail-items">
            {NAV.map((n) =>
            <button key={n.id} className="hm-rail-item" data-on={activeSec === n.id} onClick={() => scrollToSection(n.id)}>
                <Icon name={n.icon} size={14} color={activeSec === n.id ? 'var(--blue-primary)' : 'var(--text-400)'} />
                <span>{n.label}</span>
              </button>
            )}
          </div>
        </nav>

        <div className="hm-modules">
          <IdealModule onOpen={setDetail} />
          <UsersModule />
          <ValueModule />
          <MidModule quarter={quarter} onChangeQuarter={changeQuarter} onOpen={midOpen} isMother={isMotherMode} onDrill={onDrill} onNavigate={onNavigate} />
          {/* 需求承接已独立为「需求漏斗池」页（路由 p-funnel，见侧栏）——
              评审结论：需求池属于项目本身，不是主页的一个模块。 */}
          {!isMotherMode && (
            <PhaseModule quarter={quarter} month={month} onChangeMonth={changeMonth} onOpen={setDetail} />
          )}
        </div>
      </div>

      <GoalDetail detail={detail} onClose={() => setDetail(null)} onNavigate={onNavigate} />
      <CoCreatorModal open={coOpen} onClose={() => setCoOpen(false)} members={co} pfName={(window.PF_NAME && window.PF_NAME[pfKey]) || ''} onNavigate={onNavigate} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>);

}

function ProjectHomeSkel({ project }) {
  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: project.name }, { label: '项目主页' }]} />
      <Card style={{ padding: 24 }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}><Skel w={44} h={44} r={10} /><div><Skel w={220} h={22} /><Skel w={140} h={14} style={{ marginTop: 8 }} /></div></div>
        <div style={{ display: 'flex', gap: 30, marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--divider)' }}>
          {[0, 1, 2, 3].map((i) => <div key={i}><Skel w={60} h={11} /><Skel w={90} h={16} style={{ marginTop: 8 }} /></div>)}
        </div>
      </Card>
      <Card style={{ padding: 20, marginTop: 16 }}>
        <Skel w={200} h={16} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 12, marginTop: 16 }}>
          {[0, 1, 2, 3, 4].map((i) => <Skel key={i} w="100%" h={120} r={10} />)}
        </div>
      </Card>
    </div>);

}

Object.assign(window, { ProjectHome, PROJECT_META, GoalDetail });