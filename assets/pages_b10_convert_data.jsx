/* ============================================================
   战略转换工作台 · 数据与 API 模拟层 — pages_b10_convert_data.jsx
   ------------------------------------------------------------
   定位：转换工作台（StrategyConvert）专用 mock 后端。承接 pages_strategy_data.jsx 已建的
        window.api，在其上增量补齐「会话/待决策/变更提案」相关方法。
   源真相：数据 1:1 移自 frontend/src/api/mocks.ts（strategyConversionSession /
          strategyPendingDecisions / strategyNodeChangeProposals）；
          方法语义 1:1 复刻 frontend/src/api/handlers.ts 对应路由的状态机
          （版本并发检查 409 / 层门槛 422 / 待决清空 → pendingDecisions.total）。
   ⚠后端契约：每个方法名 / 入参 / 返回结构对应 packages/api-client 同名契约；
            4xx 分支以 reject(new Error(msg)) 表达——页面 errorMessage(error) 取 message 显示。
   ============================================================ */

(function () {
  const nowIso = () => new Date().toISOString();
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const delay = (v, ms = 130) => new Promise((res) => setTimeout(() => res(v), ms));
  const fail = (msg, ms = 130) => new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms));

  /* —— 会话种子（业务层 1 个候选节点；8 层覆盖树）—— */
  const SESSION_SEED = {
    id: 'strategy-session-1', title: '顶层战略文档 1.0', status: 'building',
    currentLayer: 'business', currentPhase: 'fact_summary', version: null,
    levels: [
      { key: 'business', label: '业务', status: 'reviewing', materialSufficient: true, candidateCount: 1, confirmedCount: 0, pendingDecisionCount: 2 },
      { key: 'domain', label: '领域', status: 'blocked', materialSufficient: false, candidateCount: 0, confirmedCount: 0, pendingDecisionCount: 1 },
      { key: 'industry', label: '行业', status: 'blocked', materialSufficient: true, candidateCount: 0, confirmedCount: 0, pendingDecisionCount: 0 },
      { key: 'segment', label: '细分市场', status: 'blocked', materialSufficient: true, candidateCount: 0, confirmedCount: 0, pendingDecisionCount: 0 },
      { key: 'user', label: '用户', status: 'blocked', materialSufficient: true, candidateCount: 0, confirmedCount: 0, pendingDecisionCount: 0 },
      { key: 'scenario', label: '使用场景', status: 'blocked', materialSufficient: true, candidateCount: 0, confirmedCount: 0, pendingDecisionCount: 0 },
      { key: 'problem', label: '场景问题', status: 'blocked', materialSufficient: true, candidateCount: 0, confirmedCount: 0, pendingDecisionCount: 0 },
      { key: 'value', label: '问题价值', status: 'blocked', materialSufficient: true, candidateCount: 0, confirmedCount: 0, pendingDecisionCount: 0 },
    ],
    nodes: [
      {
        id: 'strategy-node-1', sessionId: 'strategy-session-1', parentId: null, type: 'business',
        name: '客户服务自动化', definition: '围绕客户高频异常建立低噪音战略覆盖树。',
        valueJudgment: '减少人工分流并提升异常处理一致性。', priority: 5,
        valuePath: ['业务:客户服务自动化'], status: 'candidate', phase: 'fact_summary', version: 1,
        baselineItemIds: ['base-2026-0609-01'], createdAt: nowIso(), updatedAt: nowIso(),
      },
      {
        id: 'strategy-node-2', sessionId: 'strategy-session-1', parentId: null, type: 'business',
        name: '增长投放提效', definition: '投放预算向已验证转化渠道集中，按季度核验 ROI。',
        valueJudgment: '把预算收敛到已验证方向，提高投产比。', priority: 4,
        valuePath: ['业务:增长投放提效'], status: 'candidate', phase: 'fact_summary', version: 1,
        baselineItemIds: ['base-2026-0507-01'], createdAt: nowIso(), updatedAt: nowIso(),
      },
      {
        id: 'strategy-node-3', sessionId: 'strategy-session-1', parentId: null, type: 'business',
        name: '职教第二曲线', definition: '职业教育线作为第二增长曲线，先验证后放量。',
        valueJudgment: '在不冲击主业的前提下孔育新增长点。', priority: 2,
        valuePath: ['业务:职教第二曲线'], status: 'candidate', phase: 'fact_summary', version: 1,
        baselineItemIds: ['base-2026-0301-01'], createdAt: nowIso(), updatedAt: nowIso(),
      },
    ],
    pendingDecisions: { total: 4 }, createdAt: nowIso(), updatedAt: nowIso(),
  };

  const DECISIONS_SEED = [
    { id: 'decision-candidate-1', sessionId: 'strategy-session-1', kind: 'candidate_node', origin: 'conversion', sourceId: 'strategy-node-1', title: '确认业务层事实总结', summary: 'AI 总结者从战略基线总结出的业务层事实，待你确认。', layerKey: 'business', nodeId: 'strategy-node-1', status: 'pending', createdAt: nowIso() },
    { id: 'decision-suggestion-1', sessionId: 'strategy-session-1', kind: 'design_suggestion', origin: 'conversion', sourceId: 'suggestion-1', title: '补充客户服务边界', summary: '建议补充边界范围，避免覆盖执行细节。', layerKey: null, nodeId: 'strategy-node-1', status: 'pending', suggestionKind: 'supplement', createdAt: nowIso() },
    { id: 'decision-question-1', sessionId: 'strategy-session-1', kind: 'design_question', origin: 'conversion', sourceId: 'question-1', title: '确认战略口径', summary: '需要人确认是否只覆盖客户服务自动化。', layerKey: 'business', nodeId: null, status: 'pending', createdAt: nowIso() },
    { id: 'decision-material-1', sessionId: 'strategy-session-1', kind: 'material_insufficiency', origin: 'conversion', sourceId: 'material-gap-1', title: '领域层材料不足', summary: '领域层需要自然语言补充后再总结事实。', layerKey: 'domain', nodeId: null, status: 'pending', createdAt: nowIso() },
  ];

  // 本页不涉日更：不再种入任何 origin='daily_update' 的决策（如原「日更建议修改节点」提案已删）。
  // 运行时的变更提案由节点卡/队列「修改后采纳」现场生成，故种子为空。
  const PROPOSALS_SEED = [];

  // 可变副本（所有写操作作用于此；刷新页面复位）
  const db = { sessions: clone([SESSION_SEED]), decisions: clone(DECISIONS_SEED), proposals: clone(PROPOSALS_SEED) };

  const findSession = (id) => db.sessions.find((s) => s.id === id) || null;
  const ok = (eventId) => ({ ok: true, eventId });

  // 重算会话待决总数（对齐 handlers.refreshStrategySessionPendingCount）
  function refreshPending(sessionId) {
    const s = findSession(sessionId); if (!s) return;
    s.pendingDecisions.total = db.decisions.filter((d) => d.sessionId === sessionId).length;
    s.updatedAt = nowIso();
  }

  // 节点写操作通用包装（版本并发检查 → 变更 → version+1）；对齐 handlers.strategyNodeAction
  function nodeAction(nodeId, version, update) {
    const s = db.sessions.find((x) => x.nodes.some((n) => n.id === nodeId));
    const node = s && s.nodes.find((n) => n.id === nodeId);
    if (!s || !node) return fail('strategy session node not found');
    if (version !== node.version) return fail('版本冲突：节点已被其他操作更新');
    update(node);
    node.version += 1; node.updatedAt = nowIso(); s.updatedAt = nowIso();
    return delay({ ...ok('strategy-event-mock'), node: clone(node) });
  }

  const convertApi = {
    /* —— 会话 —— */
    getStrategySession: (id) => { const s = findSession(id); return s ? delay(clone(s)) : fail('strategy session not found'); },

    createStrategySession: ({ title, baselineItemIds } = {}) => {
      const template = db.sessions[0];
      const id = `strategy-session-${db.sessions.length + 1}`;
      const created = {
        ...clone(template), id,
        title: (title && title.trim()) || template.title,
        nodes: template.nodes.map((node, i) => ({ ...clone(node), id: `${id}-node-${i + 1}`, sessionId: id, baselineItemIds: (baselineItemIds && baselineItemIds.length) ? baselineItemIds : node.baselineItemIds })),
        pendingDecisions: { total: template.pendingDecisions.total }, createdAt: nowIso(), updatedAt: nowIso(),
      };
      db.sessions.push(created);
      const nodeIdByTpl = new Map(template.nodes.map((n, i) => [n.id, created.nodes[i] ? created.nodes[i].id : n.id]));
      const proposalIdByTpl = new Map();
      db.proposals.filter((p) => p.sessionId === template.id).forEach((p) => {
        const cid = `${id}-${p.id}`; proposalIdByTpl.set(p.id, cid);
        db.proposals.push({ ...clone(p), id: cid, sessionId: id, nodeId: nodeIdByTpl.get(p.nodeId) || p.nodeId, status: 'pending', createdAt: nowIso(), updatedAt: nowIso() });
      });
      db.decisions.filter((d) => d.sessionId === template.id).forEach((d) => {
        db.decisions.push({ ...clone(d), id: `${id}-${d.id}`, sessionId: id, sourceId: d.kind === 'node_change_proposal' ? (proposalIdByTpl.get(d.sourceId) || d.sourceId) : d.sourceId, nodeId: d.nodeId ? (created.nodes[0] ? created.nodes[0].id : d.nodeId) : null });
      });
      refreshPending(id);
      return delay(clone(created));
    },

    /* —— 待决策列表（node_change_proposal 内联其 before/after 快照）—— */
    /* 第二参为选项对象 { origin }（对齐 api-client：Convert 不传；Daily 传 {origin:'daily_update'}）。 */
    listStrategyPendingDecisions: (sessionId, params = {}) => {
      const origin = params && params.origin;
      if (!findSession(sessionId)) return fail('strategy session not found');
      const items = db.decisions
        .filter((d) => d.sessionId === sessionId)
        .filter((d) => !origin || d.origin === origin)
        .map((d) => {
          if (d.kind === 'node_change_proposal') {
            const p = db.proposals.find((x) => x.id === d.sourceId);
            if (p) return { ...clone(d), instruction: p.instruction, beforeSnapshot: p.beforeSnapshot, afterSnapshot: p.afterSnapshot };
          }
          return clone(d);
        });
      return delay({ items, total: items.length });
    },

    acceptStrategyPendingDecision: (sessionId, decisionId) => {
      const i = db.decisions.findIndex((d) => d.sessionId === sessionId && d.id === decisionId);
      if (i === -1) return fail('strategy pending decision not found');
      db.decisions.splice(i, 1); refreshPending(sessionId);
      return delay(ok('strategy-decision-accepted'));
    },

    rejectStrategyPendingDecision: (sessionId, decisionId) => {
      const i = db.decisions.findIndex((d) => d.sessionId === sessionId && d.id === decisionId);
      if (i === -1) return fail('strategy pending decision not found');
      db.decisions.splice(i, 1); refreshPending(sessionId);
      return delay(ok('strategy-decision-rejected'));
    },

    /* —— 节点确认 / 驳回 —— */
    // 确认节点事实同时清掉该节点的「待确认」门控决策（candidate_node），否则层完成门控会被已确认节点的残留决策阻塑。
    confirmStrategySessionNode: (nodeId, { version } = {}) => {
      const r = nodeAction(nodeId, version, (node) => { node.status = 'confirmed'; node.phase = 'design'; });
      const i = db.decisions.findIndex((d) => d.kind === 'candidate_node' && d.nodeId === nodeId);
      if (i !== -1) { const sid = db.decisions[i].sessionId; db.decisions.splice(i, 1); refreshPending(sid); }
      return r;
    },
    rejectStrategySessionNode: (nodeId, { version } = {}) => nodeAction(nodeId, version, (node) => { node.status = 'rejected'; }),

    /* —— 调整节点优先级（待确认事实可由用户下拉直接改）—— */
    // ⚠后端契约：真实应为 PATCH /strategy/nodes/{id} { priority }；此处复用 nodeAction 的版本并发检查。
    setStrategyNodePriority: (nodeId, priority, version) => nodeAction(nodeId, version, (node) => { node.priority = priority; }),

    /* —— 变更提案 —— */
    createStrategyNodeChangeProposal: (nodeId, { instruction, baseVersion } = {}) => {
      const s = db.sessions.find((x) => x.nodes.some((n) => n.id === nodeId));
      const node = s && s.nodes.find((n) => n.id === nodeId);
      if (!s || !node) return fail('strategy session node not found');
      if (baseVersion !== node.version) return fail('版本冲突：节点已被其他操作更新');
      const proposal = {
        id: `proposal-${db.proposals.length + 1}`, sessionId: s.id, nodeId, origin: 'conversion', status: 'pending', instruction,
        beforeSnapshot: { type: node.type, name: node.name, definition: node.definition, valueJudgment: node.valueJudgment, priority: node.priority, valuePath: node.valuePath },
        afterSnapshot: { name: `${node.name}（调整）` }, createdAt: nowIso(), updatedAt: nowIso(),
      };
      db.proposals.push(proposal);
      return delay(clone(proposal));
    },

    acceptStrategyNodeChangeProposal: (proposalId, { nodeVersion } = {}) => {
      const proposal = db.proposals.find((p) => p.id === proposalId);
      if (!proposal) return fail('strategy node change proposal not found');
      const s = findSession(proposal.sessionId);
      const node = s && s.nodes.find((n) => n.id === proposal.nodeId);
      if (!s || !node) return fail('strategy session node not found');
      if (nodeVersion !== node.version) return fail('版本冲突：节点已被其他操作更新');
      Object.assign(node, proposal.afterSnapshot);
      node.status = 'confirmed'; node.phase = 'design'; node.version += 1; node.updatedAt = nowIso();
      proposal.status = 'accepted'; proposal.updatedAt = nowIso();
      return delay({ ...ok('strategy-proposal-accepted'), node: clone(node) });
    },

    rejectStrategyNodeChangeProposal: (proposalId) => {
      const proposal = db.proposals.find((p) => p.id === proposalId);
      if (!proposal) return fail('strategy node change proposal not found');
      proposal.status = 'rejected'; proposal.updatedAt = nowIso();
      return delay(ok('strategy-proposal-rejected'));
    },

    /* —— 层门控：确认 / 生成下一层 / 补充材料 —— */
    confirmStrategySessionLevel: (sessionId, levelKey) => {
      const s = findSession(sessionId); if (!s) return fail('strategy session not found');
      const hasPendingCandidate = db.decisions.some((d) => d.sessionId === sessionId && d.kind === 'candidate_node' && d.layerKey === levelKey);
      if (hasPendingCandidate) return fail('未处理候选节点会阻塞层确认');
      const level = s.levels.find((l) => l.key === levelKey);
      if (level) level.status = 'confirmed';
      s.updatedAt = nowIso();
      return delay({ ...ok('strategy-level-confirmed'), session: clone(s) });
    },

    generateStrategySessionChildren: (sessionId, levelKey) => {
      const s = findSession(sessionId); if (!s) return fail('strategy session not found');
      const parentConfirmed = s.levels.some((l) => l.key === 'business' && l.status === 'confirmed');
      if (!parentConfirmed) return fail('父层未确认，不能展开生成下一层');
      const level = s.levels.find((l) => l.key === levelKey);
      if (level && !level.materialSufficient) return fail('材料不足，请先补充材料');
      return delay({ ...ok('strategy-children-generated'), session: clone(s) });
    },

    supplementStrategySessionLayer: (sessionId, levelKey, { message } = {}) => {
      const s = findSession(sessionId); if (!s) return fail('strategy session not found');
      if (!message || !message.trim()) return fail('补充材料不能为空');
      const level = s.levels.find((l) => l.key === levelKey);
      if (level) level.materialSufficient = true;
      s.updatedAt = nowIso();
      return delay({ ...ok('strategy-material-supplemented'), session: clone(s) });
    },

    /* —— 发布预览 / 发布（门槛：待决清零）—— */
    previewStrategyPublish: (sessionId) => {
      const s = findSession(sessionId); if (!s) return fail('strategy session not found');
      if (s.pendingDecisions.total > 0) return fail('发布门槛未通过：仍有待决项');
      return delay({ sessionId: s.id, canPublish: true, gates: [{ key: 'pending', label: '无待决项', passed: true, detail: '已清空' }], markdownPreview: '# 顶层战略文档', tree: clone(s.nodes) });
    },

    publishStrategySession: (sessionId) => {
      const s = findSession(sessionId); if (!s) return fail('strategy session not found');
      if (s.pendingDecisions.total > 0) return fail('发布门槛未通过：仍有待决项');
      s.status = 'published'; s.version = '1.0'; s.updatedAt = nowIso();
      return delay({ version: '1.0', status: 'published', publishedAt: nowIso() });
    },
  };

  window.api = Object.assign(window.api || {}, convertApi);
})();
