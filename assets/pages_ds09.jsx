/* ============================================================
   DS-09 · 母 / 子两层项目工作台（两套版面）— pages_ds09.jsx
   ------------------------------------------------------------
   页面契约（上游 / 下游 / 数据流 / 后端契约点）：
     · 上游：DS-10 外壳（pages_ds10_scope.jsx）。母 / 子由 ScopeContext.subPid 决定渲染哪套版面：
            subPid 为空 → 母版面（MotherWorkbench / MotherGoalTree，截断到中短期）；
            subPid 存在 → 子版面（ProjectHome / GoalTreeBook，完整五层 + up_alignment）。
     · 下游：节点点入 → p-review（逐环审核）/ GoalDetail 详情抽屉；子项目卡「下钻」→ App.drillToSub。
     · 数据流：本文件提供 canon mock（母：三根基 + 中短期V1.0 + 子项目列表；子：up_alignment 五问）；
              五层执行数据沿用既有 HOME_* / GOAL_TREE，不另造平行模型。
     · 后端契约点（标 ⚠后端契约）：项目树 / 目标节点 / 上下对齐接口。

   去重：本文件整页替换旧的「单层 p-home/p-tree」。母 p-home/p-tree = 本文件的
        MotherWorkbench / MotherGoalTree；子 p-home/p-tree = 既有 ProjectHome / GoalTreeBook
        （由本文件补：子页头 domain/执行型 + 自身进度 + UpAlignmentPanel；子树补四级版本号）。
   ============================================================ */

/* ------------------------------------------------------------
   数据模型（JSDoc @typedef · canon 固定枚举逐字照用）
   ------------------------------------------------------------ */

/**
 * 项目实体（母 / 子共用，靠 project_type + parent_project_id 自引用区分层级）。
 * @typedef {Object} Project
 * @property {string} id
 * @property {string} name
 * @property {'parent_planning'|'child_execution'} project_type  parent_planning=规划型/母；child_execution=执行型/子
 * @property {string|null} parent_project_id  母=null；子=母 id（自引用）
 * @property {'operation'|'rd'|'business'|null} domain  运营 / 研发 / 商务；规划型母无单一域=null
 * @property {string=} mid_term_node_id  ⚠后端契约：子项目派生自母项目的哪条中短期节点 id
 */

/**
 * 目标节点（五层目标体系 + 四级版本号 + 五态色标）。
 * @typedef {Object} GoalNode
 * @property {'ideal'|'value'|'users'|'mid'|'phase'} level
 *           理想化状态 / 核心价值 / 目标用户（三根基，无版本号）｜ 中短期 / 阶段
 * @property {number} version_major  大版本（中短期=1 起）
 * @property {number} version_minor  小版本（阶段；中短期恒为 0）
 * @property {number} version_patch  补丁版本（周；中短期/阶段恒为 0）
 * @property {string} version_label  显示版本号：中短期 V1.0 / 阶段 V1.x / 周 V1.x.y（三根基为空）
 * @property {string=} up_ref_node_id  承接的上层节点 id
 * @property {Object=} up_alignment    向上对齐母项目的五问（仅子项目顶层节点携带）
 */

/* NODE_STATUS（五态色标）在 pages_b3_tree.jsx 已 canon 定义并挂 window：
   { drafting 编写中 / review 审核中 / shown 已展示 / kapian 卡点 / accepted 已验收 }。本文件直接复用。 */

/* ------------------------------------------------------------
   版本规则（canon 固定）：纯函数生成四级版本号
   三根基 ideal/value/users → 无版本号；中短期 V1.0；阶段 V1.x（周计划层已移除）
   ------------------------------------------------------------ */
function ds09VersionLabel(node) {
  if (!node || ['ideal', 'value', 'users'].includes(node.level)) return null; // 三根基无版本号
  const M = node.version_major != null ? node.version_major : 1;
  if (node.level === 'mid') return `V${M}.0`;
  if (node.level === 'phase') return `V${M}.${node.version_minor != null ? node.version_minor : 1}`;
  return null;
}

/* ------------------------------------------------------------
   母 mock：三根基（无版本号） + 中短期目标 V1.0（五态色标 + 子项目汇聚进度）
   主题：智能履约调度中台（与 HOME_* / GOAL_TREE / DS10_* 同源）。
   ⚠后端契约：换为后端「目标节点树（截断中短期）」接口。
   ------------------------------------------------------------ */
const THREE_PILLARS = [
  { level: 'ideal', icon: 'target', title: '理想化状态', status: 'shown',
    summary: '履约调度由系统自驱：常规派单 / 改派自动执行，时效稳定 < 4h、单均成本下降 ≥ 15%、异常自愈率 ≥ 90%，人工仅处置例外。' },
  { level: 'value', icon: 'gem', title: '核心价值', status: 'shown',
    summary: '把调度从「人盯人」升级为「系统自驱」，释放调度人力；时效与成本双优改善单位经济模型；沉淀可复用的智能调度中台能力。' },
  { level: 'users', icon: 'users', title: '目标用户', status: 'shown',
    summary: '区域履约调度团队（转为审核 + 例外处置）、履约运营负责人（关注时效 / 成本 / 风险）、一线履约人员（接收更合理的调度指令）。' },
];

/** @type {GoalNode[]} 母项目中短期目标（截断到此层；阶段 / 周 / 事务下沉子项目执行）。 */
const MOTHER_MID = [
  { id: 'm-mid-a', level: 'mid', version_major: 1, version_minor: 0, version_patch: 0, status: 'shown', rollup: 78, owner: '何沛', up_ideal: '区域履约时效稳定 < 4h',
    title: '调度时效提升 30%', def: '本 90 天周期将区域履约平均时效较立项基线提升 30%，对应理想化状态的「时效优」分支。执行由「区域运力实时调度」「调度算法灰度引擎」承载。',
    carriedBy: ['P-0137-OP', 'P-0137-RD'] },
  { id: 'm-mid-c', level: 'mid', version_major: 1, version_minor: 0, version_patch: 0, status: 'accepted', rollup: 88, owner: '黄世彪', up_ideal: '异常调度具备自愈能力，自愈率 ≥ 90%',
    title: '异常调度自愈率 ≥ 90%', def: '对超时 / 失败 / 资源抖动具备自动识别与自愈闭环，自愈率稳定不低于 90%。执行由「履约异常自愈中心」承载。',
    carriedBy: ['P-0137-OP2'] },
  { id: 'm-mid-b', level: 'mid', version_major: 1, version_minor: 0, version_patch: 0, status: 'review', rollup: 54, owner: '周岚', up_ideal: '单均调度成本较立项基线下降 ≥ 15%',
    title: '单均调度成本下降 15%', def: '在保障时效的前提下，将单均调度成本较立项基线下降 ≥ 15%。执行由「承运商商务结算」承载。',
    carriedBy: ['P-0137-BZ'] },
  { id: 'm-mid-d', level: 'mid', version_major: 1, version_minor: 0, version_patch: 0, status: 'drafting', rollup: 32, owner: '张威虎', up_ideal: '履约调度全面智能化',
    title: '目标—事务自动联动，进度自动沉淀', def: '事务完成自动回写目标进度，建立子母目标继承关系，让母项目及时了解目标实现是否存在风险。尚未分派子项目执行。',
    carriedBy: [] },
  { id: 'm-mid-e', level: 'mid', version_major: 1, version_minor: 0, version_patch: 0, status: 'kapian', rollup: 18, owner: '何沛', up_ideal: '沉淀可复用的智能调度中台能力',
    title: '调度中台能力沉淀与外溢', def: '将调度算法、异常自愈、归因分析沉淀为可复用中台能力。能力边界与对外接口定义未达成一致，已标卡点待母项目裁定。',
    carriedBy: [] },
];

/* ------------------------------------------------------------
   子 mock：向上对齐母项目 · up_alignment 五问（canon 固定五问）
   ⚠后端契约：换为后端「子项目立项 / 对齐校验」接口。
   ------------------------------------------------------------ */
const UP_ALIGN_Q = [
  { k: 'objective', label: '目标承接', icon: 'target' },
  { k: 'boundary',  label: '边界',     icon: 'square-dashed' },
  { k: 'resource',  label: '资源',     icon: 'package' },
  { k: 'cadence',   label: '交付节奏', icon: 'calendar-clock' },
  { k: 'check',     label: '对齐校验', icon: 'git-compare-arrows' },
];

/** up_alignment：以子项目 id 为键。from = 派生来源母项目中短期节点（含 V1.0）。 */
const UP_ALIGNMENT = {
  'P-0137-OP': {
    from: { mid_id: 'm-mid-a', title: '调度时效提升 30%', version_label: 'V1.0' },
    answers: {
      objective: '承接母项目中短期目标 V1.0「调度时效提升 30%」，负责区域运力实时匹配与改派，端到端时效稳定 < 4h。',
      boundary: '只做区域内运力调度与改派；跨区域合流、算法模型训练不在本子项目范围（由灰度引擎承载）。',
      resource: '母项目分配实时路况数据源 + 调度算法 Agent ×2 + 推理算力额度 ¥120k/月。',
      cadence: '周维度向母项目回卷汇聚进度；阶段（月）结项时提交验收报告至母中短期节点。',
      check: '以「调度命中率 ↑20% / 时效 < 4h」为对齐校验口径，未达标自动回灌母项目介入工作台。',
    },
  },
  'P-0137-OP2': {
    from: { mid_id: 'm-mid-c', title: '异常调度自愈率 ≥ 90%', version_label: 'V1.0' },
    answers: {
      objective: '承接母项目中短期目标 V1.0「异常调度自愈率 ≥ 90%」，建设异常检测—自愈闭环。',
      boundary: '聚焦异常识别与自愈策略；不负责常规派单逻辑，异常上抛后的人工裁量归属运营。',
      resource: '母项目分配风控建模 Agent + 历史异常样本库 + 标注算力额度 ¥60k/月。',
      cadence: '双周同步自愈率曲线；阶段结项提交自愈覆盖率与误报率验收。',
      check: '以「全域自愈率 ≥ 90% 且误报率 < 5%」为对齐口径，连续两周劣化触发对齐校验复盘。',
    },
  },
  'P-0137-RD': {
    from: { mid_id: 'm-mid-a', title: '调度时效提升 30%', version_label: 'V1.0' },
    answers: {
      objective: '承接母项目中短期目标 V1.0「调度时效提升 30%」的算法侧，提供可灰度、可回滚的调度算法引擎。',
      boundary: '只做算法迭代与灰度放量；数据接入与一线指令下发由运营子项目承载。',
      resource: '母项目分配 GPU 训练额度 + 调度算法 Agent + A/B 实验台。',
      cadence: '以「迭代周期 < 1 周」节奏交付灰度版本，月度向母项目汇报效果归因。',
      check: '以「灰度组时效较对照组提升幅度」为对齐口径，效果不显著则回滚并复盘。',
    },
  },
  'P-0137-BZ': {
    from: { mid_id: 'm-mid-b', title: '单均调度成本下降 15%', version_label: 'V1.0' },
    answers: {
      objective: '承接母项目中短期目标 V1.0「单均调度成本下降 15%」的商务侧，自动化承运商对账与结算。',
      boundary: '负责对账 / 结算自动化；运力定价策略不在范围，由商务策略另行决策。',
      resource: '母项目分配对账 Agent + 承运商数据接口 + 财务网关额度。',
      cadence: '按结算周期（月）交付对账自动化率，季度汇总成本下降贡献。',
      check: '以「对账自动化率 ≥ 95% 且差错率 < 0.5%」为对齐口径，差错超阈值回灌介入工作台。',
    },
  },
};

/* ------------------------------------------------------------
   子树版本号映射：从既有 HOME_* 派生，供 GoalTreeBook 节点显示。
   阶段属月版本（1.1/1.2…）；周计划层已移除，无 patch 级。
   ------------------------------------------------------------ */
const PHASE_MONTH = {}; // phaseId → 月版本键 '1.1'
Object.entries((window.HOME_PHASE && window.HOME_PHASE.byVer) || {}).forEach(([mk, v]) =>
  (v.items || []).forEach((p) => { PHASE_MONTH[p.id] = mk; }));
/** 子树节点四级版本号：node = { level, raw }（GoalTreeBook 构建结构）。 */
function ds09SubTreeVer(node) {
  if (!node) return null;
  if (node.level === 'mid') return 'V1.0';
  if (node.level === 'phase') { const mk = PHASE_MONTH[node.raw && node.raw.id]; return mk ? 'V' + mk : 'V1.x'; }
  return null; // 理想化状态(无) / 事务(无)
}

/* ------------------------------------------------------------
   共享小件
   ------------------------------------------------------------ */
/* 五态色标 pill（读 canon NODE_STATUS）。 */
function StatusPill({ status, size = 'md' }) {
  const NS = window.NODE_STATUS || {};
  const st = NS[status] || NS.drafting || { label: status, c: 'var(--text-500)', bg: 'var(--neutral-bg)', icon: 'circle' };
  return (
    <span className={`m9-stpill${size === 'sm' ? ' sm' : ''}`} style={{ color: st.c, background: st.bg }}>
      <Icon name={st.icon} size={size === 'sm' ? 11 : 12} color={st.c} className={st.spin ? 'spin' : ''} />{st.label}
    </span>
  );
}
/* 版本号片（四级版本号；三根基传 null 不渲染）。 */
function VerTag({ label }) {
  if (!label) return null;
  return <span className="m9-vertag mono">{label}</span>;
}

/* ============================================================
   页面 A · 母项目工作台（规划型，截断中短期）— MotherWorkbench（母 p-home）
   ============================================================ */
function MotherWorkbench({ project, scope, onDrill }) {
  const M = window.DS10_MOTHER;
  // hero 身份从「进入的项目」对应的 OB 记录派生（id / 北极星目标 / 负责人 / 健康度），
  // 不再写死示例项目 P-0137。深层中短期目标树 / 子项目仍为内置样板（mock 仅此一个母项目有完整子树）。
  const ob = (window.OB_PROJECTS || []).find(x => x.id === (project && project.id)) || null;
  const mother = { ...M,
    name: (project && project.name) || M.name,
    id: (project && project.id) || M.id,
    owner: ob ? ob.owner : M.owner,
    north: ob ? ob.gt : M.north,
    pf: (project && project.pf) || M.pf,
    cycle: M.cycle,
  };
  const HEALTH_TONE = { '健康': 'success', '关注': 'warning', '卡点': 'danger' };
  const motherHealth = ob ? ob.health : '健康';
  const children = window.DS10_CHILDREN || [];
  const rollup = window.ds10RollupProg(children);
  const ptM = (window.PTYPE_META || {}).parent_planning;
  const DM = window.DOMAIN_META || {};
  const charter = (window.CHARTER_DOCS || {})['sched'];
  const [briefOpen, setBriefOpen] = React.useState(false);
  const [drilling, setDrilling] = React.useState(null);
  const [planMid, setPlanMid] = React.useState(null);     // 打开「规划子项目」抽屉的中短期目标
  const [reviewMid, setReviewMid] = React.useState(null); // 打开「联动复盘」抽屉的中短期目标

  React.useEffect(() => { refreshIcons(); });

  const drill = (child) => {
    if (drilling) return;
    setDrilling(child.id);
    setTimeout(() => { onDrill && onDrill(child); }, 340);
  };

  // 子项目按 domain 分组（运营 / 研发 / 商务）
  const DOMAIN_ORDER = ['operation', 'rd', 'business'];
  const grouped = DOMAIN_ORDER.map((d) => ({ domain: d, items: children.filter((c) => c.domain === d) })).filter((g) => g.items.length);

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: mother.name }, { label: '总览' }]} />

      {/* ===== 项目头 ===== */}
      <div className="m9-hero">
        <div className="m9-hero-top">
          <div className="m9-hero-id">
            <span className="m9-hero-mark" style={{ background: ptM.bg }}><Icon name={ptM.icon} size={24} color={ptM.c} /></span>
            <div className="m9-hero-idmain">
              <div className="m9-hero-namerow">
                <span className="m9-hero-name">{mother.name}</span>
                <span className="ds10-ptype" style={{ color: ptM.c, background: ptM.bg, borderColor: ptM.bd }}>
                  <Icon name={ptM.icon} size={12} color={ptM.c} />规划型
                </span>
                <span className="m9-cyclechip"><Icon name="calendar-range" size={11} color="var(--text-500)" />{mother.cycle || '6–12 月规划周期'}</span>
              </div>
              <div className="m9-hero-sub"><span className="mono">{mother.id}</span><span>·</span><span>北极星 {mother.north}</span><span>·</span><span>负责人 {mother.owner}</span></div>
            </div>
          </div>
          <div className="m9-hero-health">
            <span className="m9-health" data-tone={HEALTH_TONE[motherHealth] || 'success'}><span className="m9-health-dot" />{motherHealth}</span>
          </div>
        </div>

        {/* 中短期汇聚进度（来自子项目逐级上卷，非自身执行进度） */}
        <div className="m9-rollup">
          <div className="m9-rollup-head">
            <span className="m9-rollup-label"><Icon name="git-merge" size={14} color="var(--blue-primary)" />中短期目标 · 子项目汇聚进度</span>
            <span className="m9-rollup-meta t-micro">由 {children.length} 个执行型子项目逐级上卷</span>
            <span className="mono m9-rollup-val">{rollup}%</span>
          </div>
          <div className="m9-bar lg"><span className="m9-bar-fill" style={{ width: `${rollup}%`, background: ptM.c }} /></div>
        </div>

        {/* 立项章程摘要折叠区 */}
        {charter && (
          <div className={`m9-charter${briefOpen ? ' open' : ''}`}>
            <div className="m9-charter-head">
              <span className="m9-charter-ico"><Icon name="scroll-text" size={15} color="var(--blue-primary)" /></span>
              <span className="m9-charter-title">立项章程摘要</span>
            </div>
            <p className="m9-charter-purpose">{charter.purpose}</p>
            {briefOpen && (
              <div className="m9-charter-objs">
                {charter.objectives.map((o, i) => (
                  <div className="m9-charter-obj" key={i}>
                    <span className="m9-charter-obj-k">{o.goal}</span>
                    <span className="m9-charter-obj-v">
                      <span className="mono">{o.baseline}</span><Icon name="arrow-right" size={12} color="var(--text-400)" /><span className="mono m9-charter-obj-t">{o.target}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
            <button className="m9-charter-more" onClick={() => setBriefOpen((o) => !o)}>
              {briefOpen ? '收起立项指标' : '展开立项指标'}<Icon name={briefOpen ? 'chevron-up' : 'chevron-down'} size={14} color="var(--blue-primary)" />
            </button>
          </div>
        )}
      </div>

      <StatusBar tone="info" icon="layers" title="母项目工作台 · 规划型（截断中短期）">
        母项目只承载 <b>理想化状态 / 目标用户 / 核心价值 + 中短期目标</b>，<b>无版本概念</b>（6–12 月规划周期只复盘与推进）；阶段 / 周 / 事务 / 审核 / 验收等执行细节与版本都下沉子项目层。未分派的中短期目标点「规划子项目」走备选池 → 阈值门槛 → 立项；已承载的点「联动复盘」看子项目进度回灌。
      </StatusBar>

      {/* ===== ① 三根基并行区（无版本号） ===== */}
      <section className="m9-sec">
        <div className="m9-sec-head">
          <span className="m9-sec-idx">①</span>
          <h2 className="m9-sec-title">战略目标 · 理想化状态 / 目标用户 / 核心价值</h2>
          <span className="m9-sec-note"><Icon name="hash" size={12} color="var(--text-400)" />三者无版本号</span>
        </div>
        <div className="m9-pillars">
          {THREE_PILLARS.map((p) => (
            <div className="m9-pillar" key={p.level}>
              <div className="m9-pillar-head">
                <span className="m9-pillar-ico"><Icon name={p.icon} size={18} color="var(--blue-primary)" /></span>
                <span className="m9-pillar-level">{p.title}</span>
                <StatusPill status={p.status} size="sm" />
              </div>
              <p className="m9-pillar-text">{p.summary}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ===== ② 中短期目标区（V1.0 + 五态色标） ===== */}
      <section className="m9-sec">
        <div className="m9-sec-head">
          <span className="m9-sec-idx">②</span>
          <h2 className="m9-sec-title">中短期目标</h2>
          <span className="m9-sec-note"><Icon name="hash" size={12} color="var(--text-400)" />无版本号 · 只复盘与进度推进</span>
        </div>
        <div className="m9-midlist">
          {MOTHER_MID.map((m, i) => {
            const carried = (m.carriedBy || []).map((id) => children.find((c) => c.id === id)).filter(Boolean);
            return (
              <div className="m9-midrow" key={m.id} data-kapian={m.status === 'kapian'}>
                <span className="m9-midrow-idx mono">{String(i + 1).padStart(2, '0')}</span>
                <div className="m9-midrow-main">
                  <div className="m9-midrow-title">{m.title}</div>
                  <div className="m9-midrow-meta">
                    <span className="m9-midrow-up"><Icon name="corner-left-up" size={12} color="var(--text-400)" />承接 {m.up_ideal}</span>
                    <span className="m9-midrow-owner"><span className="m9-ava">{m.owner[0]}</span>{m.owner}</span>
                  </div>
                </div>
                <div className="m9-midrow-side">
                  <StatusPill status={m.status} />
                  <div className="m9-midrow-prog">
                    <div className="m9-bar"><span className="m9-bar-fill" style={{ width: `${m.rollup}%`, background: window.progColor(m.rollup) }} /></div>
                    <span className="mono m9-midrow-pct" style={{ color: window.progColor(m.rollup) }}>{m.rollup}%</span>
                  </div>
                  <span className="m9-midrow-carry t-micro">
                    {carried.length
                      ? <button type="button" className="m9-midact" data-kind="review" onClick={() => setReviewMid(m.id)}>
                          <Icon name="git-merge" size={12} color="var(--blue-primary)" />联动复盘 · {carried.length} 子项目承载<Icon name="chevron-right" size={13} color="var(--text-400)" />
                        </button>
                      : <button type="button" className="m9-midact" data-kind="plan" onClick={() => setPlanMid(m.id)}>
                          <Icon name="git-fork" size={12} color="var(--ai)" />规划子项目 · 备选池<Icon name="chevron-right" size={13} color="var(--text-400)" />
                        </button>}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="m9-boundary">
          <Icon name="minus" size={15} color="var(--text-400)" />
          母项目止于中短期规划，执行由子项目承载
          <Icon name="minus" size={15} color="var(--text-400)" />
        </div>
      </section>

      {/* ===== ③ 子项目列表区（按 domain 分组） ===== */}
      <section className="m9-sec">
        <div className="m9-sec-head">
          <span className="m9-sec-idx">③</span>
          <h2 className="m9-sec-title">子项目 · 执行型</h2>
          <span className="m9-sec-note"><Icon name="layout-grid" size={12} color="var(--text-400)" />按领域分组 · {children.length} 个</span>
        </div>
        <div className="m9-domaingrps">
          {grouped.map((g) => {
            const dm = DM[g.domain];
            return (
              <div className="m9-domaingrp" key={g.domain}>
                <div className="m9-domaingrp-head">
                  <span className="ds10-domain" style={{ color: dm.c, background: dm.bg, borderColor: dm.bd }}>
                    <Icon name={dm.icon} size={12} color={dm.c} />{dm.label}
                  </span>
                  <span className="m9-domaingrp-n mono">{g.items.length}</span>
                  <span className="m9-domaingrp-rule" />
                </div>
                <div className="m9-childgrid">
                  {g.items.map((c) => {
                    const isDrill = drilling === c.id;
                    return (
                      <div className="m9-child" key={c.id} data-drill={isDrill} style={{ '--dm-c': dm.c, '--dm-bd': dm.bd }}>
                        <span className="m9-child-rail" style={{ background: dm.c }} />
                        <div className="m9-child-top">
                          <span className="m9-child-name">{c.name}</span>
                          <span className="ds10-cexec"><Icon name="square-check-big" size={11} color="var(--blue-primary)" />执行型</span>
                        </div>
                        <div className="m9-child-meta"><span className="mono">{c.id}</span><span className="m9-vertag mono">{c.version}</span></div>
                        <div className="m9-child-gt"><Icon name="target" size={12} color="var(--text-400)" />{c.gt}</div>
                        <div className="m9-child-prog">
                          <span className="t-micro">汇聚进度</span>
                          <div className="m9-bar"><span className="m9-bar-fill" style={{ width: `${c.prog}%`, background: dm.c }} /></div>
                          <span className="mono m9-child-pct">{c.prog}%</span>
                        </div>
                        <button type="button" className="m9-drill" disabled={isDrill} onClick={() => drill(c)}>
                          {isDrill ? <><Icon name="loader-2" size={15} color="#fff" className="spin" />切换中…</> : <>下钻到子项目<Icon name="arrow-right" size={15} color="#fff" /></>}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 规划抽屉（待分派中短期目标）：备选池 → 前置分析 → 阈值门槛 → 组织驱动闸 */}
      <PlanningDrawer midId={planMid} onClose={() => setPlanMid(null)} onNavigate={onNavigate} />
      {/* 联动复盘抽屉（已承载中短期目标）：子项目进度回灌 → 复盘结论 → 同步触发三根基 */}
      <ReviewDrawer midId={reviewMid} onClose={() => setReviewMid(null)} onDrill={onDrill} children_={children} />
    </div>
  );
}

/* ============================================================
   规划抽屉 · PlanningDrawer（母工作台「规划子项目」入口）
   ------------------------------------------------------------
   作用：把一条「中短期目标」交给项目负责人 AI 员工的「中短期目标拆解」技能，
        AI 结合项目全文 + 公司战略预拆解出若干「候选子项目」（名称/方向/定义/拆解理由）；
        母项目负责人在此逐条确认边界——
          · 拆对 → 「确认入池」，候选进入备选池开始多维分析；
          · 拆错 → 「删除」并写一句反馈，反馈沉淀进项目集「拆解记忆」，AI 下次拆解前先读取、越拆越准。
   输入 props：midId（中短期目标 id）/ onClose / onNavigate（跳备选池）。
   数据：window.planningForMid(midId) → { skill, basis, candidates, memory }（pages_ds11_planning_data.jsx）。
   状态机（仅前端演示，⚠后端契约：确认入池 / 删除反馈沉淀走后端）：
        acts[candId] : pending → pooled | deleted；delId 标记正在写删除反馈的候选。
   ============================================================ */
function PlanningDrawer({ midId, onClose, onNavigate }) {
  const TODAY = '2026-06-09';
  const pack = (window.planningForMid && window.planningForMid(midId)) || null;
  const DM = window.DOMAIN_META || {};
  const PRE = window.PRE_DIMS || [];

  const [acts, setActs] = React.useState({});     // candId -> 'pooled' | 'deleted'
  const [delId, setDelId] = React.useState(null); // 正在写删除反馈的候选 id
  const [fbText, setFbText] = React.useState('');  // 删除反馈输入
  const [fbMap, setFbMap] = React.useState({});    // candId -> 已提交的删除反馈（展示用）
  const [memory, setMemory] = React.useState([]);  // 实时拆解记忆（新删的反馈前插）

  // 切换中短期目标时整体重置交互状态，并以该规划包的历史记忆为初始
  React.useEffect(() => {
    setActs({}); setDelId(null); setFbText(''); setFbMap({});
    setMemory(pack ? pack.memory.slice() : []);
  }, [midId]); // eslint-disable-line
  React.useEffect(() => { refreshIcons(); });

  if (!pack) return <Drawer open={!!midId} onClose={onClose} width={640} title="规划子项目" />;

  const cands = pack.candidates;
  const pooled = cands.filter((c) => acts[c.id] === 'pooled').length;
  const deleted = cands.filter((c) => acts[c.id] === 'deleted').length;
  const pending = cands.length - pooled - deleted;

  const confirmPool = (id) => setActs((a) => ({ ...a, [id]: 'pooled' }));
  const startDelete = (id) => { setDelId(id); setFbText(''); };
  const cancelDelete = () => { setDelId(null); setFbText(''); };
  // 删除 = 标记 deleted + 把反馈沉淀进记忆（人机共识沉淀的关键动作）
  const commitDelete = (c) => {
    const text = fbText.trim();
    if (!text) return;
    setActs((a) => ({ ...a, [c.id]: 'deleted' }));
    setFbMap((m) => ({ ...m, [c.id]: text }));
    setMemory((m) => [{ id: 'MEM-NEW-' + c.id, note: text, by: '你', at: TODAY, from: c.name, fresh: true }, ...m]);
    setDelId(null); setFbText('');
  };

  return (
    <Drawer open={!!midId} onClose={onClose} width={640}
      icon={{ name: 'git-fork', color: 'var(--ai)' }}
      title="规划子项目 · 拆解中短期目标"
      sub={pack.midTitle}>

      {/* AI 技能横幅：谁、用什么技能、拆出几个、要你做什么 */}
      <div className="pd-aiskill">
        <span className="pd-aiskill-ava"><Icon name="sparkles" size={16} color="#fff" /></span>
        <div className="pd-aiskill-main">
          <div className="pd-aiskill-line"><strong>{pack.skill.by}</strong> 用「{pack.skill.name}」技能读完项目全文与公司战略，预拆解出 <b>{cands.length}</b> 个候选子项目</div>
          <div className="pd-aiskill-sub">请逐条确认边界：拆对了「确认入池」开始多维分析；拆错了「删除」并写一句反馈，AI 会记住、下次不再这样拆。</div>
        </div>
        <span className="pd-aiskill-time mono">{pack.decomposedAt}</span>
      </div>

      {/* 拆解依据：AI 这次读了哪些上下文 */}
      <div className="pd-basis">
        <div className="pd-basis-head"><Icon name="layers" size={13} color="var(--text-500)" />本次拆解依据</div>
        <div className="pd-basis-list">
          {pack.basis.map((b, i) => (
            <div className="pd-basis-item" key={i}>
              <Icon name={b.icon} size={13} color="var(--text-400)" />
              <span className="pd-basis-label">{b.label}</span>
              <span className="pd-basis-note">{b.note}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 进度计数 */}
      <div className="pd-tally">
        <span className="pd-tally-item" data-tone="ai" data-dim={pending === 0}><Icon name="circle-dashed" size={13} color="var(--ai)" />待确认 {pending}</span>
        <span className="pd-tally-item" data-tone="ok" data-dim={pooled === 0}><Icon name="check-circle-2" size={13} color="var(--success)" />已入池 {pooled}</span>
        <span className="pd-tally-item" data-tone="mute" data-dim={deleted === 0}><Icon name="trash-2" size={13} color="var(--text-400)" />已删除 {deleted}</span>
      </div>

      {/* 候选列表 */}
      <div className="pd-cands">
        {cands.map((c) => {
          const dm = DM[c.domain] || {};
          const state = acts[c.id] || 'pending';
          const deleting = delId === c.id;
          return (
            <div className="pd-cand2" key={c.id} data-state={state}>
              <div className="pd-cand2-head">
                <span className="pd-cand2-name">{c.name}</span>
                {dm.label && <span className="ds10-domain" style={{ color: dm.c, background: dm.bg, borderColor: dm.bd }}><Icon name={dm.icon} size={10} color={dm.c} />{dm.label}</span>}
                <span className="mono pd-cand2-id">{c.id}</span>
              </div>
              <div className="pd-cand2-def">{c.definition}</div>
              <div className="pd-cand2-why"><Icon name="sparkles" size={12} color="var(--ai)" /><span><b>AI 拆解理由 ·</b> {c.rationale}</span></div>

              {state === 'pending' && !deleting && (
                <div className="pd-cand2-acts">
                  <button type="button" className="pd-btn pd-btn-pool" onClick={() => confirmPool(c.id)}><Icon name="check" size={14} color="#fff" />确认入池</button>
                  <button type="button" className="pd-btn pd-btn-del" onClick={() => startDelete(c.id)}><Icon name="trash-2" size={14} color="var(--text-500)" />删除</button>
                </div>
              )}

              {deleting && (
                <div className="pd-delfb">
                  <div className="pd-delfb-q"><Icon name="message-square-text" size={13} color="var(--warning)" />这条拆错在哪？写一句，AI 会记住、下次不往这个方向拆</div>
                  <textarea className="pd-delfb-ta" value={fbText} autoFocus rows={2}
                    placeholder="例：这是纯可视化能力，应并入对应执行项目，不单独立项。"
                    onChange={(e) => setFbText(e.target.value)} />
                  <div className="pd-delfb-acts">
                    <button type="button" className="pd-btn pd-btn-confirmdel" disabled={!fbText.trim()} onClick={() => commitDelete(c)}><Icon name="trash-2" size={13} color="#fff" />沉淀并删除</button>
                    <button type="button" className="pd-btn pd-btn-ghost" onClick={cancelDelete}>取消</button>
                  </div>
                </div>
              )}

              {state === 'pooled' && (
                <div className="pd-cand2-state pd-pooled">
                  <Icon name="check-circle-2" size={14} color="var(--success)" />
                  <span>已入池 · 已启动多维分析（{PRE.map((d) => d.label).join(' / ')}），达门槛后自动立项</span>
                </div>
              )}

              {state === 'deleted' && (
                <div className="pd-cand2-state pd-deleted">
                  <Icon name="trash-2" size={14} color="var(--text-400)" />
                  <div className="pd-deleted-main">
                    <span>已删除 · 反馈已沉淀为拆解记忆</span>
                    {fbMap[c.id] && <span className="pd-deleted-fb">「{fbMap[c.id]}」</span>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 拆解记忆：人机共识的沉淀，AI 下次拆解先读 */}
      <div className="pd-memory">
        <div className="pd-memory-head">
          <Icon name="brain" size={14} color="var(--ai)" />
          <span>拆解记忆 · 项目集</span>
          <span className="pd-memory-count">{memory.length}</span>
        </div>
        <div className="pd-memory-list">
          {memory.map((m) => (
            <div className="pd-memory-item" key={m.id} data-fresh={!!m.fresh}>
              <Icon name={m.fresh ? 'sparkles' : 'check'} size={12} color={m.fresh ? 'var(--ai)' : 'var(--text-400)'} />
              <div className="pd-memory-body">
                <div className="pd-memory-note">{m.note}</div>
                <div className="pd-memory-meta">
                  {m.fresh && <span className="pd-memory-new">本次新增</span>}
                  <span>{m.by}</span><span className="mono">{m.at}</span>
                  {m.from && <span className="pd-memory-from">源自「{m.from}」</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="pd-memory-foot"><Icon name="info" size={12} color="var(--text-400)" />这些是你历次纠偏沉淀的边界共识，AI 每次拆解前都会先读取——人机共识越积越多，拆解越来越准。</div>
      </div>

      <button type="button" className="pd-jump" onClick={() => { onClose && onClose(); onNavigate && onNavigate('pool'); }}>
        <Icon name="arrow-up-right" size={14} color="var(--blue-primary)" />确认入池的候选将进入「项目备选池」做多维分析与门槛校验
      </button>
    </Drawer>
  );
}

/* ============================================================
   联动复盘抽屉 · ReviewDrawer（母工作台「联动复盘」入口 · 人机协作决策）
   消费 pages_ds11_planning_data.jsx 的 reviewForMid：子项目进度回灌 + AI 复盘结论草案 + 连带复盘建议。
   人机交互逻辑（母项目主创要做的事）：
     子项目把进度反馈回灌中短期目标 → AI（项目负责人）汇总成「复盘结论草案」并「建议连带复盘」哪几项战略根基；
     主创在此 ① 看子项目信号（可下钻）② 对 AI 的复盘结论：采纳并更新中短期目标进度 / 退回重拟（写一句意见）
     ③ 勾选确认要连带触发的「理想化状态 / 核心价值 / 目标用户」复盘。确认后进度更新 + 连带复盘被触发。
   状态机（仅前端演示，⚠后端契约：采纳更新进度 / 退回重拟 / 触发连带复盘走后端）：
     decision: null → 'adopted' | 'returned'；triggers: Set（初始 = AI 建议 syncTriggers）；returning/returnText 退回意见。
   ============================================================ */
function ReviewDrawer({ midId, onClose, onDrill, children_ }) {
  const pack = (window.reviewForMid && window.reviewForMid(midId)) || null;
  const PM = window.PILLAR_META || {};
  const TREND = {
    up:   { icon: 'trending-up',   c: 'var(--success)', label: '向好' },
    flat: { icon: 'minus',         c: 'var(--text-500)', label: '持平' },
    risk: { icon: 'trending-down', c: 'var(--danger)',  label: '风险' },
  };
  const [decision, setDecision] = React.useState(null);   // null | 'adopted' | 'returned'
  const [triggers, setTriggers] = React.useState(new Set());
  const [returning, setReturning] = React.useState(false);
  const [returnText, setReturnText] = React.useState('');
  const SYNC_KIND = {
    update:  { label: '建议改写目标', icon: 'pencil-line', c: 'var(--warning)', bg: 'var(--warning-bg)' },
    confirm: { label: '建议确认兑现', icon: 'check-circle-2', c: 'var(--success)', bg: 'var(--success-bg)' },
    flag:    { label: '标记风险待议', icon: 'alert-triangle', c: 'var(--danger)', bg: 'var(--danger-bg)' },
  };
  // 切换中短期目标时重置交互，并以 AI 建议的连带复盘项为初始勾选
  React.useEffect(() => {
    setDecision(null); setReturning(false); setReturnText('');
    setTriggers(new Set(pack ? (pack.syncImpacts || []).map((s) => s.pillar) : []));
  }, [midId]); // eslint-disable-line
  React.useEffect(() => { refreshIcons(); });

  const toggleTrig = (k) => setTriggers((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const drillTo = (subId) => {
    const child = (children_ || []).find((c) => c.id === subId);
    if (child) { onClose && onClose(); onDrill && onDrill(child); }
  };
  const commitReturn = () => { if (!returnText.trim()) return; setDecision('returned'); setReturning(false); };

  return (
    <Drawer open={!!midId} onClose={onClose} width={580}
      icon={{ name: 'git-merge', color: 'var(--blue-primary)' }}
      title="联动复盘 · 中短期目标"
      sub={pack ? pack.midTitle : ''}>
      {pack && (
        <>
          <div className="rd-rollup">
            <span className="rd-rollup-lab"><Icon name="git-merge" size={13} color="var(--blue-primary)" />子项目汇聚进度</span>
            <div className="rd-rollup-bar"><span style={{ width: pack.rollup + '%', background: window.progColor(pack.rollup) }} /></div>
            <span className="rd-rollup-val mono" style={{ color: window.progColor(pack.rollup) }}>{pack.rollup}%</span>
            <span className="rd-rollup-date t-micro"><Icon name="history" size={11} color="var(--text-400)" />复盘于 {pack.lastReviewed}</span>
          </div>

          {/* ① 子项目进度回灌 */}
          <div className="rd-sec">
            <div className="rd-sec-head"><Icon name="corner-left-down" size={13} color="var(--blue-primary)" />子项目进度回灌</div>
            <div className="rd-feeds">
              {pack.feeds.map((f) => {
                const tr = TREND[f.trend] || TREND.flat;
                return (
                  <button type="button" className="rd-feed" key={f.subId} onClick={() => drillTo(f.subId)}>
                    <div className="rd-feed-top">
                      <span className="rd-feed-name">{f.sub}</span>
                      <span className="rd-feed-trend" style={{ color: tr.c }}><Icon name={tr.icon} size={12} color={tr.c} />{tr.label}</span>
                      <span className="mono rd-feed-prog" style={{ color: window.progColor(f.prog) }}>{f.prog}%</span>
                    </div>
                    <div className="rd-feed-signal">{f.signal}</div>
                    <span className="rd-feed-drill"><Icon name="arrow-down-right" size={12} color="var(--blue-primary)" />下钻到子项目</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ② AI 复盘结论草案 —— 待主创采纳 / 退回 */}
          <div className="rd-sec">
            <div className="rd-sec-head"><Icon name="clipboard-check" size={13} color="var(--blue-primary)" />AI 复盘结论草案</div>
            <div className="rd-conclusion"><Icon name="sparkles" size={13} color="var(--ai)" /><span>{pack.conclusion}</span></div>
          </div>

          {/* ③ 连带复盘建议 —— 逐项展示战略目标 before→after 对比 + 影响，主创勾选是否采纳 */}
          <div className="rd-sec">
            <div className="rd-sec-head"><Icon name="git-branch" size={13} color="var(--blue-primary)" />连带复盘 · AI 对战略目标的影响评估</div>
            <div className="rd-impact-hint"><Icon name="info" size={12} color="var(--text-400)" />中短期进度一变，AI 辞到可能受影响的战略根基并给出复盘建议。逐项对比现状→建议，勾选你认可的那几项。</div>
            <div className="rd-impacts">
              {(pack.syncImpacts || []).map((s) => {
                const pm = PM[s.pillar] || {};
                const sk = SYNC_KIND[s.kind] || SYNC_KIND.update;
                const on = triggers.has(s.pillar);
                return (
                  <div className="rd-impact" key={s.pillar} data-on={on}>
                    <button type="button" className="rd-impact-head" disabled={!!decision} onClick={() => toggleTrig(s.pillar)}>
                      <Icon name={on ? 'check-square' : 'square'} size={15} color={on ? 'var(--blue-primary)' : 'var(--text-300)'} />
                      <span className="rd-impact-pillar"><Icon name={pm.icon} size={12} color={on ? 'var(--blue-primary)' : 'var(--text-500)'} />{s.target}</span>
                      <span className="rd-impact-kind" style={{ color: sk.c, background: sk.bg }}><Icon name={sk.icon} size={11} color={sk.c} />{sk.label}</span>
                    </button>
                    <div className="rd-diff">
                      <div className="rd-diff-col rd-diff-before">
                        <span className="rd-diff-lab">复盘前 · 现状</span>
                        <div className="rd-diff-text">{s.before}</div>
                      </div>
                      <span className="rd-diff-arrow"><Icon name="arrow-right" size={15} color="var(--text-400)" /></span>
                      <div className="rd-diff-col rd-diff-after" style={{ '--sk-c': sk.c }}>
                        <span className="rd-diff-lab" style={{ color: sk.c }}>AI 建议</span>
                        <div className="rd-diff-text">{s.after}</div>
                      </div>
                    </div>
                    <div className="rd-impact-eff"><Icon name="corner-down-right" size={12} color="var(--text-400)" /><span><b>采纳影响 ·</b> {s.impact}</span></div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ④ 决策区：采纳 / 退回，或已决策后的状态 */}
          {!decision && !returning && (
            <div className="rd-actions">
              <button type="button" className="rd-btn rd-btn-adopt" onClick={() => setDecision('adopted')}>
                <Icon name="check" size={15} color="#fff" />采纳结论 · 更新进度并触发 {triggers.size} 项连带复盘
              </button>
              <button type="button" className="rd-btn rd-btn-return" onClick={() => { setReturning(true); setReturnText(''); }}>
                <Icon name="corner-up-left" size={15} color="var(--text-600)" />退回重拟
              </button>
            </div>
          )}

          {returning && (
            <div className="rd-returnfb">
              <div className="rd-returnfb-q"><Icon name="message-square-text" size={13} color="var(--warning)" />结论哪里不妥？写一句，AI 会据此重拟复盘结论</div>
              <textarea className="rd-returnfb-ta" value={returnText} autoFocus rows={2}
                placeholder="例：成本风险被低估，应把「收紧验收标准」改为「先定位差错根因再决定是否调目标」。"
                onChange={(e) => setReturnText(e.target.value)} />
              <div className="rd-returnfb-acts">
                <button type="button" className="rd-btn rd-btn-confirmreturn" disabled={!returnText.trim()} onClick={commitReturn}><Icon name="corner-up-left" size={13} color="#fff" />退回并记录意见</button>
                <button type="button" className="rd-btn rd-btn-ghost" onClick={() => setReturning(false)}>取消</button>
              </div>
            </div>
          )}

          {decision === 'adopted' && (
            <div className="rd-done rd-done-ok">
              <Icon name="check-circle-2" size={16} color="var(--success)" />
              <div>
                <div className="rd-done-title">已采纳复盘结论</div>
                <div className="rd-done-sub">中短期目标进度已更新至 {pack.rollup}%{triggers.size > 0 ? <>，已触发 {[...triggers].map((k) => (PM[k] || {}).label).join(' / ')} 的连带复盘</> : '，本次未触发连带复盘'}。</div>
              </div>
            </div>
          )}

          {decision === 'returned' && (
            <div className="rd-done rd-done-back">
              <Icon name="corner-up-left" size={16} color="var(--warning)" />
              <div>
                <div className="rd-done-title">已退回 AI 重拟</div>
                <div className="rd-done-sub">你的意见已记录：「{returnText}」。AI 将据此重拟复盘结论，稍后再次提请你确认。</div>
              </div>
            </div>
          )}
        </>
      )}
    </Drawer>
  );
}

/* ============================================================
   页面 A 配套 · 母目标树（截断中短期）— MotherGoalTree（母 p-tree）
   只展示：项目 → 三根基 → 中短期(V1.0)。不出阶段 / 周 / 事务。
   点中短期节点弹「上层继承（理想化状态）+ 下层拆解（承载子项目）」详情抽屉。
   ============================================================ */
const MM_LV9 = {
  ideal: { tag: '理想化状态', c: '#1E3A8A', icon: 'target' },
  value: { tag: '核心价值', c: '#0E9F6E', icon: 'gem' },
  users: { tag: '目标用户', c: '#0EA5E9', icon: 'users' },
  mid:   { tag: '中短期目标', c: '#2563EB', icon: 'flag' },
};

function MotherGoalTree({ project, onNavigate, onDrill }) {
  const M = window.DS10_MOTHER;
  const mother = { ...M, name: (project && project.name) || M.name };
  const children = window.DS10_CHILDREN || [];
  const [detail, setDetail] = React.useState(null);
  const [sel, setSel] = React.useState(null);
  const [collapsed, setCollapsed] = React.useState(() => new Set()); // 被收起的节点 key
  const [fs, setFs] = React.useState(false);                          // 全屏查看
  const toggleCollapse = (key) => setCollapsed((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });

  const canvasRef = React.useRef(null);
  const innerRef = React.useRef(null);
  const nodeRefs = React.useRef({});
  const [links, setLinks] = React.useState([]);

  React.useEffect(() => { refreshIcons(); });

  // 构建截断树：root → [ideal→mids, value, users]
  const { rootNode, edges } = React.useMemo(() => {
    const idealNode = { key: 'p-ideal', level: 'ideal', title: THREE_PILLARS[0].summary, raw: THREE_PILLARS[0],
      children: MOTHER_MID.map((m) => ({ key: 'm-' + m.id, level: 'mid', title: m.title, raw: m, children: [] })) };
    const valueNode = { key: 'p-value', level: 'value', title: THREE_PILLARS[1].summary, raw: THREE_PILLARS[1], children: [] };
    const usersNode = { key: 'p-users', level: 'users', title: THREE_PILLARS[2].summary, raw: THREE_PILLARS[2], children: [] };
    const root = { key: 'root', level: 'root', children: [idealNode, valueNode, usersNode] };
    const eds = [];
    (function walk(n) { n.children.forEach((c) => { eds.push({ from: n.key, to: c.key, level: c.level }); walk(c); }); })(root);
    return { rootNode: root, edges: eds };
  }, []);

  const open = (node) => {
    setSel(node.key);
    const r = node.raw;
    if (node.level === 'mid') {
      const carried = (r.carriedBy || []).map((id) => children.find((c) => c.id === id)).filter(Boolean);
      setDetail({ kind: 'mid', node: r, carried });
    } else {
      setDetail({ kind: 'pillar', node: r });
    }
  };
  const close = () => { setDetail(null); setSel(null); };

  // —— 连线计算 ——
  const computeLinks = React.useCallback(() => {
    const inner = innerRef.current; if (!inner) return;
    const ib = inner.getBoundingClientRect();
    const out = [];
    edges.forEach((e) => {
      const a = nodeRefs.current[e.from], b = nodeRefs.current[e.to];
      if (!a || !b) return;
      const ab = a.getBoundingClientRect(), bb = b.getBoundingClientRect();
      out.push({ id: e.from + '>' + e.to, level: e.level,
        x1: ab.right - ib.left, y1: ab.top + ab.height / 2 - ib.top,
        x2: bb.left - ib.left, y2: bb.top + bb.height / 2 - ib.top });
    });
    setLinks(out);
  }, [edges]);

  React.useLayoutEffect(() => {
    const raf = requestAnimationFrame(computeLinks);
    const t1 = setTimeout(computeLinks, 260);
    const t2 = setTimeout(computeLinks, 650);
    const ro = new ResizeObserver(computeLinks);
    if (innerRef.current) ro.observe(innerRef.current);
    window.addEventListener('resize', computeLinks);
    return () => { cancelAnimationFrame(raf); clearTimeout(t1); clearTimeout(t2); ro.disconnect(); window.removeEventListener('resize', computeLinks); };
  }, [computeLinks]);

  // 收起 / 展开 / 进出全屏后重算连线
  React.useLayoutEffect(() => {
    const t1 = setTimeout(computeLinks, 60);
    const t2 = setTimeout(computeLinks, 340);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [collapsed, fs, computeLinks]);

  // 全屏：Esc 退出
  React.useEffect(() => {
    if (!fs) return;
    const onKey = (e) => { if (e.key === 'Escape') setFs(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fs]);

  // —— 拖拽平移 ——
  const pan = React.useRef({ down: false, x: 0, y: 0, sl: 0, st: 0, moved: false });
  const onDown = (e) => { const c = canvasRef.current; if (!c) return; pan.current = { down: true, x: e.clientX, y: e.clientY, sl: c.scrollLeft, st: c.scrollTop, moved: false }; c.classList.add('grabbing'); };
  const onMove = (e) => { if (!pan.current.down) return; const c = canvasRef.current; if (!c) return; const dx = e.clientX - pan.current.x, dy = e.clientY - pan.current.y; if (Math.abs(dx) + Math.abs(dy) > 4) pan.current.moved = true; c.scrollLeft = pan.current.sl - dx; c.scrollTop = pan.current.st - dy; };
  const onUp = () => { pan.current.down = false; const c = canvasRef.current; if (c) c.classList.remove('grabbing'); };
  const guard = (fn) => () => { if (pan.current.moved) return; fn(); };
  const linkPath = (l) => { const dx = Math.max(24, Math.abs(l.x2 - l.x1) * 0.5); return `M ${l.x1} ${l.y1} C ${l.x1 + dx} ${l.y1}, ${l.x2 - dx} ${l.y2}, ${l.x2} ${l.y2}`; };

  const NodeCard = ({ node }) => {
    const lv = MM_LV9[node.level];
    const isMid = node.level === 'mid';
    return (
      <button className="mm-node m9-mmnode" data-level={node.level} data-on={sel === node.key}
        ref={(el) => (nodeRefs.current[node.key] = el)} style={{ '--lc': lv.c }} onClick={guard(() => open(node))}>
        <span className="mm-head">
          <span className="mm-tag" style={{ color: lv.c, background: `color-mix(in srgb, ${lv.c} 11%, #fff)` }}>
            <Icon name={lv.icon} size={11} color={lv.c} />{lv.tag}
          </span>
        </span>
        <span className="mm-text">{node.title}</span>
        <span className="mm-foot">
          {isMid ? <StatusPill status={node.raw.status} size="sm" /> : <StatusPill status={node.raw.status} size="sm" />}
          {isMid && (
            <span className="mm-prog">
              <span className="mm-prog-bar"><i style={{ width: node.raw.rollup + '%', background: window.progColor(node.raw.rollup) }} /></span>
              <span className="mm-prog-n mono" style={{ color: window.progColor(node.raw.rollup) }}>{node.raw.rollup}%</span>
            </span>
          )}
        </span>
      </button>
    );
  };

  const Branch = ({ node }) => {
    const hasKids = node.children.length > 0;
    const isColl = collapsed.has(node.key);
    return (
      <div className="mm-branch">
        <div className="mm-node-self">
          {node.level === 'root'
            ? <div className="mm-node mm-root" ref={(el) => (nodeRefs.current['root'] = el)}>
                <span className="mm-root-badge"><Icon name="compass" size={12} color="#fff" />规划型母项目</span>
                <span className="mm-root-name">{mother.name}</span>
              </div>
            : <NodeCard node={node} />}
          {hasKids && (
            <button className="obm-toggle" data-collapsed={isColl}
              onClick={(e) => { e.stopPropagation(); toggleCollapse(node.key); }}
              title={isColl ? `展开 ${node.children.length} 个子项` : '收起'} aria-label={isColl ? '展开' : '收起'}>
              {isColl ? <span className="obm-toggle-n">{node.children.length}</span> : <Icon name="minus" size={13} color="var(--text-600, #4A5462)" />}
            </button>
          )}
        </div>
        {hasKids && !isColl && <div className="mm-kids">{node.children.map((c) => <Branch key={c.key} node={c} />)}</div>}
      </div>
    );
  };

  // 画布（单一实例，内联或全屏只渲染一份）
  const canvasEl = (
    <div className="mm-canvas m9-mmcanvas" ref={canvasRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}>
      <div className="mm-inner" ref={innerRef}>
        <svg className="mm-links" xmlns="http://www.w3.org/2000/svg">
          {links.map((l) => <path key={l.id} d={linkPath(l)} className="mm-link" data-level={l.level} />)}
        </svg>
        <Branch node={rootNode} />
      </div>
    </div>
  );

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: mother.name }, { label: '目标树' }]} />
      <div className="gtree-head">
        <div className="gtree-head-l">
          <span className="page-head-ico"><Icon name="git-fork" size={22} color="var(--blue-primary)" /></span>
          <h1 className="t-h1">目标树</h1>
          <span className="m9-trunc-chip"><Icon name="scissors" size={12} color="var(--blue-primary)" />截断中短期</span>
        </div>
        <div className="gtree-head-r">
          <span className="gtree-ctxchip mono"><Icon name="compass" size={13} color="var(--blue-primary)" />规划型 · 止于中短期</span>
          <Button variant="secondary" size="sm" icon="hand" onClick={() => onNavigate && onNavigate('p-intervene')}>AICEO 干预</Button>
        </div>
      </div>

      <div className="mm-legend">
        {['ideal', 'value', 'users', 'mid'].map((k) => (
          <span key={k}><i className="mm-lg-dot" style={{ background: MM_LV9[k].c }} />{MM_LV9[k].tag}</span>
        ))}
        <span className="mm-legend-hint"><Icon name="move" size={13} color="var(--text-400)" />可拖拽平移 · 点节点看上下层关系 · 节点右侧 −/数字 收起展开</span>
      </div>

      <div className="mm-stage">
        <button className="obm-expand" onClick={() => setFs(true)} title="全屏查看">
          <Icon name="maximize" size={14} color="var(--text-700)" />全屏查看
        </button>
        {!fs && canvasEl}
      </div>

      {fs && ReactDOM.createPortal(
        <div className="obm-fs" role="dialog" aria-modal="true">
          <div className="obm-fs-head">
            <div className="obm-fs-title"><Icon name="git-fork" size={18} color="var(--blue-primary)" />目标树 · {mother.name}</div>
            <div className="mm-legend" style={{ margin: 0 }}>
              {['ideal', 'value', 'users', 'mid'].map((k) => (
                <span key={k}><i className="mm-lg-dot" style={{ background: MM_LV9[k].c }} />{MM_LV9[k].tag}</span>
              ))}
            </div>
            <button className="obm-fs-close" onClick={() => setFs(false)} aria-label="关闭全屏" title="关闭（Esc）"><Icon name="x" size={18} color="var(--text-700)" /></button>
          </div>
          <div className="mm-fsbody">{canvasEl}</div>
        </div>, document.body)}

      {/* 详情抽屉：上层继承 + 下层拆解（承载子项目） */}
      <Drawer open={!!detail} onClose={close} width={520}
        icon={{ name: detail ? MM_LV9[detail.kind === 'mid' ? 'mid' : detail.node.level].icon : 'flag', color: 'var(--blue-primary)' }}
        title={detail ? (detail.kind === 'mid' ? '中短期目标' : MM_LV9[detail.node.level].tag) : ''}
        sub="点承载子项目可下钻到执行型子工作台">
        {detail && detail.kind === 'mid' && (
          <>
            <div className="gd-title">{detail.node.title}</div>
            <div className="gd-pills">
              <span className="m9-rootmark t-micro" style={{ padding: '3px 9px' }}>中短期 · 无版本</span>
              <StatusPill status={detail.node.status} />
              <span className="gd-progpill mono" style={{ color: window.progColor(detail.node.rollup) }}>汇聚进度 {detail.node.rollup}%</span>
            </div>
            <div className="gd-sec"><div className="hm-sub-label">定义 / 内容</div><div className="gd-def">{detail.node.def}</div></div>
            <div className="gd-sec">
              <div className="hm-sub-label"><Icon name="corner-left-up" size={12} color="var(--text-400)" style={{ marginRight: 4 }} />继承于上层 · 理想化状态</div>
              <div className="m9-uprel"><Icon name="target" size={14} color="var(--blue-primary)" /><span>{detail.node.up_ideal}</span></div>
            </div>
            <div className="gd-sec">
              <div className="hm-sub-label"><Icon name="git-fork" size={12} color="var(--text-400)" style={{ marginRight: 4 }} />向下拆解 · 承载子项目（{detail.carried.length}）</div>
              {detail.carried.length ? (
                <div className="m9-downs">
                  {detail.carried.map((c) => {
                    const dm = (window.DOMAIN_META || {})[c.domain];
                    return (
                      <button className="m9-downchild" key={c.id} onClick={() => { close(); onDrill && onDrill(c); }}>
                        <span className="ds10-domain" style={{ color: dm.c, background: dm.bg, borderColor: dm.bd }}><Icon name={dm.icon} size={11} color={dm.c} />{dm.label}</span>
                        <span className="m9-downchild-name">{c.name}</span>
                        <span className="mono m9-downchild-prog" style={{ color: window.progColor(c.prog) }}>{c.prog}%</span>
                        <Icon name="arrow-down-right" size={14} color="var(--blue-primary)" />
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="m9-nodown"><Icon name="info" size={13} color="var(--text-400)" />尚未分派执行型子项目承载，待母项目拆解后下沉。</div>
              )}
            </div>
          </>
        )}
        {detail && detail.kind === 'pillar' && (
          <>
            <div className="gd-title">{detail.node.title}</div>
            <div className="gd-pills"><span className="m9-rootmark t-micro" style={{ padding: '3px 9px' }}>战略目标 · 无版本</span><StatusPill status={detail.node.status} /></div>
            <div className="gd-sec"><div className="hm-sub-label">定义 / 内容</div><div className="gd-def">{detail.node.summary}</div></div>
            <div className="gd-sec">
              <div className="hm-sub-label"><Icon name="info" size={12} color="var(--text-400)" style={{ marginRight: 4 }} />说明</div>
              <div className="gd-note" style={{ marginTop: 0 }}><Icon name="info" size={13} color="var(--text-400)" />理想化状态、核心价值、目标用户三者并行编写、不设版本号，是向下拆解中短期目标的总起点。</div>
            </div>
          </>
        )}
      </Drawer>
    </div>
  );
}

/* ============================================================
   页面 B 配套 · 向上对齐母项目面板 — UpAlignmentPanel（嵌入子 p-home 顶部）
   显 up_alignment 五问（目标承接 / 边界 / 资源 / 交付节奏 / 对齐校验）逐条 Q-A，
   并标注派生来源母项目中短期节点（V1.0）。
   ============================================================ */
function UpAlignmentPanel({ project }) {
  const id = project && (project.id || project.pid);
  const ua = UP_ALIGNMENT[id];
  const [open, setOpen] = React.useState(true);
  React.useEffect(() => { refreshIcons(); });
  if (!ua) return null;
  const mEta = (window.PTYPE_META || {}).parent_planning || {};
  return (
    <section className={`ua-panel${open ? ' open' : ''}`}>
      <button className="ua-head" onClick={() => setOpen((o) => !o)}>
        <span className="ua-head-ico"><Icon name="git-pull-request-arrow" size={16} color={mEta.c || 'var(--blue-primary)'} /></span>
        <span className="ua-head-main">
          <span className="ua-head-title">向上对齐母项目</span>
          <span className="ua-head-sub">执行型子项目立项时与母项目的对齐共识 · 五问</span>
        </span>
        <span className="ua-from">
          <Icon name="corner-left-up" size={12} color="var(--text-400)" />派生自
          <span className="m9-vertag mono">{ua.from.version_label}</span>
          <span className="ua-from-t">{ua.from.title}</span>
        </span>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color="var(--text-400)" />
      </button>
      {open && (
        <div className="ua-grid">
          {UP_ALIGN_Q.map((q, i) => (
            <div className="ua-qa" key={q.k}>
              <div className="ua-qa-q">
                <span className="ua-qa-ico"><Icon name={q.icon} size={14} color="var(--blue-primary)" /></span>
                <span className="ua-qa-label">{q.label}</span>
                <span className="ua-qa-idx mono">Q{i + 1}</span>
              </div>
              <div className="ua-qa-a">{ua.answers[q.k]}</div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

Object.assign(window, {
  ds09VersionLabel, ds09SubTreeVer, PHASE_MONTH,
  THREE_PILLARS, MOTHER_MID, UP_ALIGN_Q, UP_ALIGNMENT,
  StatusPill, VerTag,
  MotherWorkbench, MotherGoalTree, UpAlignmentPanel,
  PlanningDrawer, ReviewDrawer,
});

/* ============================================================
   数据模型
   ------------------------------------------------------------
   Project { id, name, project_type: parent_planning|child_execution,
             parent_project_id(母=null/子=母id), domain: operation|rd|business|null,
             mid_term_node_id(子派生自母中短期节点 id) }
   GoalNode { level: ideal|value|users|mid|phase|week,
              version_major/minor/patch, version_label(三根基空/mid V1.0/phase V1.x/周 V1.x.y),
              up_ref_node_id, up_alignment(子顶层节点的向上对齐五问) }
   NODE_STATUS ∈ { drafting 编写中, review 审核中, shown 已展示, kapian 卡点, accepted 已验收 }（五态色标）
   版本规则：三根基 ideal/value/users 无版本号；中短期 V1.0；阶段 V1.x；周 V1.x.y。
   不变量：母版面 = 三根基 + 中短期（截断）+ 子项目列表；子版面 = 完整五层 + up_alignment 五问 + 向上对齐母中短期节点。
   ============================================================ */

/* ============================================================
   流转说明
   ------------------------------------------------------------
   1. 母工作台层（subPid 为空）：
        p-home → MotherWorkbench（项目头 + 三根基 + 中短期V1.0 + 子项目按domain分组）
        p-tree → MotherGoalTree（项目→三根基→中短期，截断；点中短期看「上层理想化状态 + 下层承载子项目」）
   2. 母版面点子项目「下钻」/ 母树抽屉点承载子项目 → App.drillToSub(子) → 注入 subPid → 切子版面。
   3. 子工作台层（subPid 存在）：
        p-home → ProjectHome（页头 domain/执行型/自身进度 + UpAlignmentPanel 五问 + 实时看板 + 六模块）
        p-tree → GoalTreeBook（完整五层思维导图 + 四级版本号 + 五态色标 + 节点详情抽屉）
   4. 面包屑「母项目」级 → popToMother 清 subPid → 回母版面。
   ⚠ 真实开发：scope 来自 URL，mock 数据换为后端目标树 / 对齐校验接口。
   ============================================================ */
