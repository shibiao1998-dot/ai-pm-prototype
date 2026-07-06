/* ============================================================
   算力总看板 · 数据与 API 模拟层 — pages_b10_cost_data.jsx
   ------------------------------------------------------------
   定位：算力总看板（PortfolioCostBoard，路由 cost-board）「成本概览」Tab 的真后端 mock。
        （全链路追踪 / 调用明细两 Tab 复用 pages_b9_observ.jsx 的 TraceView/CallLog，不在此。）
   源真相：方法 1:1 复刻 frontend/src/api/handlers.ts 的 /api/projects、
          /api/projects/{pid}/cost-board、/api/spend/today；calls 明细形状对齐
          ProjectCostBoardResponse（calledAt/cost/stage/model/purpose），驱动趋势与多维聚合。
   ⚠后端契约：listProjects / getProjectCostBoard / getTodaySpend 对应 packages/api-client 同名契约；
            真实环境由网关计费聚合，演示用确定性生成的 calls 代替。getPortfolios 复用 pages_strategy_data.jsx。
   ============================================================ */

(function () {
  const delay = (v, ms = 120) => new Promise((res) => setTimeout(() => res(v), ms));
  const WEEK = 7 * 24 * 60 * 60 * 1000;

  /* —— 生产项目（ProjectListItem）—— */
  const PROJECTS = [
    { pid: 'PRJ-2026-0137', name: '智能履约调度中台', portfolio: 'service', owner: '何沛', progress: 65, project_type: 'parent_planning', parent_project_id: null, blockers: 1, base: 1400 },
    { pid: 'P-2026-0151', name: '区域运力实时调度', portfolio: 'service', owner: '何沛', progress: 37, project_type: 'child_execution', parent_project_id: 'PRJ-2026-0137', blockers: 2, base: 760 },
    { pid: 'PRJ-2026-0129', name: '客服知识中枢重构', portfolio: 'service', owner: '苏婧', progress: 54, project_type: 'child_execution', parent_project_id: null, blockers: 0, base: 980 },
    { pid: 'PRJ-2026-0144', name: '营销内容生成平台', portfolio: 'growth', owner: '林越', progress: 61, project_type: 'child_execution', parent_project_id: null, blockers: 1, base: 640 },
    { pid: 'PRJ-2026-0162', name: '供应商对账自动化', portfolio: 'growth', owner: '周岚', progress: 49, project_type: 'child_execution', parent_project_id: null, blockers: 1, base: 520 },
  ];

  // 计费维度枚举（stage=调用阶段 / model=计费模型 / purpose=调用目的），供多维聚合
  const STAGES = ['战略', '规划', '执行', '验收', '治理'];
  const MODELS = ['gpt-4o', 'claude-3.7-sonnet', 'deepseek-v3', 'gemini-2.0'];
  const PURPOSES = ['目标拆解', '逐环审核', '验收评分', '风险识别', '成本核算', '记忆沉淀'];

  // 确定性生成某项目的 calls（近 16 周、每周 3~5 次），cost/stage/model/purpose 随种子变化
  function buildCalls(proj) {
    const now = Date.now();
    const calls = [];
    let seed = proj.pid.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let week = 0; week < 16; week++) {
      const perWeek = 3 + Math.floor(rnd() * 3);
      for (let k = 0; k < perWeek; k++) {
        const cost = Math.round(proj.base * (0.55 + rnd() * 0.9));
        calls.push({
          calledAt: new Date(now - (15 - week) * WEEK - Math.floor(rnd() * WEEK)).toISOString(),
          cost: { amount: cost, currency: 'CNY' },
          stage: STAGES[Math.floor(rnd() * STAGES.length)],
          model: MODELS[Math.floor(rnd() * MODELS.length)],
          purpose: PURPOSES[Math.floor(rnd() * PURPOSES.length)],
        });
      }
    }
    return calls;
  }

  // 预生成各项目 cost-board（calls + 汇总）
  const BOARDS = {};
  PROJECTS.forEach((p) => {
    const calls = buildCalls(p);
    BOARDS[p.pid] = {
      projectPid: p.pid,
      totalCost: { amount: calls.reduce((s, c) => s + c.cost.amount, 0), currency: 'CNY' },
      totalRuns: calls.length,
      calls,
    };
  });

  const listItem = (p) => ({ pid: p.pid, name: p.name, portfolio: p.portfolio, owner: p.owner, progress: p.progress, project_type: p.project_type, parent_project_id: p.parent_project_id, blockers: p.blockers });

  const costApi = {
    listProjects: () => delay({ items: PROJECTS.map(listItem), total: PROJECTS.length }),
    // range/opts 在演示 mock 中不改变汇总（真实环境按区间聚合）；趋势由 calls.calledAt 自然分布得出。
    getProjectCostBoard: (pid /*, range, opts */) => {
      const board = BOARDS[pid];
      return board ? delay(JSON.parse(JSON.stringify(board))) : Promise.reject(new Error('cost board not found'));
    },
    getTodaySpend: () => delay({ amount: 48210, currency: 'CNY' }),
  };

  window.api = Object.assign(window.api || {}, costApi);
})();
