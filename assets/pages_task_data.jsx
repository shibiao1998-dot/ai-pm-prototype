/* ============================================================
   执行事务池 · 基础设施 + 数据与 API 模拟层 — pages_task_data.jsx
   ------------------------------------------------------------
   定位：执行事务池页（TaskPool，路由 p-task，BE-15 事务层）专用 mock 后端，
        并提供该页依赖的两件基础设施（仓库 frontend/src/api 里的）：
          · useApi(load, deps) —— 异步加载 hook（{data,loading,error,retry}），复刻 hooks.ts
          · ApiClientError      —— 带 status / error(body) 的错误类型，供页面 instanceof 判别
   源真相：数据 1:1 移自 frontend/src/api/mocks.ts（tasks）；
          方法语义 1:1 复刻 frontend/src/api/handlers.ts（列表/详情/回写状态机 + week_task_counts）。
   ⚠后端契约：listProjectTasks / getTask / writeBackTask 对应 packages/api-client 同名契约；
            回写硬校验（终态不可回写 409 / done 仅从 pending_acceptance 409）镜像 BE-15 服务层。
   说明：useApi / ApiClientError 为顶层声明（非 IIFE 包裹），以便作为全局被页面裸引用。
   ============================================================ */

/* —— 异步加载 hook（复刻 frontend/src/api/hooks.ts useApi）—— */
function useApi(load, deps) {
  deps = deps || [];
  const [state, setState] = React.useState({ data: null, loading: true, error: null });
  const [nonce, setNonce] = React.useState(0);
  const retry = React.useCallback(() => setNonce((v) => v + 1), []);
  React.useEffect(() => {
    let cancelled = false;
    setState((c) => ({ ...c, loading: true, error: null }));
    load()
      .then((data) => { if (!cancelled) setState({ data, loading: false, error: null }); })
      .catch((error) => { if (!cancelled) setState((c) => ({ ...c, loading: false, error })); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);
  return { ...state, retry };
}

/* —— API 错误类型（带 status + error body；供页面 instanceof 判别并取 detail）—— */
class ApiClientError extends Error {
  constructor(status, error, message) {
    super(message || ('HTTP ' + status));
    this.name = 'ApiClientError';
    this.status = status;
    this.error = error;
  }
}

(function () {
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const nowIso = () => new Date().toISOString();
  const delay = (v, ms = 140) => new Promise((res) => setTimeout(() => res(v), ms));
  const failApi = (status, detail, ms = 140) => new Promise((_, rej) => setTimeout(() => rej(new ApiClientError(status, { detail }, `HTTP ${status}: ${detail}`)), ms));

  /* —— 事务种子（六要素 + 状态 + 回写历史；BE-15）—— */
  const TASKS_SEED = [
    {
      task_id: 'TASK-1001', project_pid: 'PRJ-OPS-CHILD', week_node_id: 9001,
      name: 'Connect top abnormal cases',
      what: 'Wire the top abnormal case categories into the assistant flow.',
      why: 'These cases create the largest support backlog.',
      how: 'Map categories, add routing rules, and validate fallback behavior.',
      acceptance_criteria: ['Top 5 categories are routed', 'Fallback is visible'],
      expected_effect: 'Reduce manual triage for common cases.',
      task_type: 'operation', importance: 4, completion: 55, state: 'in_progress',
      due_at: '2026-06-20T10:00:00+08:00', writebacks: [],
    },
    {
      task_id: 'TASK-1002', project_pid: 'PRJ-OPS-CHILD', week_node_id: 9001,
      name: 'Review fallback copy',
      what: 'Review customer-facing fallback copy.',
      why: 'Fallback copy controls trust when automation cannot finish.',
      how: 'Run review and collect issue fixes.',
      acceptance_criteria: ['Copy passes review'],
      expected_effect: 'Improve fallback clarity.',
      task_type: 'operation', importance: 3, completion: 80, state: 'pending_acceptance',
      due_at: null, writebacks: [],
    },
  ];

  const db = { tasks: clone(TASKS_SEED) };

  // 列表/详情裸 ProjectTask = 去掉 project_pid / writebacks（对齐 handlers.toProjectTask）
  const toProjectTask = (t) => { const rest = { ...t }; delete rest.project_pid; delete rest.writebacks; return clone(rest); }; // 防 Babel-standalone 多脚本 _excluded 冲突：不用 rest 解构

  // 周事务计数（对齐 handlers.taskCounts）
  function taskCounts(tasks) {
    const c = { total: tasks.length, done: 0, in_progress: 0, failed: 0, delayed: 0 };
    tasks.forEach((t) => { if (c[t.state] !== undefined && t.state !== 'total') c[t.state] += 1; });
    return c;
  }

  const taskApi = {
    /* 列表：原型项目按 id 维度组织，无后端 pid 真值——任意进入的项目返回这套演示事务（demo 口径）。 */
    listProjectTasks: (pid) => {
      if (!pid) return delay({ items: [], total: 0 });
      const items = db.tasks.map(toProjectTask);
      return delay({ items, total: items.length });
    },

    getTask: (taskId) => {
      const t = db.tasks.find((x) => x.task_id === taskId);
      if (!t) return failApi(404, 'task not found');
      return delay({ ...toProjectTask(t), writebacks: clone(t.writebacks) });
    },

    /* 回写：镜像 BE-15 状态机硬校验（终态 409 / done 仅从 pending_acceptance 409） */
    writeBackTask: (taskId, body) => {
      const t = db.tasks.find((x) => x.task_id === taskId);
      if (!t) return failApi(404, 'task not found');
      const terminal = t.state === 'done' || t.state === 'failed' || t.state === 'delayed';
      if (terminal) return failApi(409, `cannot write back from terminal state ${t.state}`);
      if (body.result_state === 'done' && t.state !== 'pending_acceptance') return failApi(409, `cannot transition ${t.state} to done`);
      t.writebacks = [...t.writebacks, { result_state: body.result_state, criteria_review: body.criteria_review, created_at: nowIso() }];
      t.state = body.result_state;
      if (body.result_state === 'done') t.completion = 100;
      const siblings = db.tasks.filter((x) => x.week_node_id === t.week_node_id);
      return delay({ task_id: t.task_id, state: t.state, week_task_counts: taskCounts(siblings) });
    },
  };

  window.api = Object.assign(window.api || {}, taskApi);
})();

// 顶层基础设施导出（确保挂到 window，便于跨文件裸引用）
Object.assign(window, { useApi, ApiClientError });
