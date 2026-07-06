/* ============================================================
   批 9 · 算力总看板 — 全链路追踪 + 调用明细（UI 层 · pages_b9_observ.jsx）
   ------------------------------------------------------------
   定位：算力总看板内嵌的两个视图组件，纯 UI——数据与选择器全部来自数据层
         pages_b9_cost_data.jsx（window.OB_TRACES / cbTracesForPf / cbCallsForPf …）。

   页面契约
   ------------------------------------------------------------
   上游：由 PortfolioCostBoard（pages_b9_costboard.jsx）在 trace / calls 两个 Tab 渲染，
         并把【常显控件】的 (pf, periodLabel) 作为 props 下传——两视图随项目集/时间联动。
   下游：TraceView 的「交接」卡 → onGoProjectCost(handoff) 进入该项目的「项目使用费用」。

   关键语义（本次重构）
   ------------------------------------------------------------
   · 全链路 = 立项链路：站内图识别 → 归属判定 → 备选池六维打分 → 自动立项 → 完成项目基本信息。
   · 立项完成即【交接】：项目进入执行后，算力成本不再在此追踪，改由各项目「项目使用费用」承接。
   · 选单个项目集 → 只展示该集下的立项链路；全部项目集 → 展示所有链路。
   ============================================================ */

const OB_STAGE_C = ['var(--blue-primary)', 'var(--info)', 'var(--ai)', 'oklch(0.6 0.13 300)', 'var(--success)', 'oklch(0.62 0.13 30)'];

/* ---------- 全链路追踪视图 ----------
   props:
     pf             当前项目集（'all' | PfId）——决定可见的立项链路集合
     periodLabel    当前时间范围文案（仅作展示提示，立项链路本身是离散事件）
     onGoProjectCost(handoff)  交接卡 CTA：跳到该项目的「项目使用费用」
   state:
     selId          当前选中链路；pf 变化导致集合变化时自动回退到首条
     openStage      展开查看单次调用的阶段下标 */
function TraceView({ pf, periodLabel, onGoProjectCost }) {
  const traces = cbTracesForPf(pf);
  const initId = (() => { const t = window.__traceId; if (t) { delete window.__traceId; return t; } return null; })();
  const [selId, setSelId] = React.useState(initId);
  const [openStage, setOpenStage] = React.useState(0);
  const [pickOpen, setPickOpen] = React.useState(false);
  React.useEffect(() => { refreshIcons(); });

  // pf 变化 / 初始无选中时，确保 selId 落在当前可见集合内。
  const trace = traces.find(t => t.id === selId) || traces[0] || null;

  // 空态：该项目集近期无新立项链路（立项是低频事件，单集可能为空）。
  if (!trace) {
    return (
      <div className="ob-trace">
        <div className="ob-empty">
          <span className="ob-empty-ico"><Icon name="git-fork" size={26} color="var(--text-300, var(--text-400))" /></span>
          <div className="ob-empty-t">该项目集近期没有新的立项链路</div>
          <div className="ob-empty-s">立项链路记录的是「站内图识别 → 立项」的一次性过程；项目进入执行后的算力成本，请在该项目的「项目使用费用」中查看。切换到「全部项目集」可浏览全部链路。</div>
        </div>
      </div>
    );
  }

  const curSrc = OB_SRC[trace.src];
  const total = obTraceAgg(trace);
  const stageAggs = trace.stages.map(obStageAgg);
  // 瀑布：阶段串行，左偏移 = 累计起点。
  let acc = 0;
  const offsets = stageAggs.map(a => { const o = acc; acc += a.ms; return o; });
  const totalMs = acc || 1;

  return (
    <div className="ob-trace">
      {/* 链路选择 · 下拉框（仅列当前项目集下的链路） */}
      <div className="ob-trace-select" onClick={(e) => e.stopPropagation()}>
        <div className="ob-select">
          <button className="ob-select-btn" data-on={pickOpen} onClick={() => setPickOpen(o => !o)}>
            <span className="ob-src" style={{ color: curSrc.c, background: curSrc.bg }}><Icon name={curSrc.icon} size={12} color={curSrc.c} />{curSrc.label}</span>
            <span className="ob-select-t">{trace.title}</span>
            {trace.status === 'run' && <span className="ob-run-dot" title="进行中" />}
            <Icon name="chevron-down" size={15} color="var(--text-400)" />
          </button>
          {pickOpen && (
            <>
              <div className="cb-pf-backdrop" onClick={() => setPickOpen(false)} />
              <div className="ob-select-menu">
                {traces.map(t => {
                  const s = OB_SRC[t.src];
                  const ag = obTraceAgg(t);
                  return (
                    <button key={t.id} className="ob-select-opt" data-on={t.id === trace.id} onClick={() => { setSelId(t.id); setOpenStage(0); setPickOpen(false); }}>
                      <span className="ob-src" style={{ color: s.c, background: s.bg }}><Icon name={s.icon} size={12} color={s.c} />{s.label}</span>
                      <span className="ob-select-opt-main">
                        <span className="ob-select-opt-t">{t.title}{t.status === 'run' && <span className="ob-run-dot" />}</span>
                        <span className="ob-select-opt-s">{t.project} · {t.when}</span>
                      </span>
                      <span className="ob-select-opt-metrics">
                        <span className="mono ob-select-opt-cost">{obFmtCost(ag.cin + ag.cout)}</span>
                        <span className="mono ob-select-opt-sub">{obFmtMs(ag.ms)} · {ag.calls} 次</span>
                      </span>
                      {t.id === trace.id && <Icon name="check" size={15} color="var(--blue-primary)" />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
        <span className="ob-trace-count"><Icon name="git-fork" size={13} color="var(--text-400)" />{pf === 'all' ? '全部项目集' : (window.PF_NAME[pf] || pf)} · {traces.length} 条立项链路</span>
      </div>

      {/* 概要 */}
      <div className="ob-trace-head">
        <div className="ob-trace-head-main">
          <div className="ob-trace-title">{trace.title}{trace.status === 'run' && <span className="ob-run-tag"><span className="ob-run-dot" />进行中</span>}</div>
          <div className="ob-trace-sub">{trace.sub}</div>
          <div className="ob-trace-meta">
            <span><Icon name="box" size={13} color="var(--text-400)" />{trace.project}</span>
            <span className="mono"><Icon name="hash" size={13} color="var(--text-400)" />{trace.id}</span>
            <span className="mono"><Icon name="clock" size={13} color="var(--text-400)" />{trace.span}</span>
          </div>
        </div>
        <div className="ob-trace-kpis">
          <div className="ob-kpi is-lead"><span className="ob-kpi-k">立项链路花费</span><span className="ob-kpi-v mono">{obFmtCost(total.cin + total.cout)}</span><span className="ob-kpi-s">一次性 · 输入 {obFmtCost(total.cin)} / 输出 {obFmtCost(total.cout)}</span></div>
          <div className="ob-kpi"><span className="ob-kpi-k">总耗时</span><span className="ob-kpi-v mono">{obFmtMs(total.ms)}</span><span className="ob-kpi-s">{trace.stages.length} 阶段串行</span></div>
          <div className="ob-kpi"><span className="ob-kpi-k">总 Token</span><span className="ob-kpi-v mono">{obFmtTok(total.tin + total.tout)}</span><span className="ob-kpi-s">入 {obFmtTok(total.tin)} · 出 {obFmtTok(total.tout)}</span></div>
          <div className="ob-kpi"><span className="ob-kpi-k">调用次数</span><span className="ob-kpi-v mono">{total.calls}</span><span className="ob-kpi-s">经网关采集</span></div>
        </div>
      </div>

      {/* 阶段瀑布 */}
      <div className="ob-wf">
        <div className="ob-wf-axis"><span>站内图识别</span><span>耗时轴（串行）</span><span>完成立项 · {obFmtMs(totalMs)}</span></div>
        {trace.stages.map((st, i) => {
          const a = stageAggs[i];
          const c = OB_STAGE_C[i % OB_STAGE_C.length];
          const open = openStage === i;
          return (
            <div className="ob-wf-stage" key={i} data-open={open}>
              <button className="ob-wf-row" onClick={() => setOpenStage(open ? -1 : i)}>
                <span className="ob-wf-idx" style={{ background: c }}>{i + 1}</span>
                <span className="ob-wf-name">
                  <span className="ob-wf-name-t">{st.name}</span>
                  <span className="ob-wf-name-s"><span className="ob-ava">{st.agent.replace('AI ', '')[0]}</span>{st.agent} · {st.calls.length} 次调用</span>
                </span>
                <span className="ob-wf-track">
                  <span className="ob-wf-bar" style={{ left: `${(offsets[i] / totalMs) * 100}%`, width: `${Math.max(2, (a.ms / totalMs) * 100)}%`, background: c }} />
                </span>
                <span className="ob-wf-nums">
                  <span className="ob-wf-num mono" title="耗时"><Icon name="clock" size={12} color="var(--text-400)" />{obFmtMs(a.ms)}</span>
                  <span className="ob-wf-num mono" title="Token 入 / 出"><Icon name="coins" size={12} color="var(--text-400)" />{obFmtTok(a.tin)}/{obFmtTok(a.tout)}</span>
                  <span className="ob-wf-num mono is-cost" title="本阶段费用"><span className="cur">¥</span>{(a.cin + a.cout).toFixed(2)}</span>
                </span>
                <Icon name={open ? 'chevron-up' : 'chevron-down'} size={15} color="var(--text-400)" />
              </button>
              {open && (
                <div className="ob-wf-calls">
                  <div className="ob-call-h">
                    <span>单次调用</span><span>模型</span><span className="num">耗时</span><span className="num">输入 Tok</span><span className="num">输出 Tok</span><span className="num">输入费用</span><span className="num">输出费用</span>
                  </div>
                  {st.calls.map((cl, k) => (
                    <div className="ob-call-r" key={k}>
                      <span className="ob-call-nm"><span className="ob-call-dot" style={{ background: c }} />{cl.name}</span>
                      <span className="ob-call-model"><span className="ob-model-tag">{cl.model}</span></span>
                      <span className="num mono">{obFmtMs(cl.ms)}</span>
                      <span className="num mono">{cl.tin.toLocaleString('en-US')}</span>
                      <span className="num mono">{cl.tout.toLocaleString('en-US')}</span>
                      <span className="num mono">{obFmtCost(cl.cin)}</span>
                      <span className="num mono">{obFmtCost(cl.cout)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 阶段花费占比条 */}
      <div className="ob-share">
        <div className="ob-share-h"><Icon name="pie-chart" size={14} color="var(--text-400)" />各阶段花费占比 · 合计 <span className="mono" style={{ color: 'var(--text-900)', fontWeight: 600 }}>{obFmtCost(total.cin + total.cout)}</span></div>
        <div className="ob-share-bar">
          {trace.stages.map((st, i) => {
            const a = stageAggs[i];
            const pct = ((a.cin + a.cout) / (total.cin + total.cout)) * 100;
            return <span key={i} className="ob-share-seg" style={{ width: pct + '%', background: OB_STAGE_C[i % OB_STAGE_C.length] }} title={`${st.name} · ${obFmtCost(a.cin + a.cout)}（${pct.toFixed(0)}%）`} />;
          })}
        </div>
        <div className="ob-share-legend">
          {trace.stages.map((st, i) => {
            const a = stageAggs[i];
            return <span className="ob-share-lg" key={i}><span className="ob-share-sw" style={{ background: OB_STAGE_C[i % OB_STAGE_C.length] }} />{st.name}<b className="mono">{obFmtCost(a.cin + a.cout)}</b></span>;
          })}
        </div>
      </div>

      {/* 交接：立项完成 → 项目进入执行，算力成本改由「项目使用费用」承接 */}
      {trace.handoff ? (
        <button className="ob-handoff" onClick={() => onGoProjectCost && onGoProjectCost(trace.handoff)}>
          <span className="ob-handoff-ico"><Icon name="circle-check-big" size={20} color="var(--success)" /></span>
          <span className="ob-handoff-main">
            <span className="ob-handoff-t">立项完成 · 交接执行</span>
            <span className="ob-handoff-s">{trace.handoff.note}</span>
          </span>
          <span className="ob-handoff-cta">
            <span className="ob-handoff-proj">{trace.handoff.project}<span className="mono">{trace.handoff.pid}</span></span>
            <span className="ob-handoff-btn">查看项目使用费用<Icon name="arrow-right" size={14} color="var(--blue-primary)" /></span>
          </span>
        </button>
      ) : (
        <div className="ob-handoff is-run">
          <span className="ob-handoff-ico"><span className="ob-run-dot" /></span>
          <span className="ob-handoff-main">
            <span className="ob-handoff-t">立项进行中</span>
            <span className="ob-handoff-s">该链路尚未完成立项；完成后将自动交接执行，后续算力成本计入对应项目的「项目使用费用」。</span>
          </span>
        </div>
      )}

      <div className="ob-note"><Icon name="info" size={13} color="var(--text-400)" />立项链路费用经公司网关逐次采集，区分输入 / 输出计价（示意数据，接口已预留）。项目执行期的算力成本不在此追踪——见各项目「项目使用费用」。</div>
    </div>
  );
}

/* ---------- 调用明细视图 ----------
   props: pf 当前项目集 / periodLabel 时间范围文案。
   先按项目集过滤（cbCallsForPf），再按触发源筛选 src、排序 sort。⚠ 示意数据。 */
function CallLog({ pf, periodLabel }) {
  const [src, setSrc] = React.useState('all');
  const [sort, setSort] = React.useState('time');
  React.useEffect(() => { refreshIcons(); });

  const base = cbCallsForPf(pf);   // 项目集过滤后的全集
  const counts = React.useMemo(() => {
    const c = { all: base.length };
    Object.keys(OB_SRC).forEach(k => c[k] = base.filter(x => x.src === k).length);
    return c;
  }, [pf]);
  const rows = React.useMemo(() => {
    let v = src === 'all' ? base : base.filter(x => x.src === src);
    v = [...v].sort((a, b) => sort === 'cost' ? (b.cin + b.cout) - (a.cin + a.cout) : sort === 'ms' ? b.ms - a.ms : b.time.localeCompare(a.time));
    return v;
  }, [src, sort, pf]);
  const sumCost = obSum(rows, 'cin') + obSum(rows, 'cout');
  const sumTok = obSum(rows, 'tin') + obSum(rows, 'tout');
  const pfName = pf === 'all' ? '全部项目集' : (window.PF_NAME[pf] || pf);

  return (
    <div className="ob-log">
      <div className="ob-log-bar">
        <div className="ob-log-filters">
          <button className="ob-fchip" data-on={src === 'all'} onClick={() => setSrc('all')}>全部<span className="mono">{counts.all}</span></button>
          {Object.keys(OB_SRC).map(k => (
            <button key={k} className="ob-fchip" data-on={src === k} onClick={() => setSrc(k)}>
              <Icon name={OB_SRC[k].icon} size={13} color={src === k ? OB_SRC[k].c : 'var(--text-500)'} />{OB_SRC[k].label}<span className="mono">{counts[k]}</span>
            </button>
          ))}
        </div>
        <div className="ob-log-sort">
          <span className="t-micro" style={{ color: 'var(--text-400)' }}>排序</span>
          <button className="cb-sort-btn" data-on={sort === 'time'} onClick={() => setSort('time')}>时间</button>
          <button className="cb-sort-btn" data-on={sort === 'cost'} onClick={() => setSort('cost')}>费用</button>
          <button className="cb-sort-btn" data-on={sort === 'ms'} onClick={() => setSort('ms')}>耗时</button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="ob-empty">
          <span className="ob-empty-ico"><Icon name="list" size={26} color="var(--text-300, var(--text-400))" /></span>
          <div className="ob-empty-t">{pfName} 在当前筛选下没有调用记录</div>
          <div className="ob-empty-s">试试切换到「全部项目集」或调整触发源筛选。</div>
        </div>
      ) : (
        <div className="ob-log-table">
          <table className="dtable ob-table">
            <thead><tr>
              <th><span className="th-in">时间 · 触发源</span></th>
              <th><span className="th-in">任务 / AI 员工</span></th>
              <th><span className="th-in">模型</span></th>
              <th className="num"><span className="th-in">耗时</span></th>
              <th className="num"><span className="th-in">输入 Tok</span></th>
              <th className="num"><span className="th-in">输出 Tok</span></th>
              <th className="num"><span className="th-in">输入费用</span></th>
              <th className="num"><span className="th-in">输出费用</span></th>
              <th className="num"><span className="th-in">合计</span></th>
              <th><span className="th-in">状态</span></th>
            </tr></thead>
            <tbody>
              {rows.map(r => {
                const s = OB_SRC[r.src];
                return (
                  <tr key={r.id}>
                    <td>
                      <div className="ob-tl-time">
                        <span className="mono ob-tl-t">{r.time}</span>
                        <span className="ob-src sm" style={{ color: s.c, background: s.bg }}><Icon name={s.icon} size={11} color={s.c} />{s.label}</span>
                      </div>
                    </td>
                    <td>
                      <div className="ob-tl-task">
                        <span className="ob-tl-task-t">{r.task}</span>
                        <span className="ob-tl-task-s"><span className="ob-ava sm">{r.agent.replace('AI ', '')[0]}</span>{r.agent}</span>
                      </div>
                    </td>
                    <td><span className="ob-model-tag">{r.model}</span></td>
                    <td className="num mono">{obFmtMs(r.ms)}</td>
                    <td className="num mono">{r.tin.toLocaleString('en-US')}</td>
                    <td className="num mono">{r.tout.toLocaleString('en-US')}</td>
                    <td className="num mono">{obFmtCost(r.cin)}</td>
                    <td className="num mono">{obFmtCost(r.cout)}</td>
                    <td className="num mono ob-tl-total">{obFmtCost(r.cin + r.cout)}</td>
                    <td>{r.status === 'run' ? <Pill tone="ai">执行中</Pill> : <Pill tone="success">已完成</Pill>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="cb-dist-foot">
        <Icon name="info" size={13} color="var(--text-400)" />
        {pfName} · {periodLabel} · 共 <span className="mono">{rows.length}</span> 次调用 · Token 合计 <span className="mono">{sumTok.toLocaleString('en-US')}</span> · 费用合计 <span className="mono">{obFmtCost(sumCost)}</span> · 经网关逐次采集（示意数据）
      </div>
    </div>
  );
}

Object.assign(window, { TraceView, CallLog });
