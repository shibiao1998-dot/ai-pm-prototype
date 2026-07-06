/* ============================================================
   批 4 · 逐环审核 canon 数据层（4.1 · DS-04） + 卡点升级信号  —  项目专属
   ------------------------------------------------------------
   【定位】本文件 = canon 数据模型与纯函数（页面 UI 已迁出）：
     · p-review 页面：「全量审核台账 + 详情抽屉」见 pages_b4_review(_data).jsx；
       审核全程 AI 自主（起草 Agent ↔ 独立审核 Agent），最多 3 轮，第 3 轮未过
       自动报卡点 → 转管理工作台（介入工作台，gate_kind='review_kapian'），无人工裁决入口。
     · 本文件保留：canon 数据模型 typedef / SEV 严重度 / rvReduce 状态机 /
       buildReview 往返历史 / REVIEW_AUTHORED 与 buildRecord（p-kapian 卡点处置页复用）。
   【后端契约点】
      ⚠ BE-16：审核轮次/issue GET  GET /api/review/{node_id}/rounds → ReviewRound[]（含 issues）
      ⚠ BE-04：第 3 轮卡点经 awaiting-human(gate_kind='review_kapian') 暂停 → 人审处置在 p-kapian。
   ------------------------------------------------------------
   依赖：批 0 设计系统；批 3 目标树（NODE_MAP / NODE_STATUS / NODE_LEVEL / PROG_COLOR）。
   ============================================================ */

const B4_NS = window.NODE_STATUS;      // 节点状态表
const B4_NL = window.NODE_LEVEL;       // 节点层级表
const B4_PC = window.PROG_COLOR;       // 推进度颜色函数
const B4_MAP = window.NODE_MAP;        // 扁平化节点索引

/* NODE_TITLE_MAP —— 标题→节点 id 反查表（供 GoalDetail「进入逐环审核」按标题解析 nodeId）。 */
const NODE_TITLE_MAP = {};
Object.values(B4_MAP || {}).forEach(n => { if (n && n.title) NODE_TITLE_MAP[n.title] = n.id; });

/* 问题严重度三色标（canon 用 severity 字段；SEV 同时被 p-kapian 复用）。 */
const SEV = {
  blocker: { label: '阻断', c: 'var(--danger)',  bg: 'var(--danger-bg)' },
  major:   { label: '主要', c: 'var(--warning)', bg: 'var(--warning-bg)' },
  minor:   { label: '次要', c: 'var(--text-500)', bg: 'var(--neutral-bg)' },
};

/* ============================================================
   ★ canon · 数据模型（DS-04 固定枚举，照用勿改）
   ------------------------------------------------------------
   @typedef {Object} ReviewElement   被审规划级要素
     @property {string} node_id          节点 id
     @property {string} title            要素标题
     @property {string} level            层级 ideal|mid|phase|week（事务不审）
     @property {string} owner_role_id    起草方角色（AI 员工）
     @property {string} reviewer_role_id 审核方角色（独立审核，只判决不改稿）
     @property {string} version          当前稿件版本
     @property {DocLine[]} doc           被审稿件正文（带行号 + 锚）
     @property {ReviewDimension[]} dims  横切 6 维度审核清单
     @property {ReviewRound[]} rounds    审核往返轮次（最多 3）
     @property {('drafting'|'reviewing'|'shown'|'kapian')} display_state 当前显示态（派生）

   @typedef {Object} DocLine          稿件文档行
     @property {string} anchor   行锚 id（issue.location 指向它）
     @property {('h'|'li'|'p')} kind  行类型：小节标题 / 列表项 / 段落
     @property {string} text

   @typedef {Object} ReviewRound      单轮审核往返
     @property {number} round_no            轮次（1..3，≤3）
     @property {('pass'|'fail'|null)} verdict 审核判决（两态；null=本轮待裁决）
     @property {boolean} kapian_triggered   是否触发卡点（仅 round_no=3 且 fail 时 true）
     @property {('drafting'|'reviewing'|'shown')} display_state 该环展示态
     @property {string} reviewer_role_id    审核方
     @property {string} reviewed_at         裁决时间
     @property {ReviewIssue[]} issues       本轮 issue 三件套
     @property {Revision} [revision]        起草方修订回应（驳回后重提）

   @typedef {Object} ReviewIssue      审核问题（三件套）
     @property {('blocker'|'major'|'minor')} severity 严重度（阻断/主要/次要）
     @property {string} location        锚文档行（指向 DocLine.anchor）
     @property {string} fix_direction   修订方向（审核方只给方向、不改稿）
     @property {string} [dimension]     关联 6 维度某项 id

   @typedef {Object} Revision         起草方修订回应
     @property {string} by  @property {string} at  @property {string} note

   @typedef {Object} ReviewDimension  横切审核维度（6 项）
     @property {string} id  @property {string} name  @property {string} desc
     @property {('ok'|'issue'|'pending')} status
   ============================================================ */

/* 三段流水（编写 → 审核 → 展示）的步进条 UI 已随页面重构移除；display_state 枚举仍由下方状态机定义。 */

/* ---------- 显式状态机 ----------
   transition map（仅作文档化展示）：
     drafting  --submit-->            reviewing
     reviewing --pass-->              shown
     reviewing --fail & round<3-->    drafting（进下一轮）
     reviewing --fail & round=3-->    kapian（升级，仅信号）
   不变量：审核只判决不改稿；verdict 仅 pass/fail 两态；卡点非第三态，仅 round_no=3 未过时触发。 */
const RV_TRANSITIONS = {
  drafting:  { submit: 'reviewing' },
  reviewing: { pass: 'shown', fail_more: 'drafting', fail_last: 'kapian' },
};

/* rvReduce —— 纯函数：给定本轮轮次与裁决，算下一显示态 + 是否触发卡点。 */
function rvReduce(round_no, verdict) {
  if (verdict == null) return { next: 'reviewing', kapian_triggered: false };
  if (verdict === 'pass') return { next: 'shown', kapian_triggered: false };
  if (round_no < 3) return { next: 'drafting', kapian_triggered: false };   // 未过、可再来一轮
  return { next: 'kapian', kapian_triggered: true };                        // 第 3 轮未过 → 升级
}

/* ============================================================
   ★ canon mock —— 演示「阶段目标 履约时效 < 4h」经 2 轮往返、第 3 轮触发卡点的完整状态。
   ⚠ mock 数据：真实开发由 BE-16 提供。
   ============================================================ */
const CANON_PHASE_A1 = {
  owner_role_id: '调度域 · 路况 Agent',
  reviewer_role_id: 'AI · 独立审核',
  version: 'v4',
  by: '调度域 · 路况 Agent', at: '06-01 08:30',
  /* 被审稿件：规划级要素正文（带锚） */
  doc: [
    { anchor: 'L1',  kind: 'h',  text: '一、目标定义' },
    { anchor: 'L2',  kind: 'p',  text: '区域履约链路端到端时效稳定低于 4 小时，高峰时段不劣化，' },
    { anchor: 'L3',  kind: 'p',  text: '作为「调度时效提升 30%」中短期目标下的关键阶段结项目标。' },
    { anchor: 'L4',  kind: 'h',  text: '二、达成口径' },
    { anchor: 'L5',  kind: 'li', text: '端到端履约时效 P90 < 4h；高峰时段 P90 < 4.5h。' },
    { anchor: 'L6',  kind: 'li', text: '连续 2 周全部达标，方可同步至展示位。' },
    { anchor: 'L7',  kind: 'h',  text: '三、关键依赖' },
    { anchor: 'L8',  kind: 'li', text: '实时路况数据源：端到端时延 < 30s（主用源待采购拍板）。' },
    { anchor: 'L9',  kind: 'li', text: '调度算法灰度放量到位，覆盖早晚高峰。' },
    { anchor: 'L10', kind: 'h',  text: '四、验收留痕' },
    { anchor: 'L11', kind: 'li', text: '高峰时段连续压测样本 + 主备源切换 / 回滚降级预案。' },
  ],
  /* 横切 6 维度（canon 审核方法论占位 6 项） */
  dims: [
    { id: 'd1', name: '口径可度量',   desc: '验收阈值是否清晰、可据以验收', status: 'ok' },
    { id: 'd2', name: '上下承接一致', desc: '是否对齐父级中短期目标',       status: 'ok' },
    { id: 'd3', name: '依赖可达成',   desc: '关键依赖是否就位 / 可落地',     status: 'issue' },
    { id: 'd4', name: '留痕充分',     desc: '压测 / 证据留痕是否完整',       status: 'ok' },
    { id: 'd5', name: '边界与降级',   desc: '异常、降级与回滚预案是否覆盖',   status: 'ok' },
    { id: 'd6', name: '风险可控',     desc: '是否存在阻断级风险',           status: 'issue' },
  ],
  /* 往返轮次：r1 / r2 已裁决（fail + 修订回应）；r3 issue 已出、verdict 由审核方在面板裁定。 */
  rounds: [
    {
      round_no: 1, verdict: 'fail', kapian_triggered: false, display_state: 'reviewing',
      reviewer_role_id: 'AI · 独立审核', reviewed_at: '05-30 16:20',
      // ⚠后端契约: GET /api/review/phase-a1/rounds → ReviewRound[]
      issues: [
        { severity: 'blocker', location: 'L8', dimension: 'd3', fix_direction: '先确定可用的实时路况数据源；当前无源支撑「时延 < 30s」口径。' },
        { severity: 'major',   location: 'L5', dimension: 'd4', fix_direction: '补充高峰时段压测方案与样本，证明 P90 口径可达。' },
      ],
      revision: { by: '调度域 · 路况 Agent', at: '05-31 09:40', note: '接入备选路况源 A，重跑端到端链路并补充早晚高峰压测样本。' },
    },
    {
      round_no: 2, verdict: 'fail', kapian_triggered: false, display_state: 'reviewing',
      reviewer_role_id: 'AI · 独立审核', reviewed_at: '05-31 18:00',
      issues: [
        { severity: 'blocker', location: 'L8', dimension: 'd3', fix_direction: '备选源 A 实测时延 38s > 30s，需更换主用源或重订时延依据。' },
        { severity: 'major',   location: 'L11', dimension: 'd4', fix_direction: '压测留痕缺高峰连续样本，补齐连续 3 日留痕。' },
      ],
      revision: { by: '调度域 · 路况 Agent', at: '06-01 08:30', note: '发起主用路况源采购（已触发大额成本审批），补齐压测留痕；主用源到位前时延无法收敛。' },
    },
    {
      round_no: 3, verdict: null, kapian_triggered: false, display_state: 'reviewing',
      reviewer_role_id: 'AI · 独立审核', reviewed_at: '06-01 10:15',
      last: true,   // 末轮：第 3 轮，未过即触发卡点
      issues: [
        { severity: 'blocker', location: 'L8', dimension: 'd3', fix_direction: '主用路况源采购尚未拍板，数据管道时延无法降至口径内，目标阻断。' },
      ],
      // 第 3 轮无修订回应：往返已耗尽，未过即升级人审
    },
  ],
  passNoteHint: '示例：口径清晰、依赖已就位、压测留痕充分，具备展示资格，予以放行。',
};

/* buildReview —— 取 canon ReviewElement；phase-a1 用精编 mock，其余按节点状态生成合理记录。 */
function buildReview(node) {
  const base = { node_id: node.id, title: node.title, level: node.level };
  if (node.id === 'phase-a1') return { ...base, ...CANON_PHASE_A1 };

  /* —— 通用生成器：按 status 造稿件 + 往返 —— */
  const def = node.def || `${node.title} 的关键要素定义。`;
  const doc = [
    { anchor: 'L1', kind: 'h',  text: '一、目标定义' },
    { anchor: 'L2', kind: 'p',  text: def },
    { anchor: 'L3', kind: 'h',  text: '二、达成口径' },
    { anchor: 'L4', kind: 'li', text: '给出可度量、可验收的量化阈值与统计口径。' },
    { anchor: 'L5', kind: 'li', text: '达标判据与展示门槛。' },
  ];
  const dims = [
    { id: 'd1', name: '口径可度量',   desc: '验收阈值是否清晰、可据以验收', status: 'ok' },
    { id: 'd2', name: '上下承接一致', desc: '是否对齐父级目标',           status: 'ok' },
    { id: 'd3', name: '依赖可达成',   desc: '关键依赖是否就位 / 可落地',   status: 'ok' },
    { id: 'd4', name: '留痕充分',     desc: '证据 / 留痕是否完整',         status: 'ok' },
    { id: 'd5', name: '边界与降级',   desc: '异常与回滚预案是否覆盖',       status: 'ok' },
    { id: 'd6', name: '风险可控',     desc: '是否存在阻断级风险',           status: 'ok' },
  ];
  const owner = (node.ai || 'AI 起草') + ' Agent';
  const r1 = {
    round_no: 1, verdict: 'fail', kapian_triggered: false, display_state: 'reviewing',
    reviewer_role_id: 'AI · 独立审核', reviewed_at: '05-30 14:00',
    issues: [{ severity: 'major', location: 'L4', dimension: 'd1', fix_direction: '补充可度量的验收口径，避免展示后无法验收。' }],
    revision: { by: owner, at: '05-30 16:30', note: '补充量化口径与边界条件，重新提交审核。' },
  };
  const r2pass = {
    round_no: 2, verdict: 'pass', kapian_triggered: false, display_state: 'shown',
    reviewer_role_id: 'AI · 独立审核', reviewed_at: '05-31 10:00', issues: [],
  };
  const r2pending = {
    round_no: 2, verdict: null, kapian_triggered: false, display_state: 'reviewing',
    reviewer_role_id: 'AI · 独立审核', reviewed_at: '05-31 09:00',
    issues: [{ severity: 'major', location: 'L4', dimension: 'd4', fix_direction: '核对本轮修订是否补齐验收口径与留痕。' }],
  };
  let rounds, passNoteHint = '示例：口径清晰、可度量、拆解充分，具备展示资格，予以放行。';
  if (node.status === 'drafting') rounds = [];
  else if (node.status === 'shown' || node.status === 'accepted') rounds = [r1, r2pass];
  else rounds = [r1, r2pending];   // review / 其余
  return { ...base, owner_role_id: owner, reviewer_role_id: 'AI · 独立审核', version: 'v2', by: owner, at: '05-31 09:00', doc, dims, rounds, passNoteHint };
}

/* 逐环审核页面 UI 已重构为「全量审核台账 + 详情抽屉」（AI 自主对抗审核，无人工裁决入口）——
   见 pages_b4_review_data.jsx（数据 / 纯函数）与 pages_b4_review.jsx（页面）。
   本文件保留 canon 数据模型 / SEV / rvReduce / buildReview / REVIEW_AUTHORED / buildRecord，
   供审核台账与 p-kapian 卡点处置页复用。 */

/* ============================================================
   ↓↓↓ 以下为 p-kapian 页（pages_b4_kapian.jsx）复用的卡点摘要数据 ↓↓↓
   —— buildRecord(node).kapian 提供「AI 尝试摘要 / 统计 / 关联链路 / AI 建议」；
      往返历史本身由 canon buildReview 提供（issue 三件套 severity/location/fix_direction）。
   ============================================================ */

/* REVIEW_AUTHORED —— 卡点节点的往返/结论/卡点详情（供卡点处置页 buildRecord 取用）。⚠ mock。 */
const REVIEW_AUTHORED = {
  'phase-a1': {
    draft: {
      by: '调度域 · 路况 Agent', role: '起草方 · AI 员工 · 调度域', time: '05-28 10:05', version: 'v4',
      intro: '区域履约链路端到端时效稳定低于 4 小时，高峰时段不劣化，作为「调度时效提升 30%」的关键阶段目标。',
      blocks: [
        { label: '达成口径', items: ['端到端履约时效 P90 < 4h；高峰时段 P90 < 4.5h。', '连续 2 周达标方可展示。'] },
        { label: '关键依赖', items: ['实时路况数据源（端到端时延 < 30s）。', '调度算法灰度放量到位。'] },
      ],
    },
    rounds: [
      { date: '05-30 16:20', result: 'fail', auditor: 'AI · 独立审核',
        issues: [
          { sev: 'blocker', text: '实时路况数据源未就位，时效口径缺乏可达成的数据基础。' },
          { sev: 'major', text: '高峰时段时效目标缺少压测支撑。' },
        ],
        revision: { by: '调度域 · 路况 Agent', date: '05-31 09:40', note: '接入备选路况源 A，重跑端到端链路并补充高峰压测样本。' } },
      { date: '05-31 18:00', result: 'fail', auditor: 'AI · 独立审核',
        issues: [
          { sev: 'blocker', text: '备选源 A 端到端时延实测 38s，仍高于 30s 口径，时效无法稳定达标。' },
          { sev: 'major', text: '压测留痕不完整，缺少高峰时段连续样本。' },
        ],
        revision: { by: '调度域 · 路况 Agent', date: '06-01 08:30', note: '发起主用路况源采购（已触发大额成本审批），并补齐压测留痕；主用源到位前时效无法收敛。' } },
      { date: '06-01 10:15', result: 'fail', auditor: 'AI · 独立审核',
        issues: [
          { sev: 'blocker', text: '主用路况源采购尚未拍板，数据管道时延无法降至口径内，目标阻断。' },
        ] },
    ],
    conclusion: {
      state: 'fail', date: '06-01 10:15', auditor: 'AI · 独立审核',
      issues: [
        '实时路况数据源时延无法达标（最优 38s > 30s 口径）。',
        '主用数据源采购未拍板，缺乏可收敛时延的数据基础。',
        '高峰时段时效达标缺少连续压测支撑。',
      ],
      kapian: true,
    },
    kapian: {
      stuckSeg: 'review', rounds: 3,
      attempt: '已尝试 2 个备选路况源、调整数据管道批处理窗口与缓存策略，端到端时延最优收敛至 38s，仍高于 30s 验收口径。根因为主用数据源采购未拍板，缺乏可达标的数据基础，AI 多轮往返无法在现有条件下解决。',
      stats: [
        { v: '3', k: '审核往返轮次' },
        { v: '38s', k: '时延最优实测' },
        { v: '30s', k: '验收口径' },
      ],
      links: [
        { icon: 'flag', k: '父目标 · 中短期', v: '调度时效提升 30%', id: 'mid-a' },
        { icon: 'square-check-big', k: '阻塞依赖 · 事务', v: '路况源选型与采购（待大额成本审批）', id: 'task-1' },
      ],
      ai: '根因在采购未拍板而非编写质量。建议给出修改方向：放行主用源采购并要求补充高峰时段连续压测后重新提交审核。',
    },
  },
};

/* buildRecord —— 卡点处置页取记录：优先精编 REVIEW_AUTHORED，否则按状态生成。 */
function buildRecord(node) {
  if (REVIEW_AUTHORED[node.id]) return REVIEW_AUTHORED[node.id];
  const draft = {
    by: (node.ai || 'AI 起草') + ' Agent', role: '起草方 · AI 员工', time: '05-30 10:00', version: 'v1',
    intro: node.def || `${node.title} 的关键要素定义。`,
    blocks: [{ label: '关联', items: (node.rel || []).map(r => r.t) }].filter(b => b.items.length),
  };
  return {
    draft,
    rounds: [
      { date: '05-30 14:00', result: 'fail', auditor: 'AI · 独立审核',
        issues: [{ sev: 'major', text: '定义需补充可度量的验收口径，避免展示后无法验收。' }],
        revision: { by: draft.by, date: '05-30 16:30', note: '补充量化口径与边界条件，重新提交审核。' } },
      { date: '05-31 09:00', result: 'fail', auditor: 'AI · 独立审核',
        issues: [{ sev: 'blocker', text: '多轮修订仍未解决根因，已超出 AI 可处理边界。' }] },
    ],
    conclusion: { state: 'fail', date: '05-31 09:00', auditor: 'AI · 独立审核', issues: ['多轮往返仍未通过，已升级人审。'], kapian: true },
    kapian: {
      stuckSeg: 'review', rounds: 3,
      attempt: 'AI 多轮往返修订仍无法在现有条件下解决，已升级人工处置。',
      stats: [{ v: '3', k: '审核往返轮次' }],
      links: (node.rel || []).slice(0, 2).map(r => ({ icon: 'git-fork', k: '关联', v: r.t, id: r.id })),
      ai: '建议管理者给出明确修改方向或放行所需依赖后重新提交审核。',
    },
  };
}

/* 注：旧的 RoundItem（result/issues[{sev,text}] 旧形态往返单项）已随 DS-05 卡点处置改版删除——
   卡点处置页现复用 canon ReviewRound + 自有 KpRoundItem 渲染往返历史，不再有两套往返单项组件。 */

Object.assign(window, { B4_MAP, NODE_TITLE_MAP, buildReview, rvReduce, RV_TRANSITIONS, buildRecord, REVIEW_AUTHORED, SEV });
