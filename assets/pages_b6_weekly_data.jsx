/* ============================================================
   验收与闭环 · 周进度汇总 / 阶段汇聚 数据层（pages_b6_weekly_data.jsx）
   ------------------------------------------------------------
   定位：p-accept「周进度汇总（日历周汇报口径）/ 阶段汇聚」两个视图的数据模型与
         纯函数选择器。周只是【日历观察 / 汇报周期】，不是目标层级（周计划层已移除）。
   数据来源：单一数据源 = window.HOME_MID_TASKS / HOME_MID_TASK_PHASES / HOME_MID
         （pages_home_data.jsx，加载顺序在本文件之前）；本文件不另造平行事务数据，
         只补两类衍生 mock：① 日历周叙事（AI 周报）② 已验收事务的评级（验收 AI 产出）。
   页面契约：
     · 上游：AcceptanceLoop（pages_b6_accept.jsx）view='weekly'/'rollup' 渲染消费方视图。
     · 下游：断点行点开 → TpTaskDrawer（事务说明书 / 依赖 / 留痕），与项目主页同一抽屉。
   ⚠后端契约：
     · 周报叙事 GET /api/projects/{pid}/weeks/{isoWeek}/report → { narrative, stats, accepts, breakpoints }
     · 事务评级随验收结论下发（verdict.grade，8 档 S/A+/A/A-/B+/B/B-/C），前端不自行评级
     · 阶段/中短期汇聚 GET /api/projects/{pid}/rollup?level=phase|mid（服务端按 档位分×重要度 加权）
   ============================================================ */

/**
 * @typedef {Object} ExecWeekMeta      日历周（汇报周期，非目标节点）
 * @property {string} id               ISO 周号（如 '2026-W23'）
 * @property {string} label            展示名（本周 / 上周）
 * @property {string} range            日期范围
 * @property {{progress:string, risk:string, next:string}} narrative AI 周报叙事三段
 * @property {string[]} acceptIds      本周通过验收的事务 id（HOME_MID_TASKS）
 * @property {string[]} breakpointIds  本周仍阻塞的事务 id（blocked / waiting）
 */
const EXEC_WEEKS = [
  { id: '2026-W23', label: '本周', range: '2026-06-01 ~ 2026-06-07',
    narrative: {
      progress: '13 条事务中 5 条进行中、3 条已验收；「实时数据管道搭建」压测 P99 22s 达标在望，「事务完成自动回写目标进度」联调已过 70%。',
      risk: '「路况源选型与采购」仍卡在大额成本审批（¥1,820,000），阻断阶段目标「履约时效 < 4h」放量；两条「等待前置」事务（T-111 / T-113）随上游收口自动解锁。',
      next: '优先推动大额审批放款；「调度算法灰度策略配置」验收后启动分区放量；漏斗池口径表（T-112）确认后立即衔接批量回收。',
    },
    acceptIds: [], breakpointIds: ['T-101', 'T-111', 'T-113'] },
  { id: '2026-W22', label: '上周', range: '2026-05-25 ~ 2026-05-31',
    narrative: {
      progress: '异常自愈线两条关键事务（特征工程优化 / 模型迭代训练）验收通过，全域自愈率具备达标基础；成本核算口径与财务基线签认完成。',
      risk: '路况源采购触发大额成本审批进入等待，需关注对时效线后续事务的连锁阻塞。',
      next: '推进实时数据管道压测收口；启动灰度策略配置的验收准备。',
    },
    acceptIds: ['T-104', 'T-105', 'T-109'], breakpointIds: ['T-101'] },
];

/* 已验收事务的评级（验收 AI 产出，⚠后端契约：verdict.grade 随验收结论下发） */
const EXEC_TASK_GRADES = { 'T-104': 'A', 'T-105': 'A+', 'T-109': 'A-' };

/* 8 档评级色板与档位分（与验收体系同口径：S 最高 → C 最低） */
const EXEC_GRADE8 = {
  'S':  { c: '#0A7A52', bg: '#D6F2E6', base: 105 },
  'A+': { c: '#0A7A52', bg: '#D6F2E6', base: 100 },
  'A':  { c: 'var(--success)', bg: 'var(--success-bg)', base: 95 },
  'A-': { c: 'var(--success)', bg: 'var(--success-bg)', base: 90 },
  'B+': { c: 'var(--info)', bg: 'var(--info-bg)', base: 85 },
  'B':  { c: 'var(--warning)', bg: 'var(--warning-bg)', base: 78 },
  'B-': { c: 'var(--warning)', bg: 'var(--warning-bg)', base: 72 },
  'C':  { c: 'var(--danger)', bg: 'var(--danger-bg)', base: 60 },
};
/* 加权分 → 档位（服务端同一映射的前端演示版） */
function execBand8(score) {
  if (score == null) return null;
  if (score >= 103) return 'S';
  if (score >= 98) return 'A+';
  if (score >= 93) return 'A';
  if (score >= 88) return 'A-';
  if (score >= 82) return 'B+';
  if (score >= 75) return 'B';
  if (score >= 68) return 'B-';
  return 'C';
}

/* 周选择器（纯函数）：日历周 → { week, stats, accepts, breakpoints }。
   stats 从 HOME_MID_TASKS 全量派生（done/doing/blocked 三口径）；
   accepts / breakpoints 按周清单映射回事务实体，保持单一数据源。 */
function execWeek(weekId) {
  const week = EXEC_WEEKS.find(w => w.id === weekId) || EXEC_WEEKS[0];
  const tasks = window.HOME_MID_TASKS || [];
  const byId = {}; tasks.forEach(t => (byId[t.id] = t));
  const phaseTitle = (pid) => ((window.HOME_MID_TASK_PHASES || []).find(p => p.id === pid) || {}).title || pid;
  const stats = {
    done: tasks.filter(t => t.status === 'done').length,
    doing: tasks.filter(t => ['doing', 'checking'].includes(t.status)).length,
    blocked: tasks.filter(t => ['blocked', 'waiting'].includes(t.status)).length,
  };
  const accepts = week.acceptIds.map(id => byId[id]).filter(Boolean).map(t => ({
    id: t.id, title: t.title, importance: t.importance,
    grade: EXEC_TASK_GRADES[t.id] || 'A', phase: phaseTitle(t.phaseId),
  }));
  const breakpoints = week.breakpointIds.map(id => byId[id]).filter(Boolean).map(t => ({
    id: t.id, title: t.title, phase: phaseTitle(t.phaseId),
    reason: t.note || '事务阻塞中，等待上游输入或人工裁处。',
    waitOn: t.status === 'waiting' ? '前置事务验收通过' : (t.status === 'blocked' ? '人工裁处 / 审批放行' : null),
  }));
  return { week, narrative: week.narrative, stats, accepts, breakpoints };
}

/* 阶段汇聚（纯函数）：阶段成绩 = Σ(已验收事务档位分 × 重要度) / Σ(重要度)。
   只计已验收（done 且有评级）事务；无已验收事务 → score=null（UI 显示「暂无」）。 */
function execPhaseRollup(phaseId) {
  const tasks = (window.HOME_MID_TASKS || []).filter(t => t.phaseId === phaseId && t.status === 'done');
  const contribs = tasks.map(t => {
    const grade = EXEC_TASK_GRADES[t.id] || 'A';
    const base = (EXEC_GRADE8[grade] || EXEC_GRADE8.A).base;
    return { id: t.id, title: t.title, grade, base, weight: t.importance, contrib: base * t.importance };
  });
  if (!contribs.length) return { score: null, band8: null, contribs: [], weightSum: 0 };
  const weightSum = contribs.reduce((s, c) => s + c.weight, 0);
  const score = Math.round(contribs.reduce((s, c) => s + c.contrib, 0) / weightSum);
  return { score, band8: execBand8(score), contribs, weightSum };
}

/* 阶段清单（含重要度 + 所属中短期）：从 HOME_MID_TASK_PHASES + HOME_PHASE 派生。 */
const EXEC_PHASES = (window.HOME_MID_TASK_PHASES || []).map(p => {
  // 重要度取项目主页阶段条目（HOME_PHASE）同 id 节点；中短期标题取 HOME_MID v1.0
  let imp = 4;
  Object.values((window.HOME_PHASE && window.HOME_PHASE.byVer) || {}).forEach(v =>
    (v.items || []).forEach(it => { if (it.id === p.id) imp = it.imp; }));
  const mid = ((window.HOME_MID && window.HOME_MID.byVer && window.HOME_MID.byVer['1.0']) || []).find(m => m.id === p.midId);
  return { id: p.id, midId: p.midId, midTitle: mid ? mid.title : p.midId, title: p.title, importance: imp };
});

/* 中短期汇聚（纯函数）：中短期成绩 = Σ(阶段成绩 × 阶段重要度) / Σ(重要度)，只计有成绩的阶段。 */
function execMidRollup(midId) {
  const rows = EXEC_PHASES.filter(p => p.midId === midId).map(p => {
    const r = execPhaseRollup(p.id);
    return { phaseId: p.id, title: p.title, importance: p.importance, score: r.score, band8: r.band8 };
  });
  const scored = rows.filter(r => r.score != null);
  if (!scored.length) return { score: null, band8: null, rows };
  const wSum = scored.reduce((s, r) => s + r.importance, 0);
  const score = Math.round(scored.reduce((s, r) => s + r.score * r.importance, 0) / wSum);
  return { score, band8: execBand8(score), rows };
}

/* 订阅桩：视图用 useExecStore() 订阅数据变化；mock 数据为静态，返回常量即可。
   ⚠后端契约：真实实现替换为全局事务 store 订阅（断点解阻后清单即时刷新）。 */
function useExecStore() { return window.HOME_MID_TASKS || []; }

Object.assign(window, {
  EXEC_WEEKS, EXEC_PHASES, EXEC_GRADE8, EXEC_TASK_GRADES,
  execWeek, execPhaseRollup, execMidRollup, execBand8, useExecStore,
});
