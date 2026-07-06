/* ============================================================
   执行事务池（真后端）· p-task — pages_task.tsx
   ------------------------------------------------------------
   源真相：frontend/src/v3/pages/TaskPool.tsx（反向移植，近逐字）。
   <script data-presets="typescript,react"> 加载。改写：删 import（依赖走全局：React/Icon/
   Button/Tag/Card/Drawer/EmptyState/Skel/Breadcrumb/api/useApi/ApiClientError）；
   去 export default；IIFE 隔离；注入图标补扫 effect；pid 兜底到 project.id（原型项目以 id 为键）。
   数据/接口/基础设施见 pages_task_data.jsx。
   ============================================================ */
(function () {

const STATE_META: Record<TaskState, { label: string; fg: string; bg: string }> = {
  draft: { label: "草稿", fg: "var(--text-500)", bg: "#F1F3F7" },
  pending_review: { label: "待审核", fg: "var(--warning)", bg: "var(--warning-bg)" },
  in_progress: { label: "进行中", fg: "var(--blue-primary)", bg: "var(--blue-tint)" },
  pending_acceptance: { label: "待验收", fg: "#6D4AE0", bg: "#EEEAFB" },
  done: { label: "已收口", fg: "var(--success)", bg: "var(--success-bg)" },
  delayed: { label: "已延期", fg: "var(--warning)", bg: "var(--warning-bg)" },
  failed: { label: "已失败", fg: "var(--danger)", bg: "var(--danger-bg)" },
};
const TYPE_LABEL: Record<TaskType, string> = {
  design: "设计",
  rd: "研发",
  resource: "资源",
  operation: "运营",
  other: "其他",
};
const RESULT_LABEL: Record<TaskWritebackResultState, string> = {
  done: "完成",
  failed: "失败",
  delayed: "延期",
};
const TERMINAL: ReadonlySet<TaskState> = new Set<TaskState>(["done", "delayed", "failed"]);
/* 列表展示排序：活跃在前，终态沉底 */
const STATE_ORDER: TaskState[] = [
  "pending_acceptance",
  "in_progress",
  "pending_review",
  "draft",
  "delayed",
  "failed",
  "done",
];

function StateBadge({ state }: { state: TaskState }) {
  const meta = STATE_META[state];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 10px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        color: meta.fg,
        background: meta.bg,
        whiteSpace: "nowrap",
      }}
    >
      {meta.label}
    </span>
  );
}

function fmtDue(due: string | null): string {
  if (!due) return "未设截止";
  const d = new Date(due);
  if (Number.isNaN(d.getTime())) return due;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* 项目级汇总（BE-15 列表响应不含 counts，按列表项就地聚合给页头用） */
function summarize(items: ProjectTask[]) {
  const by = (s: TaskState) => items.filter((t) => t.state === s).length;
  return {
    total: items.length,
    in_progress: by("in_progress"),
    pending_acceptance: by("pending_acceptance"),
    done: by("done"),
    blocked: by("failed") + by("delayed"),
  };
}

function TaskCard({ task, onOpen }: { task: ProjectTask; onOpen: () => void }) {
  return (
    <Card
      hover
      pad
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      style={{ cursor: "pointer", display: "flex", flexDirection: "column", gap: 10 }}
      data-testid="task-card"
      data-task-id={task.task_id}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "space-between" }}>
        <Tag mono>{task.task_id}</Tag>
        <StateBadge state={task.state} />
      </div>
      <div className="t-h3" style={{ lineHeight: 1.35 }}>
        {task.name}
      </div>
      <div className="t-caption" style={{ color: "var(--text-500)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
        {task.what}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", fontSize: 12, color: "var(--text-500)" }}>
        <span>{TYPE_LABEL[task.task_type]}</span>
        <span title="重要度">{"★".repeat(task.importance)}{"☆".repeat(Math.max(0, 5 - task.importance))}</span>
        <span title="截止"><Icon name="calendar" size={13} /> {fmtDue(task.due_at)}</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ flex: 1, height: 6, borderRadius: 999, background: "var(--border-200)", overflow: "hidden" }}>
          <div style={{ width: `${task.completion}%`, height: "100%", background: "var(--blue-primary)" }} />
        </div>
        <span style={{ fontSize: 12, color: "var(--text-700)", minWidth: 38, textAlign: "right" }}>{task.completion}%</span>
      </div>
    </Card>
  );
}

/* 六要素只读展示行 */
function MetaRow({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="cd-meta-item" style={{ display: "flex", gap: 12, padding: "6px 0", borderBottom: "1px solid var(--border-200)" }}>
      <span className="cd-meta-k" style={{ width: 72, flexShrink: 0, color: "var(--text-500)", fontSize: 13 }}>{k}</span>
      <span className="cd-meta-v" style={{ color: "var(--text-900)", fontSize: 13, lineHeight: 1.6 }}>{v}</span>
    </div>
  );
}

function TaskPool({ project }: PageProps) {
  React.useEffect(() => { refreshIcons(); const t = setTimeout(() => { try { window.lucide && window.lucide.createIcons({ attrs: { 'stroke-width': 1.5 } }); } catch (e) {} }, 0); return () => clearTimeout(t); });
  const pid = project?.pid ?? project?.id ?? null;
  const projName = project?.name ?? "项目";

  const list = useApi(
    () => (pid ? api.listProjectTasks(pid) : Promise.resolve({ items: [], total: 0 })),
    [pid],
  );
  const items = list.data?.items ?? [];
  const summary = summarize(items);
  const sorted = [...items].sort(
    (a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state),
  );

  /* 详情抽屉 */
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<ProjectTaskDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [detailError, setDetailError] = React.useState<unknown>(null);

  /* 回写表单 */
  const [wbState, setWbState] = React.useState<TaskWritebackResultState>("done");
  const [rows, setRows] = React.useState<CriteriaReviewItem[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [wbError, setWbError] = React.useState<string | null>(null);
  const [wbResult, setWbResult] = React.useState<WeekTaskCounts | null>(null);

  const loadDetail = React.useCallback((taskId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    return api
      .getTask(taskId)
      .then((d) => setDetail(d))
      .catch((e) => setDetailError(e))
      .finally(() => setDetailLoading(false));
  }, []);

  const openDetail = (taskId: string) => {
    setDetailId(taskId);
    setDetail(null);
    setWbError(null);
    setWbResult(null);
    void loadDetail(taskId);
  };
  const closeDetail = () => {
    setDetailId(null);
    setDetail(null);
    setDetailError(null);
    setWbError(null);
    setWbResult(null);
  };

  /* 详情载入后：按验收标准铺回写行，并给一个合法的默认 result */
  React.useEffect(() => {
    if (!detail) return;
    setRows(detail.acceptance_criteria.map((c) => ({ criterion: c, actual: "", evidence: "" })));
    setWbState(detail.state === "pending_acceptance" ? "done" : "delayed");
    setWbError(null);
  }, [detail?.task_id]);

  const setRow = (i: number, patch: Partial<CriteriaReviewItem>) =>
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const rowsComplete = rows.length > 0 && rows.every((r) => r.actual.trim() && r.evidence.trim());

  const submitWriteback = async () => {
    if (!detail) return;
    setSubmitting(true);
    setWbError(null);
    setWbResult(null);
    try {
      const res = await api.writeBackTask(detail.task_id, {
        result_state: wbState,
        criteria_review: rows.map((r) => ({
          criterion: r.criterion,
          actual: r.actual.trim(),
          evidence: r.evidence.trim(),
        })),
      });
      setWbResult(res.week_task_counts);
      await loadDetail(detail.task_id); // 刷新详情：新回写记录 + 新状态
      list.retry(); // 刷新列表：页头汇总
    } catch (e) {
      if (e instanceof ApiClientError) {
        const body = e.error as { detail?: string } | null;
        setWbError(`回写失败（HTTP ${e.status}）：${body?.detail ?? "请检查输入后重试"}`);
      } else {
        setWbError("回写失败：网络异常或服务未响应，请稍后重试");
      }
    } finally {
      setSubmitting(false);
    }
  };

  /* —— 渲染 —— */
  const headRight = (
    <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
      {[
        { k: "事务总数", v: summary.total },
        { k: "进行中", v: summary.in_progress },
        { k: "待验收", v: summary.pending_acceptance },
        { k: "已收口", v: summary.done },
        { k: "失败/延期", v: summary.blocked },
      ].map((c) => (
        <div key={c.k} style={{ textAlign: "center" }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: "var(--text-900)" }}>{c.v}</div>
          <div style={{ fontSize: 12, color: "var(--text-500)" }}>{c.k}</div>
        </div>
      ))}
    </div>
  );

  return (
    <>
      <Breadcrumb items={[{ label: projName }, { label: "执行事务池" }]} />
      <div className="page-head">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="page-head-ico">
            <Icon name="square-check-big" size={22} color="var(--blue-primary)" />
          </span>
          <div>
            <h1 className="t-h1">执行事务池</h1>
            <div className="t-caption" style={{ color: "var(--text-500)" }}>BE-15 事务层 · 六要素 / 三态回写 · 真后端</div>
          </div>
        </div>
        <div className="page-head-right">{!list.loading && !list.error && pid ? headRight : null}</div>
      </div>

      {!pid ? (
        <EmptyState
          glyph="folder-open"
          title="请先进入一个项目"
          desc="执行事务池按项目维度组织。请从项目列表选择一个项目后再查看其事务。"
        />
      ) : list.loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 }} data-testid="task-loading">
          {[0, 1, 2, 3].map((i) => (
            <Card key={i} pad style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <Skel w={120} h={16} />
              <Skel w="80%" h={18} />
              <Skel w="100%" h={32} />
              <Skel w="60%" h={12} />
            </Card>
          ))}
        </div>
      ) : list.error ? (
        <EmptyState
          glyph="triangle-alert"
          title="事务加载失败"
          desc={`无法读取项目「${projName}」的事务列表。请确认后端服务可用后重试。`}
          action={
            <Button variant="primary" icon="refresh-cw" onClick={list.retry}>
              重试
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          glyph="inbox"
          title="暂无事务"
          desc="该项目的 week 级目标尚未拆解出事务（事务由目标拆解节点 n_sub_task 生成）。拆解后将在此呈现。"
        />
      ) : (
        <div
          style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 }}
          data-testid="task-grid"
        >
          {sorted.map((task) => (
            <TaskCard key={task.task_id} task={task} onOpen={() => openDetail(task.task_id)} />
          ))}
        </div>
      )}

      {/* 详情 + 回写抽屉 */}
      <Drawer
        open={!!detailId}
        onClose={closeDetail}
        width={560}
        icon={{ name: "square-check-big" }}
        title={detail ? detail.name : "事务详情"}
        sub={detailId ? detailId : undefined}
        headRight={detail ? <StateBadge state={detail.state} /> : undefined}
      >
        {detailLoading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }} data-testid="detail-loading">
            <Skel w="100%" h={20} />
            <Skel w="90%" h={16} />
            <Skel w="100%" h={120} />
          </div>
        ) : detailError ? (
          <EmptyState
            glyph="triangle-alert"
            title="详情加载失败"
            desc="无法读取该事务详情，请关闭后重试。"
            action={detailId ? <Button variant="primary" onClick={() => loadDetail(detailId)}>重试</Button> : undefined}
          />
        ) : detail ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* 六要素 */}
            <section>
              <div className="t-caption" style={{ color: "var(--text-500)", marginBottom: 6 }}>事务六要素</div>
              <MetaRow k="名称" v={detail.name} />
              <MetaRow k="是什么" v={detail.what} />
              <MetaRow k="为什么" v={detail.why} />
              <MetaRow k="怎么做" v={detail.how} />
              <MetaRow
                k="验收标准"
                v={
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {detail.acceptance_criteria.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                }
              />
              <MetaRow k="预期效果" v={detail.expected_effect} />
            </section>

            {/* 元信息 */}
            <section style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
              <div><span className="t-caption" style={{ color: "var(--text-500)" }}>类型</span><div>{TYPE_LABEL[detail.task_type]}</div></div>
              <div><span className="t-caption" style={{ color: "var(--text-500)" }}>重要度</span><div>{"★".repeat(detail.importance)}{"☆".repeat(Math.max(0, 5 - detail.importance))}</div></div>
              <div><span className="t-caption" style={{ color: "var(--text-500)" }}>完成度</span><div>{detail.completion}%</div></div>
              <div><span className="t-caption" style={{ color: "var(--text-500)" }}>截止</span><div>{fmtDue(detail.due_at)}</div></div>
            </section>

            {/* 回写历史 */}
            <section>
              <div className="t-caption" style={{ color: "var(--text-500)", marginBottom: 8 }}>
                回写历史（{detail.writebacks.length}）
              </div>
              {detail.writebacks.length === 0 ? (
                <div className="t-caption" style={{ color: "var(--text-400)" }}>暂无回写记录。</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }} data-testid="writeback-history">
                  {detail.writebacks.map((wb, i) => (
                    <Card key={i} pad style={{ background: "var(--blue-tint)", display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ color: STATE_META[wb.result_state].fg }}>结果：{RESULT_LABEL[wb.result_state]}</strong>
                        <span className="t-caption" style={{ color: "var(--text-500)" }}>{fmtDue(wb.created_at)}</span>
                      </div>
                      {wb.criteria_review.map((cr, j) => (
                        <div key={j} style={{ fontSize: 13, borderTop: j ? "1px dashed var(--border-200)" : undefined, paddingTop: j ? 6 : 0 }}>
                          <div style={{ color: "var(--text-700)", fontWeight: 600 }}>{cr.criterion}</div>
                          <div style={{ color: "var(--text-900)" }}>实际：{cr.actual}</div>
                          <div style={{ color: "var(--text-500)" }}>证据：{cr.evidence}</div>
                        </div>
                      ))}
                    </Card>
                  ))}
                </div>
              )}
            </section>

            {/* 回写表单 / 终态提示 */}
            {TERMINAL.has(detail.state) ? (
              <div style={{ padding: 12, borderRadius: 8, background: "#F1F3F7", color: "var(--text-500)", fontSize: 13 }}>
                该事务已处于终态「{STATE_META[detail.state].label}」，不可再回写。
              </div>
            ) : (
              <section style={{ borderTop: "1px solid var(--border-200)", paddingTop: 16 }} data-testid="writeback-form">
                <div className="t-h3" style={{ marginBottom: 10 }}>回写事务结果</div>
                <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                  {(["done", "failed", "delayed"] as TaskWritebackResultState[]).map((rs) => {
                    const disabled = rs === "done" && detail.state !== "pending_acceptance";
                    const active = wbState === rs;
                    return (
                      <button
                        key={rs}
                        type="button"
                        disabled={disabled}
                        onClick={() => setWbState(rs)}
                        title={disabled ? "「完成」仅在事务处于「待验收」时可选" : undefined}
                        data-testid={`wb-result-${rs}`}
                        style={{
                          flex: 1,
                          padding: "8px 0",
                          borderRadius: 8,
                          border: `1px solid ${active ? "var(--blue-primary)" : "var(--border-300)"}`,
                          background: active ? "var(--blue-tint)" : "#fff",
                          color: disabled ? "var(--text-400)" : active ? "var(--blue-primary)" : "var(--text-700)",
                          fontWeight: 600,
                          cursor: disabled ? "not-allowed" : "pointer",
                        }}
                      >
                        {RESULT_LABEL[rs]}
                      </button>
                    );
                  })}
                </div>
                {detail.state !== "pending_acceptance" && (
                  <div className="t-caption" style={{ color: "var(--text-500)", marginBottom: 10 }}>
                    当前状态「{STATE_META[detail.state].label}」：可回写为失败/延期；「完成」需先推进到「待验收」。
                  </div>
                )}
                <div className="t-caption" style={{ color: "var(--text-500)", marginBottom: 6 }}>逐条验收回填（只述事实，不评级）</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {rows.map((r, i) => (
                    <div key={i} style={{ border: "1px solid var(--border-200)", borderRadius: 8, padding: 10 }}>
                      <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>{r.criterion}</div>
                      <input
                        placeholder="实际情况"
                        value={r.actual}
                        onChange={(e) => setRow(i, { actual: e.target.value })}
                        data-testid={`wb-actual-${i}`}
                        style={{ width: "100%", marginBottom: 6, padding: "6px 8px", border: "1px solid var(--border-300)", borderRadius: 6, fontSize: 13 }}
                      />
                      <input
                        placeholder="证据（链接 / 说明）"
                        value={r.evidence}
                        onChange={(e) => setRow(i, { evidence: e.target.value })}
                        data-testid={`wb-evidence-${i}`}
                        style={{ width: "100%", padding: "6px 8px", border: "1px solid var(--border-300)", borderRadius: 6, fontSize: 13 }}
                      />
                    </div>
                  ))}
                </div>

                {wbError && (
                  <div style={{ marginTop: 12, padding: 10, borderRadius: 8, background: "var(--danger-bg)", color: "var(--danger)", fontSize: 13 }} data-testid="wb-error">
                    {wbError}
                  </div>
                )}
                {wbResult && !wbError && (
                  <div style={{ marginTop: 12, padding: 10, borderRadius: 8, background: "var(--success-bg)", color: "var(--success)", fontSize: 13 }} data-testid="wb-success">
                    回写成功 · 本周事务：完成 {wbResult.done} / 共 {wbResult.total}（进行中 {wbResult.in_progress} · 失败 {wbResult.failed} · 延期 {wbResult.delayed}）
                  </div>
                )}

                <Button
                  variant="primary"
                  icon="check"
                  onClick={submitWriteback}
                  disabled={submitting || !rowsComplete}
                  data-testid="wb-submit"
                  style={{ marginTop: 14, width: "100%" }}
                >
                  {submitting ? "提交中…" : `提交回写（${RESULT_LABEL[wbState]}）`}
                </Button>
                {!rowsComplete && (
                  <div className="t-caption" style={{ color: "var(--text-400)", marginTop: 6, textAlign: "center" }}>
                    请填写每条验收标准的「实际情况」与「证据」后提交。
                  </div>
                )}
              </section>
            )}
          </div>
        ) : null}
      </Drawer>
    </>
  );
}



Object.assign(window, { TaskPool });
})();
