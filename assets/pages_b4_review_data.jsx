/* ============================================================
   逐环审核 · 全量审核台账数据（pages_b4_review_data.jsx）—— 只放数据与纯函数，不放 UI
   ------------------------------------------------------------
   定位：逐环审核页（p-review）改版后的数据层。
     对抗性审核全程由 AI 自主运行（起草 Agent ↔ 独立审核 Agent），人不参与任何裁决：
       · 每一项要素（根基三要素 / 中短期 / 阶段 / 事务单）提交后自动进入审核；
       · 审核按五维清单逐维核验：目标用户 / 理想化状态 / 核心价值 / 口径可度量 / 依赖可达成；
       · 未通过 → 退回起草 Agent 修订，自动进入下一轮，最多 3 轮；
       · 第 3 轮仍未通过 → 系统停止自动往返、自动报卡点，转管理工作台的「介入工作台」由人处置。
   数据来源：目标树 NODE_MAP（pages_b3_tree.jsx）+ canon 往返 buildReview（pages_b4.jsx）。
   页面契约：上游 = 目标树 / 事务池的要素提交；下游 = 介入工作台（awaiting，gate_kind=review_kapian）
     与卡点处置（p-kapian）。消费方：pages_b4_review.jsx（审核台账 + 详情抽屉）。
   ⚠后端契约：GET /api/projects/{pid}/reviews → ReviewRecord[]（含 rounds 与五维结果）；
     第 3 轮 fail 由服务端状态机自动写入 awaiting-human 队列（gate_kind='review_kapian'），
     前端不提供任何人工裁决入口。
   ============================================================ */

/**
 * 审核记录（ReviewRecord）数据模型 —— 台账一行 = 一项要素的完整审核情况
 * @typedef {Object} ReviewRecord
 * @property {string} id        要素节点 id（同目标树 NODE_MAP key）
 * @property {string} title     要素标题
 * @property {string} level     层级 ideal|value|users|mid|phase|task
 * @property {'pass'|'reviewing'|'kapian'|'drafting'} state 终态（派生，见 rvlStateOf）
 * @property {ReviewRound[]} rounds 往返轮次（canon ReviewRound，最多 3；见 pages_b4.jsx typedef）
 * @property {number} roundNo   当前 / 最终轮次
 * @property {RvlDim[]} dims    五维审核结果（最新轮口径）
 * @property {string} decidedAt 最后裁决时间（'—' = 未开始）
 * @property {string} owner     起草方（AI 员工）
 * @property {string} reviewer  审核方（独立审核 AI）
 *
 * 五维结果（RvlDim）
 * @typedef {Object} RvlDim
 * @property {string} id     维度 key（RVL_DIMS）
 * @property {('ok'|'issue'|'pending')} status 通过 / 问题 / 核验中（或待提审）
 * @property {string} note   审核 AI 的一句话结论
 */

/* 五维审核清单（固定枚举）：前三维 = 根基三要素对齐，后两维 = 方法论横切维 */
const RVL_DIMS = [
  { id: 'users',  label: '目标用户',   icon: 'users',       desc: '与目标用户的诉求、使用方式是否一致' },
  { id: 'ideal',  label: '理想化状态', icon: 'target',      desc: '是否承接理想化状态对应分支、方向不偏' },
  { id: 'value',  label: '核心价值',   icon: 'gem',         desc: '对核心价值是否有直接贡献、不偏航' },
  { id: 'metric', label: '口径可度量', icon: 'list-checks', desc: '验收阈值是否清晰、可据以验收' },
  { id: 'deps',   label: '依赖可达成', icon: 'link',        desc: '关键依赖是否就位 / 可落地' },
];

/* 终态元数据（台账行 / 抽屉结论共用） */
const RVL_STATE = {
  pass:      { label: '通过 · 已展示',        c: 'var(--success)',  bg: 'var(--success-bg)', icon: 'circle-check' },
  reviewing: { label: '审核往返中',           c: 'var(--ai)',       bg: 'var(--ai-soft)',    icon: 'loader-2', spin: true },
  kapian:    { label: '卡点 · 已转介入工作台', c: 'var(--warning)',  bg: 'var(--warning-bg)', icon: 'alert-triangle' },
  drafting:  { label: '编写中 · 未提审',      c: 'var(--text-500)', bg: 'var(--neutral-bg)', icon: 'pencil-line' },
};

/* 台账展示的层级顺序（根基 → 中短期 → 阶段 → 事务） */
const RVL_LEVEL_ORDER = ['ideal', 'value', 'users', 'mid', 'phase', 'task'];

/* 审核卡点节点白名单：目标树里 status='kapian' 的节点不全是「审核卡点」——
   task-1 的卡点来自大额成本审批（非审核环节），不计入本页卡点口径。 */
const RVL_KAPIAN_IDS = ['phase-a1'];

/* 一轮即通过的样板集合（无往返）：与两轮通过的混排，体现「有往返 / 无往返」两种情况 */
const RVL_ONE_ROUND_PASS = ['value', 'users', 'task-3', 'task-5'];

/* 纯函数：节点 → 审核终态 */
function rvlStateOf(node) {
  if (RVL_KAPIAN_IDS.includes(node.id)) return 'kapian';
  if (node.status === 'drafting') return 'drafting';
  if (node.status === 'review') return 'reviewing';
  return 'pass';   // shown / accepted /（非审核口径的 kapian，如成本审批）
}

/* 纯函数：五维结果（按终态生成；phase-a1 用精编结论） */
function rvlDimsOf(node, state, roundNo) {
  const OK_NOTE = {
    users:  '与目标用户诉求一致，使用方式无错位',
    ideal:  '承接理想化状态对应分支，方向无偏离',
    value:  '对核心价值有直接贡献，不偏航',
    metric: '验收口径可度量，阈值与统计口径清晰',
    deps:   '关键依赖已就位或有可落地路径',
  };
  if (node.id === 'phase-a1') {
    return RVL_DIMS.map(d => {
      if (d.id === 'metric') return { id: d.id, status: 'issue', note: '高峰时段 P90 口径缺连续压测样本，无法据以验收' };
      if (d.id === 'deps') return { id: d.id, status: 'issue', note: '主用路况源采购未拍板，实测时延 38s > 30s 口径，目标阻断' };
      return { id: d.id, status: 'ok', note: OK_NOTE[d.id] };
    });
  }
  if (state === 'drafting') return RVL_DIMS.map(d => ({ id: d.id, status: 'pending', note: '编写中，提交后进入第 1 轮核验' }));
  if (state === 'reviewing') return RVL_DIMS.map(d => (
    d.id === 'metric'
      ? { id: d.id, status: 'pending', note: `第 ${roundNo} 轮核验中：本轮修订是否补齐验收口径与留痕` }
      : { id: d.id, status: 'ok', note: OK_NOTE[d.id] }
  ));
  return RVL_DIMS.map(d => ({ id: d.id, status: 'ok', note: OK_NOTE[d.id] }));
}

/* 纯函数：构建全量审核台账（每一项要素一条记录；事务单同样进审核）。
   rounds 复用 canon buildReview（pages_b4.jsx）：
     · phase-a1 → 3 轮全 fail（第 3 轮 kapian_triggered，系统停止往返并转介入工作台）；
     · 通过节点 → 1 轮直过或「fail→修订→pass」两轮往返；
     · 审核中节点 → 第 2 轮核验中；编写中节点 → 无轮次。 */
function buildReviewLedger() {
  const map = window.NODE_MAP || {};
  const nodes = Object.values(map).filter(n => n && n.level);
  const recs = nodes.map(node => {
    const state = rvlStateOf(node);
    let rounds;
    if (node.id === 'phase-a1') {
      // 精编 canon：第 3 轮按自治规则裁定 fail → kapian（无人工裁决）
      rounds = buildReview(node).rounds.map(r => r.round_no === 3 ? { ...r, verdict: 'fail', kapian_triggered: true } : r);
    } else if (state === 'pass') {
      rounds = RVL_ONE_ROUND_PASS.includes(node.id)
        ? [{ round_no: 1, verdict: 'pass', kapian_triggered: false, display_state: 'shown', reviewer_role_id: 'AI · 独立审核', reviewed_at: '05-29 11:00', issues: [] }]
        : buildReview({ ...node, status: 'shown' }).rounds;   // fail→修订→pass 两轮
    } else {
      rounds = buildReview(node).rounds;                      // reviewing：第 2 轮待裁 / drafting：[]
    }
    const last = rounds[rounds.length - 1];
    const roundNo = last ? last.round_no : 0;
    return {
      id: node.id, title: node.title, level: node.level, state, rounds, roundNo,
      dims: rvlDimsOf(node, state, roundNo),
      decidedAt: last ? last.reviewed_at : '—',
      owner: (node.ai || 'AI 起草') + ' Agent',
      reviewer: 'AI · 独立审核',
    };
  });
  // 排序：卡点 → 审核中 → 通过 → 编写中；同态内按层级自上而下
  const so = { kapian: 0, reviewing: 1, pass: 2, drafting: 3 };
  recs.sort((a, b) => (so[a.state] - so[b.state]) || (RVL_LEVEL_ORDER.indexOf(a.level) - RVL_LEVEL_ORDER.indexOf(b.level)));
  return recs;
}

/* 纯函数：台账统计（顶部概览 / 过滤器共用，不另造平行状态） */
function rvlCounts(recs) {
  const c = { all: recs.length, kapian: 0, reviewing: 0, pass: 0, drafting: 0, bounced: 0 };
  recs.forEach(r => { c[r.state]++; if (r.rounds.length >= 2) c.bounced++; });
  return c;
}

Object.assign(window, { RVL_DIMS, RVL_STATE, RVL_LEVEL_ORDER, buildReviewLedger, rvlCounts, rvlStateOf, rvlDimsOf });
