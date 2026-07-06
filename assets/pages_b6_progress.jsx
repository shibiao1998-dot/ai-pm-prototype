/* ============================================================
   批 6 · 页面 6.2 · 进度推进度（永久记录）
   ------------------------------------------------------------
   作用：每级验收通过沉淀「下级对上级目标推进了多少」，作为永久进度、供下次拆解参考；
         合成理想化状态推进度（长周期趋势）。由 AcceptanceLoop 的 progress 视图渲染。
   数据：PA_TREND/PA_CHAIN/PA_BARS/PA_PERM 均为 mock。
   ============================================================ */

/* 长周期推进趋势（第 12 ~ 23 周，向理想化状态合成）。wk = 月份刻度（空 = 不显刻度）。 */
const PA_TREND = [
  { wk: '3月', v: 10 }, { wk: '', v: 16 }, { wk: '', v: 16 }, { wk: '', v: 24 },
  { wk: '4月', v: 28 }, { wk: '', v: 30 }, { wk: '', v: 38 }, { wk: '', v: 40 },
  { wk: '5月', v: 46 }, { wk: '', v: 55 }, { wk: '', v: 67 }, { wk: '6月', v: 72 },
];
const PA_WEEK0 = 12;                                  // 起始周序（第 12 周）
const paPlanAt = (i) => +(4 + (84 - 4) * (i / (PA_TREND.length - 1))).toFixed(0);   // 计划节奏线（纯函数）
const paMonthOf = (i) => { for (let k = i; k >= 0; k--) { if (PA_TREND[k].wk) return PA_TREND[k].wk; } return ''; };
/* 阶段验收通过里程碑（坐标按 index） */
const PA_MILES = [
  { i: 5, label: '周 · 调度算法灰度达标' },
  { i: 9, label: '阶段 v1.1 · 异常自愈率 ≥ 90%' },
];

/* ProgressChart — 理想化状态推进度交互图。
   · 按容器实测宽度渲染（ResizeObserver），坐标即像素——文字 / 圆点不随缩放变形；
   · 悬停：十字线 + 实际/计划双点 + 浮层（周序 · 实际 vs 计划 · 缺口 · 里程碑）；
   · 入场动画保留（描边生长 + 面积渐显）。 */
function ProgressChart() {
  const wrapRef = React.useRef(null);
  const [w, setW] = React.useState(0);
  const [hover, setHover] = React.useState(null);     // 悬停的数据点 index
  const [draw, setDraw] = React.useState(false);
  React.useEffect(() => {
    const el = wrapRef.current; if (!el) return;
    const upd = () => setW(el.clientWidth || 800);
    upd();
    let ro = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(upd); ro.observe(el); }
    else window.addEventListener('resize', upd);
    return () => { ro ? ro.disconnect() : window.removeEventListener('resize', upd); };
  }, []);
  React.useEffect(() => { const t = setTimeout(() => setDraw(true), 80); return () => clearTimeout(t); }, []);

  const H = 244, padL = 38, padR = 18, padT = 18, padB = 30;
  const n = PA_TREND.length;
  const W = Math.max(w, 320);
  const x = (i) => padL + (i / (n - 1)) * (W - padL - padR);
  const y = (v) => padT + (1 - v / 100) * (H - padT - padB);
  const pts = PA_TREND.map((d, i) => [x(i), y(d.v)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${x(n - 1).toFixed(1)} ${y(0).toFixed(1)} L${x(0).toFixed(1)} ${y(0).toFixed(1)} Z`;
  const plan = `M${x(0).toFixed(1)} ${y(paPlanAt(0)).toFixed(1)} L${x(n - 1).toFixed(1)} ${y(paPlanAt(n - 1)).toFixed(1)}`;
  const grids = [0, 25, 50, 75, 100];

  /* 悬停定位：取最近数据点 */
  const onMove = (e) => {
    const r = wrapRef.current.getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = Math.round((px - padL) / ((W - padL - padR) / (n - 1)));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  const hv = hover != null ? PA_TREND[hover] : null;
  const hvPlan = hover != null ? paPlanAt(hover) : 0;
  const hvMile = hover != null ? PA_MILES.find(m => m.i === hover) : null;
  const gap = hv ? hv.v - hvPlan : 0;
  /* 浮层水平位置限幅，避免出界 */
  const tipLeft = hover != null ? Math.max(86, Math.min(W - 86, x(hover))) : 0;

  return (
    <div className="pa-chart-wrap" ref={wrapRef} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      {w > 0 && (
        <svg className="pa-chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <defs>
            <linearGradient id="paFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--blue-primary)" stopOpacity="0.16" />
              <stop offset="100%" stopColor="var(--blue-primary)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* 纵轴网格 + 刻度 */}
          {grids.map(g => (
            <g key={g}>
              <line x1={padL} y1={y(g)} x2={W - padR} y2={y(g)} stroke="var(--divider)" strokeWidth="1" />
              <text x={padL - 8} y={y(g) + 3} textAnchor="end" fontSize="10" fill="var(--text-400)" fontFamily="var(--font-mono)">{g}</text>
            </g>
          ))}
          {/* 月份刻度 + 月分隔竖线 */}
          {PA_TREND.map((d, i) => d.wk && (
            <g key={i}>
              <line x1={x(i)} y1={padT} x2={x(i)} y2={H - padB} stroke="var(--divider)" strokeWidth="1" strokeDasharray="2 4" />
              <text x={x(i)} y={H - 10} textAnchor="middle" fontSize="10" fill="var(--text-400)" fontFamily="var(--font-mono)">{d.wk}</text>
            </g>
          ))}
          {/* 计划节奏虚线 + 实际推进面积/折线 */}
          <path d={plan} fill="none" stroke="var(--text-400)" strokeWidth="1.6" strokeDasharray="5 4" />
          <path d={area} fill="url(#paFill)" style={{ opacity: draw ? 1 : 0, transition: 'opacity 700ms var(--ease-out)' }} />
          <path d={line} fill="none" stroke="var(--blue-primary)" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"
            style={{ strokeDasharray: 1600, strokeDashoffset: draw ? 0 : 1600, transition: 'stroke-dashoffset 1400ms var(--ease-out)' }} />
          {/* 里程碑（验收通过） */}
          {PA_MILES.map(m => (
            <circle key={m.i} cx={x(m.i)} cy={y(PA_TREND[m.i].v)} r={hover === m.i ? 6 : 4.5} fill="#fff" stroke="var(--success)" strokeWidth="2.5" style={{ transition: 'r .12s ease' }} />
          ))}
          {/* 当前值端点 */}
          <circle cx={x(n - 1)} cy={y(PA_TREND[n - 1].v)} r="5" fill="var(--blue-primary)" stroke="#fff" strokeWidth="2.5" />
          {/* 悬停十字线 + 双点（实际 / 计划） */}
          {hover != null && (
            <g>
              <line x1={x(hover)} y1={padT} x2={x(hover)} y2={H - padB} stroke="var(--blue-primary)" strokeWidth="1" strokeDasharray="3 3" opacity="0.55" />
              <circle cx={x(hover)} cy={y(hvPlan)} r="3.5" fill="#fff" stroke="var(--text-400)" strokeWidth="1.6" />
              <circle cx={x(hover)} cy={y(hv.v)} r="5.5" fill="var(--blue-primary)" stroke="#fff" strokeWidth="2.5" />
            </g>
          )}
        </svg>
      )}
      {/* 悬停浮层：周序 · 实际 vs 计划 · 缺口 · 里程碑 */}
      {hover != null && (
        <div className="pa-tip" style={{ left: tipLeft, top: Math.min(y(hv.v), y(hvPlan)) - 10 }}>
          <div className="pa-tip-t mono">第 {PA_WEEK0 + hover} 周 · {paMonthOf(hover)}</div>
          <div className="pa-tip-row"><span className="pa-tip-dot" style={{ background: 'var(--blue-primary)' }} />实际推进 <b className="mono">{hv.v}%</b></div>
          <div className="pa-tip-row"><span className="pa-tip-dash" />计划节奏 <b className="mono">{hvPlan}%</b></div>
          <div className="pa-tip-gap" data-neg={gap < 0}>{gap < 0 ? `落后计划 ${-gap}%` : gap > 0 ? `领先计划 ${gap}%` : '持平计划'}</div>
          {hvMile && <div className="pa-tip-mile"><Icon name="circle-check" size={11} color="var(--success)" />{hvMile.label}</div>}
        </div>
      )}
    </div>
  );
}

/* 推进度链段 */
const PA_CHAIN = [
  { id: 'w2p', route: '执行事务 → 阶段目标 v1.2', pct: 64, rem: '路况源就位、管道时延', color: 'var(--warning)',
    records: [
      { t: '调度算法灰度上线', g: 'B', date: '05-30', delta: '+12%' },
      { t: '异常检测模型迭代', g: 'A', date: '05-24', delta: '+9%' },
    ] },
  { id: 'p2m', route: '阶段目标 → 中短期目标 v1.0', pct: 71, rem: '履约时效阶段未达成', color: 'var(--warning)',
    records: [
      { t: '阶段 v1.1 · 异常自愈率 ≥ 90%', g: 'B', date: '05-27', delta: '+18%' },
      { t: '阶段 v1.2 · 履约时效 < 4h（未通过）', g: 'D', date: '06-01', delta: '+0%' },
    ] },
  { id: 'm2i', route: '中短期目标 v1.0 → 理想化状态', pct: 58, rem: '成本下降中短期验收中', color: 'var(--blue-primary)',
    records: [
      { t: '中短期 v1.0 · 调度时效提升 30%', g: 'C', date: '06-01', delta: '+24% / 30%' },
      { t: '中短期 v1.0 · 单均成本下降 15%', g: 'R', date: '验收中', delta: '—' },
    ] },
];

/* 逐级推进度条 */
const PA_BARS = [
  { name: '异常调度自愈率 ≥ 90%', lv: '阶段目标 v1.1 · 已验收闭环', pct: 100, done: true, rem: 0, acc: '05-27 验收通过' },
  { name: '履约时效 < 4h', lv: '阶段目标 v1.2 · 卡点', pct: 64, done: false, rem: 3, acc: '06-01 未通过' },
  { name: '算力成本优化', lv: '阶段目标 v1.2 · 验收中', pct: 30, done: false, rem: 2, acc: '尚未到验收节点' },
  { name: '调度时效提升 30%', lv: '中短期目标 v1.0', pct: 58, done: false, rem: 3, acc: '06-01 部分达成' },
];

/* 剩余项列表 */
const PA_REMAIN = [
  { t: '实时路况数据源选型与合规采购', from: '接入区域实时路况', tag: '滚动至下周', tone: 'warning' },
  { t: '第三方运力 API 联通（已失败 · 建议换源）', from: '2026年05月第5周 遗留', tag: '换源重试', tone: 'danger' },
  { t: '推理资源弹性调度上线', from: '待执行', tag: '本周排期', tone: 'info' },
];

/* 永久记录时间线（验收通过沉淀，不可篡改） */
const PA_PERM = [
  { date: '06-01', m: '中短期 v1.0', title: '调度时效提升 30% · 验收闭环', delta: '+24%', blue: true,
    desc: '阶段「履约时效」未通过、「异常自愈」通过，中短期目标部分达成。' },
  { date: '05-30', m: '2026年05月第5周', title: '调度算法灰度上线 · 验收通过', delta: '+12%', blue: false,
    desc: '灰度策略与监控面板交付，推动阶段目标「履约时效」推进，剩余项滚动至下一周。' },
  { date: '05-27', m: '阶段 v1.1', title: '异常自愈率 ≥ 90% · 验收闭环', delta: '+18%', blue: true,
    desc: '自愈率实测 91.4%，阶段目标达成，向中短期「时效提升」推进。' },
  { date: '05-24', m: '2026年05月第4周', title: '异常检测模型迭代 · 验收通过', delta: '+9%', blue: false,
    desc: '特征工程优化，模型召回与误报达标。' },
];

/* ChainDrawer — 推进度构成抽屉：点推进度链某段，展示沉淀该推进度的各条验收记录。 */
function ChainDrawer({ seg, onClose }) {
  return (
    <Drawer open={!!seg} onClose={onClose} width={460}
      title={seg ? seg.route : ''} sub="构成该推进度的验收记录"
      icon={seg ? { name: 'trending-up', color: 'var(--blue-primary)' } : null}>
      {seg && (
        <>
          <div className="ac-dr-metrics" style={{ gridTemplateColumns: '1fr', margin: '4px 0 18px' }}>
            <div className="ac-dr-mcell">
              <div className="ac-dr-mcell-v" style={{ color: seg.color }}>{seg.pct}%</div>
              <div className="ac-dr-mcell-k">已推进量 · 剩余「{seg.rem}」</div>
              <div className="ac-dr-mcell-bar"><span style={{ width: seg.pct + '%', background: seg.color }} /></div>
            </div>
          </div>
          <div className="ac-sec-label"><Icon name="history" size={14} color="var(--text-400)" />沉淀该推进度的验收记录</div>
          <div className="ac-trace">
            {seg.records.map((r, i) => (
              <div className="ac-trace-item" key={i}>
                <span className="ac-trace-dot" style={{ color: GRADE[r.g].c, background: GRADE[r.g].c }} />
                <div className="ac-trace-main" style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="ac-trace-act">{r.t}</div>
                    <div className="ac-trace-meta"><span className="mono">{r.date}</span> · 评级 {GRADE[r.g].label}</div>
                  </div>
                  <span className="mono" style={{ fontSize: 13, fontWeight: 600, color: r.delta === '—' ? 'var(--text-400)' : 'var(--success)', flex: 'none' }}>{r.delta}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </Drawer>
  );
}

/* ---------- 6.2 进度推进度（内容体） ----------
   ProgressAdvance：大图 + 推进度链（点段开 ChainDrawer）+ 逐级进度条 + 剩余项 + 永久记录时间线。 */
function ProgressAdvance({ loading, onNavigate, onToast }) {
  const [seg, setSeg] = React.useState(null);
  React.useEffect(() => { refreshIcons(); });

  if (loading) {
    return (
      <>
        <Card style={{ padding: 22, marginBottom: 16 }}><Skel w="40%" h={18} /><Skel w="100%" h={200} r={10} style={{ marginTop: 18 }} /></Card>
        <div className="pa-cols"><Card style={{ padding: 22 }}><Skel w="50%" h={16} /><Skel w="100%" h={120} style={{ marginTop: 16 }} /></Card><Card style={{ padding: 22 }}><Skel w="50%" h={16} /><Skel w="100%" h={120} style={{ marginTop: 16 }} /></Card></div>
      </>
    );
  }

  return (
    <>
      {/* 理想化状态推进度大图 */}
      <div className="pa-hero">
        <div className="pa-hero-head">
          <span className="pa-hero-ico"><Icon name="target" size={22} color="var(--blue-primary)" /></span>
          <div className="pa-hero-titles">
            <div className="pa-hero-t">理想化状态推进度</div>
            <div className="pa-hero-s">项目向终态「履约调度全面智能化、时效与成本双优」的整体推进度，由各级目标的验收结果汇总而来。</div>
          </div>
          <div className="pa-hero-big">
            <div className="pa-hero-pct">58<span style={{ fontSize: 22 }}>%</span></div>
            <div className="pa-hero-pctk">较计划节奏 ▾ 落后 14%</div>
          </div>
        </div>
        <ProgressChart />
        <div className="pa-chart-legend">
          <span className="pa-leg"><span className="pa-leg-line" style={{ background: 'var(--blue-primary)' }} />实际推进度</span>
          <span className="pa-leg"><span className="pa-leg-dash" />理想化目标节奏</span>
          <span className="pa-leg"><span className="pa-leg-dot" style={{ background: '#fff', boxShadow: '0 0 0 2px var(--success)' }} />阶段验收通过里程碑</span>
        </div>
      </div>

      {/* 推进度链 */}
      <div className="pa-chain">
        <div className="pa-sec-head">
          <Icon name="link-2" size={17} color="var(--blue-primary)" />
          <span className="t">推进度链 · 逐级推进</span>
          <span className="s">点任一段查看构成它的验收记录</span>
        </div>
        <div className="pa-chain-flow">
          {PA_CHAIN.map((s, i) => (
            <React.Fragment key={s.id}>
              <div className="pa-seg">
                <button className="pa-seg-btn" data-sel={seg && seg.id === s.id} onClick={() => setSeg(s)}>
                  <div className="pa-seg-route">{s.route}</div>
                  <div className="pa-seg-pct" style={{ color: s.color }}>{s.pct}%</div>
                  <div className="pa-seg-bar"><span style={{ width: s.pct + '%', background: s.color }} /></div>
                  <div className="pa-seg-meta"><span>已推进</span><span className="rem">剩余 {s.rem}</span></div>
                </button>
              </div>
              {i < PA_CHAIN.length - 1 && <span className="pa-seg-arrow"><Icon name="chevron-right" size={20} color="currentColor" /></span>}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* 两列：逐级推进度条 + 剩余项 */}
      <div className="pa-cols">
        <div className="pa-panel">
          <div className="pa-sec-head"><Icon name="bar-chart-3" size={17} color="var(--blue-primary)" /><span className="t">逐级推进度条</span></div>
          <div className="pa-bars">
            {PA_BARS.map((b, i) => (
              <div className="pa-bar-row" key={i}>
                <div className="pa-bar-top">
                  <span className="pa-bar-ico" style={{ background: b.done ? 'var(--success-bg)' : 'var(--blue-tint)' }}>
                    <Icon name={b.done ? 'circle-check' : 'milestone'} size={15} color={b.done ? 'var(--success)' : 'var(--blue-primary)'} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="pa-bar-name">{b.name}</div>
                    <div className="pa-bar-lv">{b.lv} · {b.acc}</div>
                  </div>
                  <span className="pa-bar-pct">{b.pct}%</span>
                </div>
                <div className="pa-bar-track"><span className={`pa-bar-fill ${b.done ? 'done' : 'cur'}`} style={{ width: b.pct + '%' }} /></div>
                <div className="pa-bar-sub">
                  <span>已推进 <span className="mono">{b.pct}%</span></span>
                  <span>剩余项 <span className="mono">{b.rem}</span></span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="pa-panel">
          <div className="pa-sec-head"><Icon name="list-todo" size={17} color="var(--blue-primary)" /><span className="t">剩余项</span><span className="s">{PA_REMAIN.length} 项</span></div>
          <div className="pa-rem-list">
            {PA_REMAIN.map((r, i) => (
              <div className="pa-rem-item" key={i}>
                <span className="pa-rem-ico" style={{ background: STATUS[r.tone].bg }}><Icon name="circle-dot" size={13} color={STATUS[r.tone].c} /></span>
                <div className="pa-rem-main">
                  <div className="pa-rem-t">{r.t}</div>
                  <div className="pa-rem-m"><span>{r.from}</span></div>
                </div>
                <span className="pill" style={{ background: STATUS[r.tone].bg, color: STATUS[r.tone].c, flex: 'none' }}><span className="dot" style={{ background: STATUS[r.tone].c }} />{r.tag}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 永久记录时间线 */}
      <div className="pa-perm">
        <div className="pa-sec-head">
          <Icon name="circle-check-big" size={17} color="var(--blue-primary)" />
          <span className="t">验收闭环记录</span>
          <span className="s">每级目标验收通过后的闭环结果</span>
        </div>
        <div className="pa-timeline">
          {PA_PERM.map((p, i) => (
            <div className="pa-tl-item" key={i}>
              <div className="pa-tl-date"><div className="d mono">{p.date}</div></div>
              <span className={`pa-tl-node${p.blue ? ' blue' : ''}`} />
              <div className="pa-tl-card">
                <div className="pa-tl-card-top">
                  <span className="pa-tl-ver">{p.m}</span>
                  <span className="pa-tl-title">{p.title}</span>
                  <span className="pa-tl-delta">{p.delta}</span>
                  <span className="pa-tl-lock"><Icon name="circle-check" size={11} color="var(--success)" />已闭环</span>
                </div>
                <div className="pa-tl-desc">{p.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <ChainDrawer seg={seg} onClose={() => setSeg(null)} />
    </>
  );
}

Object.assign(window, { ProgressAdvance });
