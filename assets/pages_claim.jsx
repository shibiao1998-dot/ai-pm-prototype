/* ============================================================
   执行事务池 · 深化版（pages_claim.jsx）· 路由 p-task（p-claim 旧路由兼容）
   ------------------------------------------------------------
   原生移植自灰度基线方案稿 413-taskpool/src/App.tsx + dag.tsx（TSX → 老 Babel 架构）。
   issue #413 事务池深化，语义对齐 PRD #409 A1/A2/A3/B2/B3/R2：
     · 五泳道看板（等待前置 / 待认领 / 进行中 / 已收口 / 已终止），8 态状态机
     · 事务卡：大类/小类标签 + 颗粒度锚点（核心交付物）
     · 等待前置硬门槛（A3）：置灰、不可派发
     · 详情抽屉：六要素 + 交付物规格 + 结构化输入引用 + 依赖关系 + 终止单据
     · 依赖 DAG 视图：前置终止/断点 → 橙色虚线 + 下游阻塞上浮
     · AI 圈定待终止：仅圈定与挂起在事务池发生；批量确认统一在「管理工作台 · 介入工作台」
       （terminate_confirm 闸门）处置，本页不再提供重复确认入口（#419 评审统一）。
     · 交互记录 N/10 轮徽标（R2）→ 点开交互记录覆盖层（与事务一一绑定，人↔AI 与 AI↔AI
       统一视图，见 pages_a2a_monitor.jsx；事务详情抽屉内入口也打开同一视图，评审统一）
   数据源：pages_claim_data.jsx 的 TP_* 全局；DAG 内联于本文件。
   全局暴露：ClaimDesk（同名替换旧认领台，路由 p-task/p-claim 不变），供 app.jsx 分发。
   注意：旧 flow/negotiate 子页文件（pages_claim_flow.jsx / pages_claim_negotiate.jsx）保持原样，
     本深化版不再引用它们（入口 HTML 由整合层统一处理）。
   ============================================================ */

/* ---------- 兜底常量：数据不匹配（未知状态/大类/无交互记录）时的安全占位，避免读 undefined 字段整页白屏 ---------- */
const TP_STATUS_FALLBACK = { label: '未知状态', icon: 'circle-help', c: 'var(--text-500)', bg: 'var(--neutral-bg)' };
const TP_BIGCAT_FALLBACK = { label: '未分类', c: 'var(--text-500)', bg: 'var(--neutral-bg)' };
const TP_INTERACTION_FALLBACK = { rounds: 0, cap: 10, overLimit: false, channels: [], lastAt: '—' };
/* 安全取状态 / 大类元数据：命中即用，未命中回退占位（种子数据外的项目形态也能渲染出卡片而非崩溃）。 */
const tpStatusMeta = (status) => (TP_STATUS_META && TP_STATUS_META[status]) || TP_STATUS_FALLBACK;
const tpBigCatMeta = (big) => (TP_BIG_CAT && TP_BIG_CAT[big]) || TP_BIGCAT_FALLBACK;

/* ---------- 大类/小类标签（A1） ---------- */
function TpCatTag({ subCatId }) {
  const sc = tpSubById(subCatId);
  if (!sc) return null;
  const bc = tpBigCatMeta(sc.big);
  return (
    <span className="tp-cat" style={{ color: bc.c, background: bc.bg }} title={`大类：${bc.label} · 小类：${sc.name}`}>
      {bc.label}<span className="tp-cat-sub">/ {sc.name}</span>
    </span>
  );
}

/* ---------- 颗粒度锚点：交付物（A1/A2 铁律②：一事务一核心交付物） ---------- */
function TpDeliverableAnchor({ subCatId }) {
  const sc = tpSubById(subCatId);
  if (!sc) return null;
  return (
    <span className="tp-cat-anchor" title="颗粒度锚点：核心交付物">
      <Icon name="package" size={11} color="var(--text-400)" />{sc.deliverable}
    </span>
  );
}

/* ---------- 交互留痕徽标（R2 · 入口 + 轮次）：点开 → 交互记录覆盖层（与事务一一绑定，人↔AI 与 AI↔AI 同一视图） ---------- */
function TpInteractionBadge({ task, onOpen }) {
  const it = task.interaction || TP_INTERACTION_FALLBACK;
  const chs = it.channels || [];
  const cls = it.overLimit ? 'tp-inter is-over' : it.rounds === 0 ? 'tp-inter is-zero' : 'tp-inter';
  const chLabel = chs.length === 0 ? '' : chs.map(c => (c === 'a2a' ? 'AI↔AI' : '人↔AI')).join(' · ');
  return (
    <span className={cls} title={it.rounds === 0 ? '尚无交互记录' : '点开查看交互记录（逐轮留痕）'}
      onClick={e => { e.stopPropagation(); if (it.rounds > 0) onOpen(task); }}>
      <Icon name="messages-square" size={11} color="currentColor" />
      交互记录 {it.rounds}{it.overLimit ? ' / 10 超限' : ` / ${it.cap}`}轮
      {chLabel && <span className="tp-inter-ch">· {chLabel}</span>}
    </span>
  );
}

/* ---------- 事务卡（含 8 态渲染 + 等待前置硬门槛 + 已终止） ---------- */
function TpTaskCard({ task, onOpen, onOpenInteraction, onClaim }) {
  const st = tpStatusMeta(task.status);
  const isWaiting = task.status === 'waiting';
  const isTerminated = task.status === 'terminated';
  const cardCls = `cl-card is-clickable${isWaiting ? ' is-waiting' : ''}${isTerminated ? ' is-terminated' : ''}`;

  return (
    <div className={cardCls} data-status={task.status} onClick={() => onOpen(task)} title="点击查看事务单详情">
      <div className="cl-card-top">
        <span className="cl-card-id mono">{task.id}</span>
        {/* 直通需求：未经定性、不挂目标的独立事务（过渡通道），必须与规划拆出的事务可区分 */}
        {task.direct && <span className="cl-ext-chip" title="提出人直通需求：原文打包、未经 AI 预处理、不挂任何目标；无交互派发 AI 员工平台">
          <Icon name="zap" size={10} color="var(--warning)" />直通需求</span>}
        {/* 延期标签：接单人提交延期申请后挂出（新截止见单据抽屉） */}
        {task.ext && <span className="cl-ext-chip"><Icon name="alarm-clock" size={10} color="var(--warning)" />延期至 {task.ext.to}</span>}
        <span className="cl-card-status" style={{ color: st.c, background: st.bg }}>
          <Icon name={st.icon} size={11} color={st.c} className={st.spin ? 'spin' : ''} />{st.label}
        </span>
      </div>

      {/* 大类/小类标签 + 颗粒度锚点（A1/A2） */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 9 }}>
        <TpCatTag subCatId={task.subCatId} />
        <TpDeliverableAnchor subCatId={task.subCatId} />
      </div>

      <div className="cl-card-title" style={{ marginTop: 9 }}>
        {task.title}<Icon name="chevron-right" size={13} color="var(--text-400)" className="cl-card-arrow" />
      </div>
      <div className="cl-card-desc">{task.desc}</div>

      {/* 承接方 + 进度（非 waiting/open） */}
      {task.exec && task.status !== 'waiting' && (
        <div className="cl-card-assignee">
          <span className="cl-ava-wrap">
            {task.exec === 'ai'
              ? <span className="cl-ava is-ai"><Icon name="bot" size={13} color="var(--ai)" /></span>
              : <span className="cl-ava">{task.byName ? task.byName[0] : '?'}</span>}
            <span className="cl-ava-meta"><span className="cl-ava-name">{task.byName}</span><span className="cl-ava-sub">{task.bySub}</span></span>
          </span>
        </div>
      )}
      {typeof task.progress === 'number' && task.status !== 'waiting' && task.status !== 'open' && (
        <div className="cl-prog">
          <span className="cl-prog-bar"><span className="cl-prog-fill" style={{ width: (task.progress || 0) + '%', background: st.c }} /></span>
          <span className="cl-prog-n mono">{task.progress || 0}%</span>
        </div>
      )}

      {/* 等待前置硬门槛（A3）：置灰不可派 */}
      {isWaiting && (
        <>
          <div className={`tp-gate${task.blockedNote ? ' is-blocked' : ''}`}>
            <Icon name={task.blockedNote ? 'alert-triangle' : 'lock'} size={13} color={task.blockedNote ? 'var(--warning)' : 'var(--text-400)'} />
            <span>{task.note}</span>
          </div>
          <div className="tp-gate-btn" onClick={e => e.stopPropagation()}>
            <button className="cl-btn primary" disabled title="前置未验收通过，不可认领/派发">
              <Icon name="lock" size={13} color="#fff" />等待前置 · 不可派发
            </button>
          </div>
        </>
      )}

      {/* 待认领（就绪） */}
      {task.status === 'open' && (
        <div className="cl-card-acts" onClick={e => e.stopPropagation()}>
          {/* 接单闭环入口：AI 已自动预处理，点开「接单确认」抽屉核对人机分工后确认成立 */}
          <button className="cl-btn primary" onClick={() => (onClaim || onOpen)(task)}><Icon name="hand" size={14} color="#fff" />我接单</button>
        </div>
      )}
      {/* 人机协作中：继续协作 / 回传入口——本人承接的进行中/验收中事务均可进闭环抽屉
          （含种子数据的存量事务：无 _loop 时由闭环抽屉用 tpBuildClaimPlan 兜底初始化） */}
      {(task._loop || (task.exec === 'human' && /苏婧|^我/.test(task.byName || ''))) && (task.status === 'doing' || task.status === 'checking') && (
        <div className="cl-card-acts" onClick={e => e.stopPropagation()}>
          <button className="cl-btn primary" onClick={() => (onClaim || onOpen)(task)}>
            <Icon name={task.status === 'checking' ? 'loader-2' : 'messages-square'} size={14} color="#fff" className={task.status === 'checking' ? 'spin' : ''} />
            {task.status === 'checking' ? '验收核验中 · 查看' : '继续协作 / 回传'}
          </button>
        </div>
      )}

      {/* 验收中 / 卡点 */}
      {task.status === 'checking' && (
        <div className="cl-verify"><Icon name="loader-2" size={12} color="var(--ai)" className="spin" /><span>验收 AI 正对照验收标准自动核验 · 无需人工确认</span></div>
      )}
      {task.status === 'blocked' && (
        <div className="cl-verify blocked"><Icon name="alert-triangle" size={12} color="var(--warning)" /><span>{task.note}<b className="cl-verify-esc"><Icon name="corner-up-right" size={11} color="var(--warning)" />已升级人工裁处</b></span></div>
      )}

      {/* 已终止（B2/B3）：终止原因摘要 */}
      {isTerminated && task.termination && (
        <div className="tp-term-mini">
          <Icon name="ban" size={13} color="var(--text-500)" />
          <span>
            {task.termination.noFeedback
              ? <b className="tp-term-noreply">无反馈终止（48h 兜底关单）</b>
              : <>因 <b>{task.termination.sourceRef}</b> 终止 · {task.termination.reason}</>}
          </span>
        </div>
      )}

      {/* 交互留痕入口（R2） */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 11, flexWrap: 'wrap' }}>
        <TpInteractionBadge task={task} onOpen={onOpenInteraction} />
        {/* 卡面只显紧凑日期（防撑爆泳道）；完整截止（含时刻/周次）看单据抽屉 */}
        {task.spec && task.six && <span className="cl-card-est" style={{ marginLeft: 'auto' }}><Icon name="flag" size={11} color="var(--text-400)" />{String(task.six.dl).split(' ')[0]}</span>}
      </div>
    </div>
  );
}

/* ---------- 事务详情抽屉：事务说明书（四组十三字段）+ 交付物规格 + 输入引用 + 依赖 + 终止单据 ---------- */
function TpTaskDrawer({ task, onClose, onOpenDag, onOpenInteraction, tasks, deps }) {
  // 产出物预览二级弹层：当前查看的产出物（null = 关闭）；Hooks 须在任何 early-return 之前
  const [artView, setArtView] = React.useState(null);
  // 交互记录二级层：调用方未接管时，内部直接打开同一交互记录覆盖层（A2AMonitorOverlay，
  // 与事务池入口完全一致——评审统一，全系统只有一种交互记录呈现）
  const [interView, setInterView] = React.useState(false);
  // 终止溯源二级弹层：关联意见/变更单据可点开回看（评审：方便追溯是哪次动作导致终止）
  const [termSrc, setTermSrc] = React.useState(false);
  React.useEffect(() => { setArtView(null); setInterView(false); setTermSrc(false); }, [task && task.id]);   // 切换事务时关掉二级层
  if (!task) return null;
  // 交互入口：外部处理器优先（事务池先关抽屉再开覆盖层），否则就地打开同一覆盖层
  const openInter = onOpenInteraction || (() => setInterView(true));
  if (!task) return null;
  const st = tpStatusMeta(task.status);
  /* 事务池之外的宿主（如阶段目标详情抽屉）可传自己的 tasks/deps 作用域；缺省仍读事务池全局（向后兼容） */
  const pool = tasks || TP_TASKS;
  const predIds = deps ? deps.filter(e => e.to === task.id).map(e => e.from) : tpPredecessorsOf(task.id);
  const succIds = deps ? deps.filter(e => e.from === task.id).map(e => e.to) : tpSuccessorsOf(task.id);
  const preds = predIds.map(id => pool.find(t => t.id === id)).filter(Boolean);
  const succs = succIds.map(id => pool.find(t => t.id === id)).filter(Boolean);
  const blockedPred = preds.find(p => p.status === 'terminated' || p.status === 'blocked');
  const six = task.six || {};
  const spec = task.spec || {};

  return (
    <Drawer open={!!task} onClose={onClose} width={560}
      icon={{ name: 'square-check-big' }} title={task.title} sub={task.id}
      headRight={<span className="tp-drw-status" style={{ color: st.c, background: st.bg }}>
        <Icon name={st.icon} size={12} color={st.c} className={st.spin ? 'spin' : ''} />{st.label}
      </span>}>

      {/* 分类 + 交互入口 */}
      <div className="cls-meta">
        <TpCatTag subCatId={task.subCatId} />
        <TpDeliverableAnchor subCatId={task.subCatId} />
        <span style={{ marginLeft: 'auto' }}><TpInteractionBadge task={task} onOpen={openInter} /></span>
      </div>

      {/* 事务说明书（原六要素扩展）：四组十三字段 = 派发给执行者（人 / AI）的完整任务说明；
          分组定义集中在 TP_BRIEF_GROUPS（pages_claim_data.jsx），缺失字段跳过不占行；
          验收标准按「；」拆成可逐条核验的清单渲染 */}
      <div className="cls-group-label">事务说明书</div>
      <div className="cls-six">
        {(window.TP_BRIEF_GROUPS || []).map(g => {
          {/* 本组内有值的字段才渲染；整组无值则整组隐藏（兼容旧数据只有 6 字段的情况） */}
          const rows = g.rows.filter(r => six[r[0]]);
          if (!rows.length) return null;
          return (
            <React.Fragment key={g.id}>
              <div className="cls-six-sub">{g.label}</div>
              {rows.map(([key, label, icon]) => (
                <div className="cls-six-row" key={key}>
                  <span className="cls-six-k"><Icon name={icon} size={13} color="var(--text-400)" />{label}</span>
                  {key === 'accept' ? (
                    /* 验收标准：拆成逐条可核验清单（AI 自动验收即按此清单逐条核对） */
                    <span className="cls-six-v">
                      {String(six.accept).split(/；|;/).filter(Boolean).map((item, i) => (
                        <span className="cls-six-check" key={i}><Icon name="check" size={12} color="var(--success)" />{item.trim()}</span>
                      ))}
                    </span>
                  ) : (
                    <span className="cls-six-v">{six[key]}</span>
                  )}
                </div>
              ))}
            </React.Fragment>
          );
        })}
      </div>

      {/* 交付物规格（A2）：无 spec 的事务（历史版本归档快照）隐藏整区，不渲染空格子 */}
      {task.spec && <>
      <div className="cls-group-label">交付物规格</div>
      <div className="tp-spec">
        <div className="tp-spec-cell"><div className="tp-spec-k">产出物类型</div><div className="tp-spec-v">{spec.type}</div></div>
        <div className="tp-spec-cell"><div className="tp-spec-k">格式</div><div className="tp-spec-v">{spec.format}</div></div>
        <div className="tp-spec-cell"><div className="tp-spec-k">份数</div><div className="tp-spec-v">{spec.count}</div></div>
      </div>
      {spec.note && (
        <div className="tp-spec-note"><Icon name="info" size={12} color="var(--ai)" /><span>{spec.note}</span></div>
      )}
      </>}

      {/* 结构化输入引用（A2） */}
      <div className="cls-group-label">结构化输入引用</div>
      <div className="tp-inputs">
        {(task.inputs || []).length === 0 && <div className="tp-input-empty">无前置输入依赖（源头事务）</div>}
        {(task.inputs || []).map((inp, i) => (
          <div className={`tp-input ${inp.ready ? 'is-ready' : 'is-pending'}`} key={i}>
            <Icon name={inp.kind === 'task' ? 'git-commit-horizontal' : 'file-text'} size={14} color={inp.ready ? 'var(--success)' : 'var(--text-400)'} />
            <span className="tp-input-label">{inp.label}</span>
            <span className={`tp-input-tag ${inp.ready ? 'ready' : 'pending'}`}>{inp.ready ? '已回填' : '待前置验收'}</span>
          </div>
        ))}
      </div>

      {/* 依赖关系（A3 硬门槛 + 阻塞上浮） */}
      <div className="cls-group-label">依赖关系</div>
      <div className="tp-dep">
        <div>
          <div className="tp-dep-group-l">前置事务（全部验收通过 → 本事务方可认领/派发）</div>
          {preds.length === 0 ? <div className="tp-dep-none">无前置（源头事务）</div> : preds.map(p => {
            const ps = tpStatusMeta(p.status);
            return (
              <div className="tp-dep-node" key={p.id}>
                <span className="tp-dep-id">{p.id}</span>
                <span className="tp-dep-title">{p.title}</span>
                <span className="tp-dep-st"><span className="tp-drw-status" style={{ color: ps.c, background: ps.bg, fontSize: 11, padding: '2px 8px' }}><Icon name={ps.icon} size={10} color={ps.c} />{ps.label}</span></span>
              </div>
            );
          })}
        </div>
        <div>
          <div className="tp-dep-group-l">下游事务（本事务验收后自动解锁）</div>
          {succs.length === 0 ? <div className="tp-dep-none">无下游</div> : succs.map(s => {
            const ss = tpStatusMeta(s.status);
            return (
              <div className="tp-dep-node" key={s.id}>
                <span className="tp-dep-id">{s.id}</span>
                <span className="tp-dep-title">{s.title}</span>
                <span className="tp-dep-st"><span className="tp-drw-status" style={{ color: ss.c, background: ss.bg, fontSize: 11, padding: '2px 8px' }}><Icon name={ss.icon} size={10} color={ss.c} />{ss.label}</span></span>
              </div>
            );
          })}
        </div>
        {(task.status === 'waiting' || blockedPred) && (
          <div className="tp-dep-alert">
            <Icon name="alert-triangle" size={13} color="var(--warning)" />
            <span>
              {blockedPred
                ? <>前置 <b>{blockedPred.id}</b> 处于「{tpStatusMeta(blockedPred.status).label}」——依赖链阻塞已上浮，等待重拆改挂或一并圈定终止。</>
                : <>前置未全部验收通过，本事务处于「等待前置」硬门槛，不可认领/派发。</>}
            </span>
          </div>
        )}
        {onOpenDag && (
        <div className="tp-dep-fullbtn">
          <Button variant="secondary" size="sm" icon="git-fork" onClick={onOpenDag}>查看完整依赖 DAG 视图</Button>
        </div>
        )}
      </div>

      {/* 产出物（事务交付的具体内容：口径说明 / 数据表 / 报告…）：点卡片预览详情，支持下载。
          数据来源：task.artifacts（显式产出物，含 body 全文）+ trace 里 kind='artifact' 的条目（兼容旧数据，
          无 body 时由 tpArtifactFallback 生成预览文本）；两者按 name 去重，显式产出物优先 */}
      {(() => {
        const arts = tpCollectArtifacts(task);
        if (!arts.length) return null;
        return (
          <>
            <div className="cls-group-label">产出物</div>
            <div className="tp-arts">
              {arts.map((a, i) => (
                <button className="tp-art" key={i} onClick={() => setArtView(a)} title="点击查看详情">
                  <span className="tp-art-ico"><Icon name={TP_ART_META(a.format).icon} size={15} color={TP_ART_META(a.format).c} /></span>
                  <span className="tp-art-main">
                    <span className="tp-art-name">{a.name}</span>
                    <span className="tp-art-meta mono">{a.type}{a.at ? ' · ' + a.at : ''}{a.who ? ' · ' + a.who : ''}</span>
                  </span>
                  <span className="tp-art-fmt mono">{a.format}</span>
                  <span className="tp-art-dl" role="button" title="下载"
                    onClick={(e) => { e.stopPropagation(); tpDownloadArtifact(a); }}>
                    <Icon name="download" size={13} color="var(--blue-primary)" />
                  </span>
                </button>
              ))}
            </div>
          </>
        );
      })()}

      {/* 沉淀 · 留痕（完成过程中产生的执行记录与产物；仅携 trace 的事务渲染，事务池种子不受影响） */}
      {Array.isArray(task.trace) && task.trace.length > 0 && (
        <>
          <div className="cls-group-label">沉淀 · 留痕</div>
          <div className="tp-trace">
            {task.trace.map((x, i) => (
              <div className="tp-trace-row" key={i} data-clickable={x.kind === 'artifact' || undefined}
                onClick={x.kind === 'artifact' ? () => setArtView(tpArtFromTrace(x, task)) : undefined}>
                <span className="tp-trace-ico"><Icon name={x.kind === 'artifact' ? 'file-check' : 'activity'} size={13} color={x.kind === 'artifact' ? 'var(--success)' : 'var(--ai)'} /></span>
                <span className="tp-trace-main">
                  <span className="tp-trace-text">{x.kind === 'artifact' ? <b>{x.text}</b> : x.text}{x.link && <span className="tp-trace-link mono">{x.link}</span>}</span>
                  <span className="tp-trace-meta mono">{x.at}{x.who ? ' · ' + x.who : ''}</span>
                </span>
                {x.kind === 'artifact' && <span className="tp-trace-tag">产物 · 点击查看</span>}
              </div>
            ))}
          </div>
        </>
      )}

      {/* 终止单据（B2/B3） */}
      {task.status === 'terminated' && task.termination && (
        <>
          <div className="cls-group-label">终止单据</div>
          <div className="tp-term">
            <div className="tp-term-row">
              <span className="tp-term-k"><Icon name="octagon-x" size={13} color="var(--text-400)" />终止原因</span>
              <span className="tp-term-v">
                {task.termination.reason}
                <div style={{ marginTop: 6 }}>
                  {/* 关联源：携带溯源单据（termination.source）时可点开回看，内容与意见池拍板/目标变更单据同口径 */}
                  {task.termination.source ? (
                    <button className="tp-src tp-src-link" onClick={() => setTermSrc(true)} title="点开回看拍板/变更单据，追溯终止来源">
                      <Icon name={task.termination.sourceKind === 'opinion' ? 'message-square-quote' : 'git-branch'} size={11} color="var(--blue-primary)" />
                      关联{task.termination.sourceKind === 'opinion' ? '意见' : '意图'}：{task.termination.sourceRef}
                      <Icon name="chevron-right" size={11} color="var(--blue-primary)" />
                    </button>
                  ) : (
                    <span className="tp-src"><Icon name={task.termination.sourceKind === 'opinion' ? 'message-square-quote' : 'git-branch'} size={11} color="var(--blue-primary)" />关联{task.termination.sourceKind === 'opinion' ? '意见' : '意图'}：{task.termination.sourceRef}</span>
                  )}
                </div>
              </span>
            </div>
            <div className="tp-term-row">
              <span className="tp-term-k"><Icon name="activity" size={13} color="var(--text-400)" />进度反馈</span>
              <span className="tp-term-v">
                {task.termination.noFeedback
                  ? <span className="tp-noreply-badge"><Icon name="clock-alert" size={11} color="var(--warning)" />无反馈终止 · 48h 超时兜底关单</span>
                  : (task.termination.progressFeedback || '—')}
              </span>
            </div>
            <div className="tp-term-row">
              <span className="tp-term-k"><Icon name="archive" size={13} color="var(--text-400)" />半成品指针</span>
              <span className="tp-term-v">
                <span className="tp-half"><Icon name="paperclip" size={12} color="var(--text-400)" /><span>{task.termination.halfDone || '无半成品留存'}</span></span>
              </span>
            </div>
            <div className="tp-term-row">
              <span className="tp-term-k"><Icon name="calendar-check" size={13} color="var(--text-400)" />确认时间</span>
              <span className="tp-term-v">{task.termination.confirmedAt} · 已从阶段汇聚剔除、不产验收档位</span>
            </div>
          </div>
        </>
      )}

      {/* 产出物预览二级弹层（查看详情 + 下载） */}
      <TpArtifactViewer art={artView} onClose={() => setArtView(null)} />
      {/* 交互记录覆盖层：与事务池「交互记录」徽标同一视图（pages_a2a_monitor.jsx，评审统一：无第二种呈现） */}
      {interView && window.A2AMonitorOverlay && <window.A2AMonitorOverlay task={task} onClose={() => setInterView(false)} />}
      {/* 终止溯源二级弹层：拍板/变更单据回看 */}
      {termSrc && task.termination && task.termination.source && <TpTermSourceView task={task} onClose={() => setTermSrc(false)} />}
    </Drawer>
  );
}

/* ---------- 产出物：元信息 / 收集 / 预览 / 下载 ----------
   产出物模型 { name 名称 / type 类型（口径说明·数据表·报告…）/ format Markdown|CSV / at / who / body 全文 }。
   ⚠后端契约：GET /api/exec-tasks/{id}/artifacts 返回产出物列表；GET .../artifacts/{aid}/download 返回原文件。
   mock 侧 body 直接内联；下载用 Blob 生成（Markdown → .md，CSV → .csv）。 */
const TP_ART_META = (format) => format === 'CSV'
  ? { icon: 'table', c: 'var(--success)', mime: 'text/csv;charset=utf-8', ext: '.csv' }
  : { icon: 'file-text', c: 'var(--blue-primary)', mime: 'text/markdown;charset=utf-8', ext: '.md' };

/* trace 里的产物条目（无 body）→ 生成可预览的占位正文（仍可下载，避免旧数据点开空白） */
function tpArtFromTrace(x, task) {
  if (x.art) return { at: x.at, who: x.who, ...x.art };
  return { name: x.text, type: '执行产物', format: 'Markdown', at: x.at, who: x.who,
    body: `# ${x.text}\n\n> 本产出物由「${x.who || task.byName || '执行方'}」在事务「${task.title}」执行过程中产出。\n\n交付要求：${(task.six && task.six.deliver) || '—'}\n\n验收标准：${(task.six && task.six.accept) || '—'}${x.link ? `\n\n关联位置：${x.link}` : ''}` };
}

/* 收集一个事务的全部产出物：显式 artifacts 优先，trace 产物按名称去重补位 */
function tpCollectArtifacts(task) {
  const list = (task.artifacts || []).slice();
  const names = {}; list.forEach(a => (names[a.name] = 1));
  (task.trace || []).filter(x => x.kind === 'artifact' && !names[x.text])
    .forEach(x => list.push(tpArtFromTrace(x, task)));
  return list;
}

/* 下载：body → Blob → 临时 <a download>（mock 环境直接生成文件；真实实现改走下载接口） */
function tpDownloadArtifact(a) {
  const meta = TP_ART_META(a.format);
  const blob = new Blob([a.body || a.name], { type: meta.mime });
  const url = URL.createObjectURL(blob);
  const el = document.createElement('a');
  el.href = url; el.download = a.name.replace(/[\/\\:*?"<>|]/g, '／') + meta.ext;
  document.body.appendChild(el); el.click();
  setTimeout(() => { document.body.removeChild(el); URL.revokeObjectURL(url); }, 0);
}

/* Markdown-lite 渲染（标题 / 引用 / 列表 / 粗体 / 表格行）：够用于口径说明·报告类文档预览，不引入外部库 */
function TpMdLite({ text }) {
  const lines = String(text || '').split('\n');
  const out = []; let table = null;
  const flushTable = (k) => { if (table) { out.push(<table className="tp-art-tb" key={'tb' + k}><tbody>{table}</tbody></table>); table = null; } };
  const inline = (s) => s.split(/(\*\*[^*]+\*\*)/g).map((seg, i) =>
    seg.startsWith('**') ? <b key={i}>{seg.slice(2, -2)}</b> : seg);
  lines.forEach((ln, i) => {
    if (/^\s*\|/.test(ln)) {
      if (/^\s*\|[\s\-|:]+\|\s*$/.test(ln)) return;   // 分隔行跳过
      const cells = ln.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      table = table || [];
      table.push(<tr key={i}>{cells.map((c, j) => table.length === 0 ? <th key={j}>{inline(c)}</th> : <td key={j}>{inline(c)}</td>)}</tr>);
      return;
    }
    flushTable(i);
    if (/^### /.test(ln)) out.push(<h5 key={i}>{inline(ln.slice(4))}</h5>);
    else if (/^## /.test(ln)) out.push(<h4 key={i}>{inline(ln.slice(3))}</h4>);
    else if (/^# /.test(ln)) out.push(<h3 key={i}>{inline(ln.slice(2))}</h3>);
    else if (/^> /.test(ln)) out.push(<blockquote key={i}>{inline(ln.slice(2))}</blockquote>);
    else if (/^[-·] /.test(ln)) out.push(<li key={i}>{inline(ln.slice(2))}</li>);
    else if (ln.trim() === '') out.push(<div key={i} style={{ height: 6 }} />);
    else out.push(<p key={i}>{inline(ln)}</p>);
  });
  flushTable('end');
  return <div className="tp-art-md">{out}</div>;
}

/* CSV 预览：首行作表头，逐行逐格渲染（mock 数据量小，不做虚拟滚动） */
function TpCsvTable({ text }) {
  const rows = String(text || '').trim().split('\n').map(r => r.split(','));
  if (!rows.length) return null;
  return (
    <table className="tp-art-tb">
      <thead><tr>{rows[0].map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
      <tbody>{rows.slice(1).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={/^[\d.,%¥\-↑↓]+$/.test(c.trim()) ? 'mono' : ''}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

/* 产出物预览二级弹层：居中模态（叠在事务抽屉之上），头部 = 名称 + 类型/来源，右上下载 + 关闭 */
function TpArtifactViewer({ art, onClose }) {
  React.useEffect(() => { window.refreshIcons && refreshIcons(); });
  if (!art) return null;
  const meta = TP_ART_META(art.format);
  return (
    <div className="tp-artv-overlay" onClick={onClose}>
      <div className="tp-artv" onClick={e => e.stopPropagation()} role="dialog" aria-label={art.name}>
        <div className="tp-artv-head">
          <span className="tp-artv-ico"><Icon name={meta.icon} size={16} color={meta.c} /></span>
          <span className="tp-artv-tt">
            <b>{art.name}</b>
            <span className="mono">{art.type} · {art.format}{art.at ? ' · ' + art.at : ''}{art.who ? ' · ' + art.who : ''}</span>
          </span>
          <Button variant="secondary" size="sm" icon="download" onClick={() => tpDownloadArtifact(art)}>下载</Button>
          <button className="tp-artv-x" onClick={onClose} aria-label="关闭"><Icon name="x" size={15} color="var(--text-500)" /></button>
        </div>
        <div className="tp-artv-body">
          {art.format === 'CSV' ? <TpCsvTable text={art.body} /> : <TpMdLite text={art.body} />}
        </div>
      </div>
    </div>
  );
}

/* 「交互记录」逐轮留痕弹层（旧 TpInteractionLog）已删除——评审统一：全系统只有一种
   交互记录呈现，即 pages_a2a_monitor.jsx 的 A2AMonitorOverlay（与事务一一绑定，
   人↔AI 与 AI↔AI 同一时间线）。⚠后端契约：GET /api/exec-tasks/{id}/interactions。 */

/* ---------- 终止溯源弹层（TpTermSourceView） ----------
   评审：终止单据的「关联意见/意图」可点开回看源头单据——内容与意见池拍板（议题/
   备选方案/分歧点/拍板结论与理由/影响面）或目标变更单据同口径，方便追溯是哪次
   动作导致本事务被终止。数据：task.termination.source（与拍板单据同源，见
   pages_claim_data.jsx 的 ⚠后端契约）。复用 tp-artv 弹窗外壳。 */
function TpTermSourceView({ task, onClose }) {
  React.useEffect(() => { window.refreshIcons && refreshIcons(); });
  const s = task.termination.source;
  const isOpinion = s.kind === 'opinion';
  return (
    <div className="tp-artv-overlay" onClick={onClose}>
      <div className="tp-artv" onClick={e => e.stopPropagation()} role="dialog" aria-label="终止溯源">
        <div className="tp-artv-head">
          <span className="tp-artv-ico"><Icon name={isOpinion ? 'message-square-quote' : 'git-branch'} size={16} color="var(--blue-primary)" /></span>
          <span className="tp-artv-tt">
            <b>终止溯源 · {s.id}</b>
            <span className="mono">{s.title} · {s.gate}</span>
          </span>
          <button className="tp-artv-x" onClick={onClose} aria-label="关闭"><Icon name="x" size={15} color="var(--text-500)" /></button>
        </div>
        <div className="tp-artv-body">
          <div className="tp-tsrc">
            {isOpinion && s.opinions && <div className="tp-tsrc-row"><span className="tp-tsrc-k">意见池</span><span className="tp-tsrc-v">{s.opinions}</span></div>}
            {s.divergence && <div className="tp-tsrc-row"><span className="tp-tsrc-k">分歧点</span><span className="tp-tsrc-v">{s.divergence}</span></div>}

            {/* 备选方案：采纳/驳回标识，与意见池拍板呈现同口径 */}
            {s.options && s.options.length > 0 && (
              <div className="tp-tsrc-row">
                <span className="tp-tsrc-k">备选方案</span>
                <span className="tp-tsrc-v">
                  {s.options.map((o, i) => (
                    <span className={`tp-tsrc-opt${o.picked ? ' picked' : ''}`} key={i}>
                      <Icon name={o.picked ? 'circle-check' : 'circle-x'} size={13} color={o.picked ? 'var(--success)' : 'var(--text-400)'} />
                      <span className="tp-tsrc-opt-main"><b>{o.name}</b>{o.note && <em>{o.note}</em>}</span>
                      <span className={`tp-tsrc-opt-tag${o.picked ? ' is-picked' : ''}`}>{o.picked ? '采纳' : '驳回'}</span>
                    </span>
                  ))}
                </span>
              </div>
            )}

            <div className="tp-tsrc-row"><span className="tp-tsrc-k">{isOpinion ? '拍板理由' : '变更理由'}</span><span className="tp-tsrc-v">{s.reason}</span></div>
            {/* 单行内容包一层行内容器，避免被 .tp-tsrc-v 的纵向 flex 拆成多行 */}
            <div className="tp-tsrc-row"><span className="tp-tsrc-k">{isOpinion ? '拍板人' : '决策人'}</span><span className="tp-tsrc-v"><span>{s.decidedBy} · <span className="mono">{s.decidedAt}</span></span></span></div>
            {s.impact && (
              <div className="tp-tsrc-row">
                <span className="tp-tsrc-k">影响面</span>
                <span className="tp-tsrc-v tp-tsrc-impact"><Icon name="git-fork" size={13} color="var(--warning)" />{s.impact}</span>
              </div>
            )}
            <div className="tp-tsrc-foot">本单据与{isOpinion ? '意见池拍板' : '目标变更'}记录同源，供终止溯源回查；处置入口在对应模块，此处只读。</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- 阶段目标版本选择器 ----------
   系统统一「按钮 + 浮层菜单 + 背板关闭 + 选中打勾」范式（与 ObmPfSelect / VersionPicker 同规范），
   不用原生 <select>。显示口径（评审统一）：只显版本号 + 起止日期 + 周期，不用目标名称
   做标签（目标名称属项目主页目标域）；历史版本选项附结果摘要，当前版本挂「当前」标。 */
function TpVerSelect({ versions, verId, onChange }) {
  const [open, setOpen] = React.useState(false);
  const cur = versions.find(v => v.id === verId) || versions[0];
  const choose = (id) => { onChange(id); setOpen(false); };
  return (
    <div className="tp-ver">
      <button className="tp-ver-btn" data-on={open} onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open}>
        <Icon name="calendar-range" size={13} color="var(--text-400)" />
        {/* 版本号（主版本＝所承接中短期目标、次版本＝阶段序号）+ 起止日期（目标名称不入标签） */}
        <span className="tp-ver-cur mono">{cur.ver || 'v1.1'}{cur.range ? ` · ${cur.range}` : ''}</span>
        <span className={`tp-ver-tag${cur.current ? ' is-cur' : ''}`}>{cur.current ? '当前' : '只读'}</span>
        <Icon name="chevron-down" size={14} color="var(--text-400)" />
      </button>
      {open && (
        <>
          <div className="tp-ver-backdrop" onClick={() => setOpen(false)} />
          <div className="tp-ver-menu" role="listbox">
            {versions.map(v => (
              <button key={v.id} className="tp-ver-opt" data-on={v.id === verId} role="option" aria-selected={v.id === verId} onClick={() => choose(v.id)}>
                <span className="tp-ver-opt-main">
                  <span className="tp-ver-opt-t mono">{v.ver || 'v1.1'}{v.range ? ` · ${v.range}` : ''}{v.current && <span className="tp-ver-tag is-cur">当前</span>}</span>
                  <span className="tp-ver-opt-s">{v.mid ? `承接中短期目标 ${v.mid}` : ''}{v.days ? `${v.mid ? ' · ' : ''}周期 ${v.days} 天` : ''}{v.note ? ' · ' + v.note : ''}</span>
                </span>
                {v.id === verId
                  ? <Icon name="check" size={15} color="var(--blue-primary)" />
                  : <span className="tp-ver-opt-spacer" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- 分类字典管理页（A1 · master-data） ----------
   评审口径：① 大类筛选用下拉框（全部 / 逐个大类）+ 搜索框配合——大类扩展后
   标签行不再冗长；② 「新增分类」大类/小类均可新增：自然语言描述 → AI 整理成
   结构化草案 → 确认入字典（本页为会话级演示，刷新还原；真实落库见
   pages_claim_data.jsx tpDictDraftFromText 的 ⚠后端契约）。 */

/* 大类筛选下拉框：系统统一「按钮 + 浮层菜单 + 背板关闭 + 选中打勾」范式（与 TpVerSelect 同规范） */
function TpDictBigSelect({ bigCats, counts, value, onChange }) {
  const [open, setOpen] = React.useState(false);
  const opts = [{ key: 'all', label: '全部大类' }].concat(Object.keys(bigCats).map(k => ({ key: k, label: bigCats[k].label })));
  const cur = opts.find(o => o.key === value) || opts[0];
  const choose = (k) => { onChange(k); setOpen(false); };
  return (
    <div className="tp-dsel">
      <button className="tp-dsel-btn" data-on={open} onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open}>
        <Icon name="layers" size={13} color="var(--text-400)" />
        <span className="tp-dsel-cur">{cur.label}</span>
        <span className="tp-dsel-n mono">{counts[value] || 0}</span>
        <Icon name="chevron-down" size={14} color="var(--text-400)" />
      </button>
      {open && (
        <React.Fragment>
          <div className="tp-ver-backdrop" onClick={() => setOpen(false)}></div>
          <div className="tp-dsel-menu" role="listbox">
            {opts.map(o => (
              <button key={o.key} className="tp-dsel-opt" data-on={o.key === value} role="option" aria-selected={o.key === value} onClick={() => choose(o.key)}>
                <span className="tp-dsel-opt-t">{o.label}</span>
                <span className="tp-dsel-n mono">{counts[o.key] || 0}</span>
                {o.key === value ? <Icon name="check" size={14} color="var(--blue-primary)" /> : <span className="tp-ver-opt-spacer"></span>}
              </button>
            ))}
          </div>
        </React.Fragment>
      )}
    </div>
  );
}

/* 新增分类弹窗：选大类/小类 → 自然语言描述 → AI 整理成结构化草案 → 确认新增。
   字段口径：大类＝名称 + 定位说明；小类＝所属大类 + 名称 + 核心交付物 + 验收模板 + 能力标签 + 正/反例。
   AI 整理为 mock（tpDictDraftFromText，延时模拟）；⚠后端契约：POST /api/task-dict/draft。 */
function TpDictAddDialog({ bigCats, onClose, onSubmit }) {
  const [kind, setKind] = React.useState('sub');    // sub 小类 / big 大类
  const [text, setText] = React.useState('');
  const [draft, setDraft] = React.useState(null);   // AI 整理后的结构化草案
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { window.refreshIcons && refreshIcons(); });
  React.useEffect(() => { setDraft(null); }, [kind]);   // 切换类型后旧草案作废
  // AI 整理：mock 延时 600ms 后出草案；真实实现为服务端 LLM 同步接口
  const organize = () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setTimeout(() => { setDraft(window.tpDictDraftFromText(text, kind)); setBusy(false); }, 600);
  };
  const bigMeta = draft && draft.kind === 'sub' ? (bigCats[draft.big] || { label: '其他' }) : null;
  return (
    <div className="tp-artv-overlay" onClick={onClose}>
      <div className="tp-artv" onClick={e => e.stopPropagation()} role="dialog" aria-label="新增分类">
        <div className="tp-artv-head">
          <span className="tp-artv-ico"><Icon name="plus" size={16} color="var(--blue-primary)" /></span>
          <span className="tp-artv-tt">
            <b>新增分类</b>
            <span>用自然语言描述，AI 整理成结构化字典条目，确认后入库</span>
          </span>
          <button className="tp-artv-x" onClick={onClose} aria-label="关闭"><Icon name="x" size={15} color="var(--text-500)" /></button>
        </div>
        <div className="tp-artv-body">
          {/* 类型选择：大类 / 小类（各自需要的字段不同，提示跟随切换） */}
          <div className="tpda-kind">
            <button className={`tpda-kind-btn${kind === 'sub' ? ' on' : ''}`} onClick={() => setKind('sub')}><Icon name="tag" size={13} />新增小类</button>
            <button className={`tpda-kind-btn${kind === 'big' ? ' on' : ''}`} onClick={() => setKind('big')}><Icon name="layers" size={13} />新增大类</button>
          </div>
          <div className="tpda-hint">
            {kind === 'sub'
              ? '小类需要：所属大类 · 名称 · 核心交付物 · 验收模板要点 · 能力标签 · 正/反例——不用逐项填，描述清楚即可，AI 会补齐并归入大类'
              : '大类需要：名称 · 定位说明（承接哪类事务的顶层归口）'}
          </div>
          <textarea className="tpda-text" rows={3} value={text} onChange={e => setText(e.target.value)}
            placeholder={kind === 'sub'
              ? '例：新增一个数据标注的小类，交付标注好的数据集，验收要抽检准确率 95% 以上'
              : '例：新增一个叫「合规与法务」的大类，承接合同审查、合规核对这类事务'} />
          <div className="tpda-acts">
            <Button variant="secondary" size="sm" icon={busy ? 'loader' : 'sparkles'} disabled={!text.trim() || busy} onClick={organize}>
              {busy ? 'AI 整理中…' : draft ? '重新整理' : 'AI 整理'}
            </Button>
          </div>

          {/* 结构化草案预览：确认前可改描述重新整理 */}
          {draft && (
            <div className="tpda-draft">
              <div className="tpda-draft-head"><Icon name="sparkles" size={13} color="var(--ai)" />AI 整理结果（确认后入字典）</div>
              {draft.kind === 'big' ? (
                <React.Fragment>
                  <div className="tpda-field"><span className="tpda-k">大类名称</span><span className="tpda-v">{draft.label}</span></div>
                  <div className="tpda-field"><span className="tpda-k">定位说明</span><span className="tpda-v">{draft.desc}</span></div>
                </React.Fragment>
              ) : (
                <React.Fragment>
                  <div className="tpda-field"><span className="tpda-k">所属大类</span><span className="tpda-v">{bigMeta.label}</span></div>
                  <div className="tpda-field"><span className="tpda-k">小类名称</span><span className="tpda-v">{draft.name}</span></div>
                  <div className="tpda-field"><span className="tpda-k">核心交付物</span><span className="tpda-v">{draft.deliverable}</span></div>
                  <div className="tpda-field"><span className="tpda-k">验收模板</span><span className="tpda-v">{draft.acceptTpl.join('；')}</span></div>
                  <div className="tpda-field"><span className="tpda-k">能力标签</span><span className="tpda-v">{draft.caps.length ? draft.caps.map(c => TP_CAP_LABEL[c] || c).join(' · ') : '—'}</span></div>
                  <div className="tpda-field"><span className="tpda-k">正例</span><span className="tpda-v">{draft.goodEg}</span></div>
                  <div className="tpda-field"><span className="tpda-k">反例</span><span className="tpda-v">{draft.badEg}</span></div>
                </React.Fragment>
              )}
            </div>
          )}

          <div className="tpda-foot">
            <Button variant="ghost" size="sm" onClick={onClose}>取消</Button>
            <Button variant="primary" size="sm" icon="check" disabled={!draft} onClick={() => onSubmit(draft)}>确认新增</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TpDictManager() {
  const [q, setQ] = React.useState('');
  const [big, setBig] = React.useState('all');
  // 会话级字典：种子 + 本页新增（刷新还原；真实实现为 master-data 落库后重拉）
  const [bigCats, setBigCats] = React.useState(() => ({ ...TP_BIG_CAT }));
  const [subs, setSubs] = React.useState(() => TP_SUBCATS.slice());
  const [adding, setAdding] = React.useState(false);   // 新增分类弹窗
  const [justAdded, setJustAdded] = React.useState(null);   // 成功提示条（文案）
  React.useEffect(() => { window.refreshIcons && refreshIcons(); });
  // 各大类小类计数（下拉选项尾部展示）
  const counts = subs.reduce((m, s) => { m[s.big] = (m[s.big] || 0) + 1; m.all += 1; return m; }, { all: 0 });
  const rows = subs.filter(s =>
    (big === 'all' || s.big === big) &&
    (q.trim() === '' || s.name.includes(q) || s.deliverable.includes(q) || s.id.includes(q)));

  // 确认新增：大类→新 key + 中性色板；小类→生成编号、插到列表顶部并高亮。
  // ⚠后端契约：POST /api/task-dict/big-cats | /api/task-dict/subcats（见 pages_claim_data.jsx）
  const submit = (draft) => {
    if (draft.kind === 'big') {
      const key = 'bc_' + Date.now();
      setBigCats(prev => ({ ...prev, [key]: { label: draft.label, c: '#64748B', bg: '#EEF1F5', desc: draft.desc } }));
      setJustAdded(`已新增大类「${draft.label}」，可在其下继续新增小类`);
    } else {
      const id = 'SC-N' + String(subs.length + 1).padStart(2, '0');
      setSubs(prev => [{ id, big: draft.big, name: draft.name, deliverable: draft.deliverable, acceptTpl: draft.acceptTpl, caps: draft.caps, goodEg: draft.goodEg, badEg: draft.badEg, isNew: true }, ...prev]);
      setBig('all'); setQ('');
      setJustAdded(`已新增小类「${draft.name}」（${(bigCats[draft.big] || { label: '其他' }).label}）· master-data 当天生效`);
    }
    setAdding(false);
  };

  return (
    <div>
      <div className="tp-dict-toolbar">
        {/* 大类筛选下拉框 + 搜索框（评审：不再逐个平铺大类标签） */}
        <TpDictBigSelect bigCats={bigCats} counts={counts} value={big} onChange={setBig} />
        <input className="tp-dict-search" placeholder="搜索小类名 / 交付物 / 编号…" value={q} onChange={e => setQ(e.target.value)} />
        <Button variant="primary" size="sm" icon="plus" style={{ marginLeft: 'auto' }} title="master-data：新增大类/小类不动代码" onClick={() => setAdding(true)}>新增分类</Button>
      </div>

      {/* 新增成功提示（可关） */}
      {justAdded && (
        <div className="tpda-done">
          <Icon name="circle-check" size={14} color="var(--success)" />{justAdded}
          <button className="tpda-done-x" onClick={() => setJustAdded(null)} aria-label="关闭"><Icon name="x" size={13} color="var(--text-400)" /></button>
        </div>
      )}

      <div className="tp-dict-table">
        <div className="tp-dict-row head">
          <div>大类 / 小类</div><div>核心交付物定义</div><div>验收模板要点</div><div>正 / 反例（粒度约束）</div><div>能力标签</div>
        </div>
        {rows.length === 0 ? (
          <div className="tp-dict-empty">未匹配到小类。master-data 支持随时新增，新业务场景当天扩充分类。</div>
        ) : rows.map(s => {
          const bc = bigCats[s.big] || { label: '其他', c: 'var(--text-500)', bg: 'var(--neutral-bg)' };
          return (
            <div className="tp-dict-row" key={s.id} data-new={s.isNew || undefined}>
              <div>
                <span className="tp-cat" style={{ color: bc.c, background: bc.bg }}>{bc.label}</span>
                <div className="tp-dict-name" style={{ marginTop: 6 }}>{s.name}{s.isNew && <span className="tpda-new-tag">新</span>}</div>
                <div className="tp-dict-id">{s.id}</div>
              </div>
              <div className="tp-dict-cell">{s.deliverable}</div>
              <div className="tp-dict-cell"><ul>{s.acceptTpl.map((a, i) => <li key={i}>{a}</li>)}</ul></div>
              <div className="tp-dict-cell tp-dict-eg">
                <span className="good"><b>正</b>：{s.goodEg}</span>
                <span className="bad"><b>反</b>：{s.badEg}</span>
              </div>
              <div className="tp-dict-cell">
                <div className="tp-dict-caps">
                  {s.caps.length ? s.caps.map(c => <span className="cl-cap-chip" key={c}>{TP_CAP_LABEL[c] || c}</span>) : <span style={{ color: 'var(--text-400)' }}>—</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 新增分类弹窗（自然语言 → AI 整理 → 确认入字典） */}
      {adding && <TpDictAddDialog bigCats={bigCats} onClose={() => setAdding(false)} onSubmit={submit} />}
    </div>
  );
}

/* ---------- 依赖 DAG 视图（内联自方案稿 dag.tsx · A3） ---------- */
const TP_DAG_NODE_W = 158, TP_DAG_NODE_H = 62, TP_DAG_COL_GAP = 58, TP_DAG_ROW_GAP = 20, TP_DAG_PAD = 20;

function tpLayerOf(id, deps, memo) {
  if (memo[id] != null) return memo[id];
  const preds = deps.filter(e => e.to === id).map(e => e.from);
  const l = preds.length === 0 ? 0 : Math.max(...preds.map(p => tpLayerOf(p, deps, memo))) + 1;
  memo[id] = l;
  return l;
}

function TpDagView({ tasks, onOpenTask }) {
  React.useEffect(() => { window.refreshIcons && refreshIcons(); });
  const inGraph = new Set();
  TP_DEPS.forEach(e => { inGraph.add(e.from); inGraph.add(e.to); });
  const nodes = tasks.filter(t => inGraph.has(t.id));
  const memo = {};
  nodes.forEach(n => tpLayerOf(n.id, TP_DEPS, memo));

  const cols = [];
  nodes.forEach(n => { const l = memo[n.id]; (cols[l] = cols[l] || []).push(n); });
  const maxRows = Math.max(...cols.map(c => c.length));

  const pos = {};
  cols.forEach((col, ci) => {
    col.forEach((n, ri) => {
      pos[n.id] = { x: TP_DAG_PAD + ci * (TP_DAG_NODE_W + TP_DAG_COL_GAP), y: TP_DAG_PAD + ri * (TP_DAG_NODE_H + TP_DAG_ROW_GAP) };
    });
  });
  const width = TP_DAG_PAD * 2 + cols.length * TP_DAG_NODE_W + (cols.length - 1) * TP_DAG_COL_GAP;
  const height = TP_DAG_PAD * 2 + maxRows * TP_DAG_NODE_H + (maxRows - 1) * TP_DAG_ROW_GAP;

  const isBlockedEdge = (from) => {
    const ft = tasks.find(t => t.id === from);
    return ft && (ft.status === 'terminated' || ft.status === 'blocked');
  };

  return (
    <div className="tp-dag-wrap">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, flexWrap: 'wrap', gap: 8 }}>
        <div className="t-h3" style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-900)' }}>知识中枢 · 事务依赖关系 DAG</div>
        <div style={{ fontSize: 12, color: 'var(--text-500)' }}>前置全部验收通过 → 下游解锁；前置终止/断点 → 下游阻塞上浮</div>
      </div>

      <div className="tp-dag-legend">
        {['done', 'doing', 'waiting', 'terminated', 'blocked', 'open'].map(s => (
          <span className="tp-dag-legend-i" key={s}>
            <span className="tp-dag-swatch" style={{ background: TP_STATUS_META[s].c }} />{TP_STATUS_META[s].label}
          </span>
        ))}
        <span className="tp-dag-legend-i" style={{ marginLeft: 'auto' }}>
          <svg width="26" height="10"><line x1="0" y1="5" x2="26" y2="5" stroke="var(--warning)" strokeWidth="2.5" strokeDasharray="4 3" /></svg>阻塞上浮的依赖边
        </span>
      </div>

      <div className="tp-dag-scroll">
        <svg className="tp-dag-svg" viewBox={`0 0 ${width} ${height}`} width={width} height={height} xmlns="http://www.w3.org/2000/svg">
          <defs>
            <marker id="tp-arrow" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto" markerUnits="userSpaceOnUse">
              <path d="M0,0 L7,3 L0,6 Z" fill="var(--border-300)" />
            </marker>
            <marker id="tp-arrow-blocked" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto" markerUnits="userSpaceOnUse">
              <path d="M0,0 L7,3 L0,6 Z" fill="var(--warning)" />
            </marker>
          </defs>

          {/* 边 */}
          {TP_DEPS.map((e, i) => {
            const a = pos[e.from], b = pos[e.to];
            if (!a || !b) return null;
            const x1 = a.x + TP_DAG_NODE_W, y1 = a.y + TP_DAG_NODE_H / 2;
            const x2 = b.x, y2 = b.y + TP_DAG_NODE_H / 2;
            const mx = (x1 + x2) / 2;
            const blocked = isBlockedEdge(e.from);
            return (
              <path key={i} d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`}
                fill="none" stroke={blocked ? 'var(--warning)' : 'var(--border-300)'} strokeWidth={blocked ? 2.2 : 1.6}
                strokeDasharray={blocked ? '4 3' : undefined} markerEnd={`url(#${blocked ? 'tp-arrow-blocked' : 'tp-arrow'})`} />
            );
          })}

          {/* 节点 */}
          {nodes.map(n => {
            const p = pos[n.id];
            const sm = tpStatusMeta(n.status);
            const preds = tpPredecessorsOf(n.id);
            const blockedByPred = preds.some(pid => { const pt = tasks.find(t => t.id === pid); return pt && (pt.status === 'terminated' || pt.status === 'blocked'); });
            return (
              <g key={n.id} className="tp-dag-node-box" transform={`translate(${p.x},${p.y})`} onClick={() => onOpenTask(n)}>
                <rect width={TP_DAG_NODE_W} height={TP_DAG_NODE_H} rx="9"
                  fill={n.status === 'waiting' || n.status === 'terminated' ? '#FBFCFD' : '#fff'}
                  stroke={blockedByPred ? 'var(--warning)' : sm.c} strokeWidth={blockedByPred ? 2 : 1.4}
                  strokeDasharray={n.status === 'terminated' ? '5 3' : undefined} />
                <rect width="4" height={TP_DAG_NODE_H} rx="2" fill={sm.c} />
                <text x="14" y="20" fontSize="10" fontFamily="var(--font-mono, monospace)" fill="var(--text-400)">{n.id}</text>
                <text x="14" y="37" fontSize="11.5" fontWeight="600" fill="var(--text-900)">
                  {n.title.length > 13 ? n.title.slice(0, 12) + '…' : n.title}
                </text>
                <text x="14" y="53" fontSize="10" fill={sm.c} fontWeight="600">● {sm.label}</text>
                {blockedByPred && (
                  <text x={TP_DAG_NODE_W - 12} y="18" fontSize="12" textAnchor="end" fill="var(--warning)">⚠</text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="tp-dag-hint">
        <Icon name="alert-triangle" size={13} color="var(--warning)" />
        <span>
          <b>阻塞上浮：</b>「运营 SOP（T-207）」的前置「满意度归因分析（T-202）」已终止 —— 依赖边标为橙色虚线、下游节点告警，提示重拆改挂或一并圈定终止。
          「前端页面（T-205）/后端接口（T-206）」等待各自前置验收通过后自动解锁，「集成联调（T-208）」依赖多个前置，全部就绪才可派发。
        </span>
      </div>
    </div>
  );
}

/* ---------- 主页面内核：ClaimDeskInner（由 ClaimDesk 外层 ErrorBoundary 包裹） ---------- */
function ClaimDeskInner({ project, onNavigate }) {
  const [view, setView] = React.useState('board');   // board | dag | dict
  /* 只看直通需求：用户直通提交、原文打包未经定性的事务（演示与审计入口） */
  const [onlyDirect, setOnlyDirect] = React.useState(false);
  const [detail, setDetail] = React.useState(null);  // 事务详情抽屉
  const [a2aTask, setA2aTask] = React.useState(null);        // 交互记录 → 全屏 A2A 会话监看覆盖层（#415）
  // 接单人机协作闭环：taskPatch = 会话级状态补丁（id → 覆盖字段），叠加在种子数据上；
  // loopId = 当前打开闭环抽屉的事务。⚠后端契约：真实实现为接口回写后重新拉取，无本地补丁。
  const [taskPatch, setTaskPatch] = React.useState({});
  const [loopId, setLoopId] = React.useState(null);
  // 阶段目标版本：页头下拉框选择；历史版本 = 只读快照（回看该版本下每个事务的最终状态），
  // 当前版本 = TP_TASKS + 会话补丁（可接单/回传/延期）。无版本数据时兜底单版本。
  const versions = (Array.isArray(window.TP_STAGE_VERSIONS) && TP_STAGE_VERSIONS.length)
    ? TP_STAGE_VERSIONS
    : [{ id: 'cur', ver: 'v1.1', range: '', current: true }];
  const [verId, setVerId] = React.useState((versions.find(v => v.current) || versions[0]).id);
  const ver = versions.find(v => v.id === verId) || versions[0];
  const isHistory = !ver.current;
  // 兜底：种子数据缺失（数据不匹配的项目形态）时用空数组，看板照常渲染空态而非崩溃。
  const tasksAll = isHistory
    ? (ver.tasks || [])
    : (Array.isArray(TP_TASKS) ? TP_TASKS : []).map(t0 => taskPatch[t0.id] ? { ...t0, ...taskPatch[t0.id] } : t0);
  /* 直通需求条数常驻可见；开着筛选时看板只剩直通条目（含各泳道空态） */
  const directN = tasksAll.filter(t => t.direct).length;
  const tasks = onlyDirect ? tasksAll.filter(t => t.direct) : tasksAll;
  const loopTask = loopId ? tasks.find(x => x.id === loopId) : null;
  const patchLoop = (patch) => setTaskPatch(p => ({ ...p, [loopId]: { ...(p[loopId] || {}), ...patch } }));
  // AI 验收：存在「回传已提交（checking + _loop）」的闭环事务时，2.6s 后自动出结论（mock；真实由 SSE 回推 verdict）。
  // 不依赖抽屉开合：关掉抽屉验收照样完成（看板卡片状态同步翻转）。
  const checkingId = (tasks.find(x => x.status === 'checking' && x._loop && !x._loop.verdictDone) || {}).id;
  React.useEffect(() => {
    if (!checkingId) return;
    const timer = setTimeout(() => {
      setTaskPatch(p => {
        const cur = p[checkingId] || {};
        return { ...p, [checkingId]: { ...cur, status: 'done', progress: 100, bySub: '共创 · 已验收',
          _loop: { ...(cur._loop || {}), verdictDone: true },
          trace: [...(cur.trace || []), { kind: 'record', at: '刚刚', who: '验收 AI', text: '对照验收标准逐条核验通过，评级 A；已按完成定义归档并解锁下游。' }] } };
      });
    }, 2600);
    return () => clearTimeout(timer);
  }, [checkingId]);
  const proj = (typeof TP_PROJECT === 'object' && TP_PROJECT) || {};

  React.useEffect(() => { window.refreshIcons && refreshIcons(); });

  const counts = React.useMemo(() => {
    const c = { waiting: 0, open: 0, doing: 0, checking: 0, blocked: 0, done: 0, failed: 0, terminated: 0 };
    tasks.forEach(t => { if (c[t.status] != null) c[t.status]++; });   // 未知状态忽略计数，不写 NaN
    return c;
  }, [tasks]);

  const openDetail = (t) => setDetail(t);
  // 交互记录徽标点击 → 先关详情抽屉再打开交互记录覆盖层（与事务绑定；带 a2aSessionId 的直达结构化 A2A 会话）。
  const openInteraction = (t) => { setDetail(null); setA2aTask(t); };

  const RULER = [
    ['waiting', 'lock', 'var(--text-500)', 'var(--neutral-bg)', '等待前置'],
    ['open', 'hand', 'var(--blue-primary)', 'var(--blue-tint)', '待认领'],
    ['doing', 'loader-2', 'var(--ai)', 'var(--ai-soft)', '进行中', true],
    ['done', 'check-circle-2', 'var(--success)', 'var(--success-bg)', '已收口'],
    ['terminated', 'ban', 'var(--text-500)', 'var(--neutral-bg)', '已终止'],
  ];

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: proj.name || (project && project.name) || '项目' }, { label: '执行事务池' }]} />

      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="square-check-big" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">执行事务池</h1>
            {/* 阶段目标版本选择：只显版本号 + 起止日期 + 周期（评审统一，目标名称不入标签）；选历史版本回看该版事务的最终状态 */}
            <div className="tp-ver-row">
              <TpVerSelect versions={versions} verId={verId} onChange={(id) => { setVerId(id); setView('board'); }} />
              <HelpTip text="按阶段目标版本查看事务池：选历史版本可回看该版本下每个事务的最终状态（只读）；切回带「当前」的版本继续接单与回传。" />
            </div>
          </div>
        </div>
        <div className="page-head-right tp-head-acts">
          {/* 直通需求筛选：一眼看到「用户直通提交、未经定性」的事务有几条、都在哪个泳道 */}
          {directN > 0 &&
          <div className="tp-viewtabs">
            <button className={`tp-viewtab${onlyDirect ? ' on' : ''}`} onClick={() => setOnlyDirect(o => !o)}
            title="只看用户直通提交的需求事务：原文打包、未经定性、不挂目标，由 AI 员工平台无交互承接">
              <Icon name="zap" size={14} color="currentColor" />直通需求 <b className="mono">{directN}</b>
            </button>
          </div>}
          <div className="tp-viewtabs">
            <button className={`tp-viewtab${view === 'board' ? ' on' : ''}`} onClick={() => setView('board')}><Icon name="columns-3" size={14} color="currentColor" />认领台</button>
            {/* 历史版本为只读快照：DAG / 字典只对当前版本有效 */}
            <button className={`tp-viewtab${view === 'dag' ? ' on' : ''}`} disabled={isHistory} onClick={() => setView('dag')}><Icon name="git-fork" size={14} color="currentColor" />依赖 DAG</button>
            <button className={`tp-viewtab${view === 'dict' ? ' on' : ''}`} disabled={isHistory} onClick={() => setView('dict')}><Icon name="library" size={14} color="currentColor" />小类字典</button>
          </div>
        </div>
      </div>

      {/* 历史版本提示条：只读快照，不可接单/回传 */}
      {isHistory && (
        <div className="tp-ver-banner">
          <Icon name="history" size={13} color="var(--text-500)" />
          正在回看历史版本 {ver.ver || ''}（{ver.range}）的事务最终状态 · 只读{ver.note ? ` · ${ver.note}` : ''}
          <button className="tp-ver-back" onClick={() => setVerId((versions.find(v => v.current) || versions[0]).id)}>回到当前版本</button>
        </div>
      )}

      {view === 'board' && (
        <>
          {/* 概览 ruler */}
          <div className="cl-ruler" style={{ marginTop: 16 }}>
            {RULER.map(row => {
              const key = row[0];
              return (
                <div className="cl-ruler-item" key={key}>
                  <span className="cl-ruler-ico" style={{ background: row[3] }}><Icon name={row[1]} size={16} color={row[2]} className={row[5] ? 'spin' : ''} /></span>
                  <div><div className="cl-ruler-k">{row[4]}</div><div className="cl-ruler-v">{key === 'doing' ? counts.doing + counts.checking + counts.blocked : key === 'done' ? counts.done + counts.failed : counts[key]}</div></div>
                </div>
              );
            })}
          </div>

          {/* 5 泳道看板（等待前置 / 待认领 / 进行中 / 已收口 / 已终止） */}
          <div className="cl-board" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
            {(TP_LANES || []).map(l => {
              const items = tasks.filter(t => (l.statuses || []).includes(t.status));
              const mute = l.key === 'waiting' || l.key === 'terminated';
              return (
                <div className="cl-lane" key={l.key} data-tone={mute ? 'mute' : undefined}>
                  <div className="cl-lane-head">
                    <span className="cl-lane-rail" style={{ background: l.c }} />
                    <span className="cl-lane-title"><Icon name={l.icon} size={14} color={l.c} className={l.key === 'doing' ? 'spin' : ''} />{l.label}</span>
                    <span className="cl-lane-count">{items.length}</span>
                  </div>
                  <div className="cl-lane-body">
                    {items.length === 0
                      ? <div className="cl-lane-empty"><Icon name="inbox" size={20} color="currentColor" />暂无事务</div>
                      : items.map(t => <TpTaskCard key={t.id} task={t} onOpen={openDetail} onOpenInteraction={openInteraction} onClaim={(x) => setLoopId(x.id)} />)}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {view === 'dag' && (
        <div style={{ marginTop: 16 }}>
          <TpDagView tasks={tasks} onOpenTask={openDetail} />
        </div>
      )}

      {view === 'dict' && (
        <div style={{ marginTop: 16 }}>
          <div className="clf-hint" style={{ marginBottom: 14 }}>
            <Icon name="info" size={14} color="var(--ai)" />
            <span>事务小类字典（master-data）：每个小类携带<b>交付物定义 + 验收模板 + 能力标签 + 正/反例</b>。AI 拆解时从字典选小类；新业务场景增改小类<b>不动代码</b>。能力标签用于事务描述完备性声明，不做执行方侧路由匹配。</span>
          </div>
          <TpDictManager />
        </div>
      )}

      {/* 抽屉 / 面板 / A2A 覆盖层 */}
      <TpTaskDrawer task={detail} onClose={() => setDetail(null)} onOpenDag={isHistory ? null : () => { setDetail(null); setView('dag'); }} onOpenInteraction={openInteraction} />
      {/* 接单闭环抽屉（pages_claim_loop.jsx）：单据（含接单前协商）→ 执行 → 回传 → 验收核验收口 */}
      {window.TpHumanLoopDrawer && <window.TpHumanLoopDrawer task={loopTask} onClose={() => setLoopId(null)} onPatch={patchLoop} />}
      {/* 交互记录覆盖层：与事务一一绑定（pages_a2a_monitor.jsx），事务池与事务详情抽屉共用同一视图 */}
      {a2aTask && window.A2AMonitorOverlay && <window.A2AMonitorOverlay task={a2aTask} onClose={() => setA2aTask(null)} />}
    </div>
  );
}

/* ---------- 页面级 ErrorBoundary（class 组件·仅本文件内定义，不动共享文件） ----------
   作用：兜住事务池渲染期任何未预料的异常（数据不匹配的项目形态、种子字段缺失等），
   就地降级为「事务池占位卡」而非让整棵 React 树卸载导致整页白屏。
   —— React 的错误边界只能用 class 组件实现（getDerivedStateFromError / componentDidCatch）。 */
class TpErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { hasError: false, msg: '' }; }
  static getDerivedStateFromError(err) { return { hasError: true, msg: (err && err.message) || '未知渲染异常' }; }
  componentDidCatch(err, info) { try { console.error('[ClaimDesk] 渲染异常已被 ErrorBoundary 兜底：', err, info); } catch (e) {} }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="content-inner page-fade">
        <Breadcrumb items={[{ label: '项目' }, { label: '执行事务池' }]} />
        <div className="page-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="page-head-ico"><Icon name="square-check-big" size={22} color="var(--blue-primary)" /></span>
            <div><h1 className="t-h1">执行事务池</h1></div>
          </div>
        </div>
        <div className="cl-lane-empty" style={{ marginTop: 24, padding: '48px 16px', flexDirection: 'column', gap: 10 }}>
          <Icon name="inbox" size={28} color="var(--text-400)" />
          <div style={{ color: 'var(--text-500)' }}>本项目暂无可展示的事务，或事务数据尚未就绪。</div>
        </div>
      </div>
    );
  }
}

/* ---------- 主页面：ClaimDesk（同名替换，路由 p-task / p-claim） ----------
   外层套 ErrorBoundary：任何项目形态进入事务池都渲染出看板或合理空态，绝不白屏整树。 */
function ClaimDesk(props) {
  return (
    <TpErrorBoundary>
      <ClaimDeskInner {...props} />
    </TpErrorBoundary>
  );
}

/* 云端 app.jsx（比仓库镜像新）的 p-task 路由渲染 <ExecClaimBoard>（云端演化版执行事务池）。
   #413 深化版看板即事务池新方案，此处同名承接，兼容两套 app.jsx 路由契约，防镜像漂移白屏。 */
function ExecClaimBoard(props) {
  return (
    <TpErrorBoundary>
      <ClaimDeskInner {...props} />
    </TpErrorBoundary>
  );
}

/* 全局暴露：ClaimDesk 同名替换旧认领台（app.jsx 路由 p-task / p-claim 不变）。 */
Object.assign(window, {
  ClaimDesk, ClaimDeskInner, TpErrorBoundary, ExecClaimBoard,
  TpCatTag, TpDeliverableAnchor, TpInteractionBadge, TpTaskCard, TpTaskDrawer,
  TpDictManager, TpDagView,
});
