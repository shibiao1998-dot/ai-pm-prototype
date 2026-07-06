/* ============================================================
   验收与闭环 · 周进度汇总 + 阶段/中短期汇聚（pages_b6_weekly.jsx）
   ------------------------------------------------------------
   文件定位：平台转向「AI 战略执行」后，验收页改造——
     ① 下线「周验收卡」（周六档 EVM 打分卡，已从 p-accept 移除，不再引用 pages_b6_week/cascade）。
     ② 新增「周进度汇总」WeekProgressSummary：按日历周（本周/上周切换）展示 AI 周报叙事
        （进展总结 + 风险评价 + 下周优先级建议）+ 事务状态统计（完成/进行中/阻塞）
        + 本周验收评级列表 + 断点清单（点断点 → 事务详情抽屉，可就地解阻）。
     ③ 改造「阶段/中短期汇聚」PhaseRollupReport：阶段成绩 = 本阶段事务验收档位 × 重要度加权汇聚
        （逐条展示档位/重要度权重/对阶段分的贡献）；中短期再汇聚各阶段。不再有红线封顶。
   数据来源：全部来自 pages_b6_weekly_data.jsx 的纯函数选择器（execWeek / execPhaseRollup / execMidRollup），
     单一数据源 = HOME_MID_TASKS（不另造平行数据）。上游 = AcceptanceLoop（pages_b6_accept.jsx）按 view 渲染本两个视图。
   ⚠后端契约：周报叙事 GET .../weeks/{isoWeek}/report；汇聚为服务端按事务评级 × 重要度计算。
   ============================================================ */
(function () {

/* ---------- 本地小件：评级徽章 / 档位徽章 / 重要度（读 EXEC_GRADE8 色板） ---------- */
// 单事务验收评级徽章（8 档色板；size='sm' 用于列表行内）
function ExecGradeBadge({ grade, size }) {
  const g = window.EXEC_GRADE8[grade] || { c: 'var(--text-500)', bg: 'var(--neutral-bg)' };
  const sm = size === 'sm';
  return (
    <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      minWidth: sm ? 30 : 40, padding: sm ? '2px 7px' : '4px 10px', borderRadius: 8,
      fontSize: sm ? 12 : 15, fontWeight: 800, color: g.c, background: g.bg }}>{grade}</span>
  );
}
// 阶段 / 中短期加权档位徽章
function ExecGrade8Badge({ band, size }) {
  if (!band) return null;
  return <ExecGradeBadge grade={band} size={size === 'sm' ? 'sm' : undefined} />;
}
// 重要度小件（compact：星号 + 数值）
function ExecImportance({ value }) {
  return (
    <span className="mono t-caption" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: 'var(--text-500)' }}>
      <Icon name="star" size={11} color="var(--warning)" />{value}
    </span>
  );
}

/* ---------- 视图一 · 周进度汇总 ---------- */
function WeekProgressSummary({ onNavigate }) {
  const store = window.useExecStore();                     // 订阅：断点解阻后清单即时刷新（mock 为静态常量）
  const [weekId, setWeekId] = React.useState(window.EXEC_WEEKS[0].id);
  const [openId, setOpenId] = React.useState(null);
  const [toast, setToast] = React.useState(null);
  React.useEffect(() => { window.refreshIcons && refreshIcons(); });

  const wk = window.execWeek(weekId);
  const NARR = [
    { k: 'progress', label: '进展总结', icon: 'trending-up', c: 'var(--success)' },
    { k: 'risk', label: '风险评价', icon: 'shield-alert', c: 'var(--warning)' },
    { k: 'next', label: '下周优先级建议', icon: 'list-checks', c: 'var(--blue-primary)' },
  ];
  const STAT = [
    { k: 'done', label: '完成', v: wk.stats.done, c: 'var(--success)', bg: 'var(--success-bg)', icon: 'circle-check' },
    { k: 'doing', label: '进行中', v: wk.stats.doing, c: 'var(--ai)', bg: 'var(--ai-soft)', icon: 'loader-2' },
    { k: 'blocked', label: '阻塞', v: wk.stats.blocked, c: 'var(--danger)', bg: 'var(--danger-bg)', icon: 'alert-triangle' },
  ];

  return (
    <div className="acd" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 日历周切换（本周 / 上周），周期来自日历派生，非周计划节点 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div className="ac-seg">
          {window.EXEC_WEEKS.map(w => (
            <button key={w.id} className="ac-seg-btn" data-on={weekId === w.id} onClick={() => setWeekId(w.id)}>
              <Icon name="calendar-range" size={15} color={weekId === w.id ? 'var(--text-900)' : 'var(--text-500)'} />
              {w.label} · <span className="mono">{w.id}</span>
            </button>
          ))}
        </div>
        <span className="t-caption mono" style={{ color: 'var(--text-400)' }}>{wk.week.range}</span>
      </div>

      {/* AI 周报叙事 */}
      <Card pad style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="page-head-ico" style={{ width: 30, height: 30 }}><Icon name="sparkles" size={16} color="var(--ai)" /></span>
          <span className="t-h3">AI 周报 · {wk.week.label}</span>
          <span className="pill" style={{ color: 'var(--ai)', background: 'var(--ai-soft)', fontSize: 11, padding: '2px 8px' }}>AI 生成</span>
        </div>
        {NARR.map(n => (
          <div key={n.k} style={{ display: 'flex', gap: 12 }}>
            <span style={{ flexShrink: 0, width: 26, height: 26, borderRadius: 8, background: 'var(--neutral-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={n.icon} size={14} color={n.c} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: n.c, marginBottom: 2 }}>{n.label}</div>
              <div style={{ fontSize: 13, color: 'var(--text-900)', lineHeight: 1.7 }}>{wk.narrative[n.k]}</div>
            </div>
          </div>
        ))}
      </Card>

      {/* 事务状态统计 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
        {STAT.map(s => (
          <Card key={s.k} pad style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ width: 40, height: 40, borderRadius: 10, background: s.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={s.icon} size={19} color={s.c} className={s.k === 'doing' ? 'spin' : ''} />
            </span>
            <div>
              <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-900)', lineHeight: 1 }}>{s.v}</div>
              <div className="t-caption" style={{ color: 'var(--text-500)', marginTop: 3 }}>{s.label}</div>
            </div>
          </Card>
        ))}
      </div>

      {/* 本周验收评级列表 */}
      <Card pad style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Icon name="award" size={16} color="var(--success)" /><span className="t-h3">本周产出的验收评级</span>
          <span className="t-caption" style={{ color: 'var(--text-400)' }}>{wk.accepts.length} 条</span>
        </div>
        {wk.accepts.length === 0
          ? <div className="t-caption" style={{ color: 'var(--text-400)' }}>本周暂无通过验收的事务。</div>
          : wk.accepts.map(a => (
            <div key={a.id} className="cl-card is-clickable" onClick={() => setOpenId(a.id)} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px' }}>
              <ExecGradeBadge grade={a.grade} size="sm" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.title}</div>
                <div className="t-caption" style={{ color: 'var(--text-500)' }}>阶段：{a.phase}</div>
              </div>
              <ExecImportance value={a.importance} compact />
              <span className="mono t-caption" style={{ color: 'var(--text-400)' }}>{a.id}</span>
            </div>
          ))}
      </Card>

      {/* 断点清单（demo 入口：点进 → 事务详情 → 执行留痕解阻） */}
      <Card pad style={{ display: 'flex', flexDirection: 'column', gap: 10, borderColor: wk.breakpoints.length ? '#F4C9CB' : undefined }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Icon name="alert-triangle" size={16} color="var(--danger)" /><span className="t-h3">断点清单</span>
          <span className="t-caption" style={{ color: 'var(--text-400)' }}>{wk.breakpoints.length} 条 · 点击进入事务解阻</span>
        </div>
        {wk.breakpoints.length === 0
          ? <div className="t-caption" style={{ color: 'var(--text-400)' }}>当前无断点，事务推进顺畅。</div>
          : wk.breakpoints.map(b => (
            <div key={b.id} className="cl-card is-clickable" onClick={() => setOpenId(b.id)}
              style={{ cursor: 'pointer', padding: '12px 14px', background: 'var(--danger-bg)', border: '1px solid #F4C9CB' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-900)' }}>{b.title}</span>
                <span className="mono t-caption" style={{ color: 'var(--text-400)' }}>{b.id}</span>
                <Icon name="chevron-right" size={14} color="var(--danger)" style={{ marginLeft: 'auto' }} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-700)', lineHeight: 1.6 }}>{b.reason}</div>
              <div style={{ display: 'flex', gap: 14, marginTop: 6, fontSize: 12, color: 'var(--danger)' }}>
                <span>阶段：{b.phase}</span>
                {b.waitOn && <span>· 等待：{b.waitOn}</span>}
              </div>
            </div>
          ))}
      </Card>

      {/* 事务详情二级抽屉：复用「执行事务池」TpTaskDrawer（事务说明书 / 依赖 / 沉淀留痕），
          传本项目目标域 HOME_MID_TASKS/HOME_MID_TASK_DEPS 作用域，与项目主页同一组件 */}
      {window.TpTaskDrawer &&
      <window.TpTaskDrawer task={(window.HOME_MID_TASKS || []).find(t => t.id === openId) || null}
        onClose={() => setOpenId(null)}
        tasks={window.HOME_MID_TASKS || []} deps={window.HOME_MID_TASK_DEPS || []} />}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

/* ---------- 视图二 · 阶段 / 中短期汇聚 ----------
   阶段成绩 = Σ(事务验收档位分 × 重要度) / Σ(重要度)（逐条展示档位/权重/贡献）；
   中短期再汇聚各阶段。不再有红线封顶标记。 */
function PhaseRollupReport() {
  const store = window.useExecStore();
  const [level, setLevel] = React.useState('phase');   // phase 阶段汇聚 / mid 中短期汇聚
  React.useEffect(() => { window.refreshIcons && refreshIcons(); });

  // 中短期分组
  const mids = [];
  window.EXEC_PHASES.forEach(p => { if (!mids.find(m => m.id === p.midId)) mids.push({ id: p.midId, title: p.midTitle }); });

  return (
    <div className="acd" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="ac-seg">
        <button className="ac-seg-btn" data-on={level === 'phase'} onClick={() => setLevel('phase')}>
          <Icon name="milestone" size={15} color={level === 'phase' ? 'var(--text-900)' : 'var(--text-500)'} />阶段汇聚
        </button>
        <button className="ac-seg-btn" data-on={level === 'mid'} onClick={() => setLevel('mid')}>
          <Icon name="flag" size={15} color={level === 'mid' ? 'var(--text-900)' : 'var(--text-500)'} />中短期汇聚
        </button>
      </div>

      {level === 'phase' && window.EXEC_PHASES.map(ph => {
        const r = window.execPhaseRollup(ph.id);
        return (
          <Card key={ph.id} pad style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--info-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon name="milestone" size={17} color="var(--info)" /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="t-caption" style={{ color: 'var(--text-500)' }}>阶段结项目标 · 重要度 {ph.importance}</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-900)' }}>{ph.title}</div>
              </div>
              <div style={{ textAlign: 'right', display: 'flex', alignItems: 'center', gap: 10 }}>
                {r.score != null
                  ? <><span className="mono" style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-900)' }}>{r.score}</span><ExecGrade8Badge band={r.band8} size="lg" /></>
                  : <span className="t-caption" style={{ color: 'var(--text-400)' }}>暂无已验收事务</span>}
              </div>
            </div>

            {/* 逐条事务贡献：档位 / 重要度权重 / 对阶段分的贡献 */}
            {r.contribs.length > 0 && (
              <div style={{ border: '1px solid var(--border-200)', borderRadius: 10, overflow: 'hidden' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 74px 90px 92px', gap: 8, padding: '8px 12px', background: 'var(--neutral-bg)', fontSize: 12, fontWeight: 600, color: 'var(--text-500)' }}>
                  <span>事务</span><span style={{ textAlign: 'center' }}>验收档位</span><span style={{ textAlign: 'center' }}>重要度权重</span><span style={{ textAlign: 'right' }}>贡献（档位分×权重）</span>
                </div>
                {r.contribs.map(c => (
                  <div key={c.id} style={{ display: 'grid', gridTemplateColumns: '1fr 74px 90px 92px', gap: 8, padding: '9px 12px', alignItems: 'center', borderTop: '1px solid var(--border-200)', fontSize: 13 }}>
                    <span style={{ color: 'var(--text-900)', minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.title}</span>
                    <span style={{ textAlign: 'center' }}><ExecGradeBadge grade={c.grade} size="sm" /></span>
                    <span className="mono" style={{ textAlign: 'center', color: 'var(--text-700)' }}>× {c.weight}</span>
                    <span className="mono" style={{ textAlign: 'right', color: 'var(--text-700)' }}>{c.base} × {c.weight} = {c.contrib}</span>
                  </div>
                ))}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 164px 92px', gap: 8, padding: '9px 12px', alignItems: 'center', borderTop: '2px solid var(--border-300)', background: 'var(--blue-tint)', fontSize: 13 }}>
                  <span style={{ fontWeight: 700, color: 'var(--text-900)' }}>加权汇聚</span>
                  <span className="mono" style={{ textAlign: 'right', color: 'var(--text-500)' }}>Σ贡献 / Σ权重（{r.weightSum}）=</span>
                  <span className="mono" style={{ textAlign: 'right', fontWeight: 800, color: 'var(--text-900)' }}>{r.score}</span>
                </div>
              </div>
            )}
          </Card>
        );
      })}

      {level === 'mid' && mids.map(m => {
        const r = window.execMidRollup(m.id);
        return (
          <Card key={m.id} pad style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--blue-tint)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon name="flag" size={17} color="var(--blue-primary)" /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="t-caption" style={{ color: 'var(--text-500)' }}>中短期目标</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-900)' }}>{m.title}</div>
              </div>
              <div style={{ textAlign: 'right', display: 'flex', alignItems: 'center', gap: 10 }}>
                {r.score != null
                  ? <><span className="mono" style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-900)' }}>{r.score}</span><ExecGrade8Badge band={r.band8} size="lg" /></>
                  : <span className="t-caption" style={{ color: 'var(--text-400)' }}>暂无已验收阶段</span>}
              </div>
            </div>
            <div style={{ border: '1px solid var(--border-200)', borderRadius: 10, overflow: 'hidden' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px 90px', gap: 8, padding: '8px 12px', background: 'var(--neutral-bg)', fontSize: 12, fontWeight: 600, color: 'var(--text-500)' }}>
                <span>下属阶段</span><span style={{ textAlign: 'center' }}>阶段成绩</span><span style={{ textAlign: 'center' }}>阶段重要度</span>
              </div>
              {r.rows.map(row => (
                <div key={row.phaseId} style={{ display: 'grid', gridTemplateColumns: '1fr 90px 90px', gap: 8, padding: '9px 12px', alignItems: 'center', borderTop: '1px solid var(--border-200)', fontSize: 13 }}>
                  <span style={{ color: 'var(--text-900)', minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.title}</span>
                  <span style={{ textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                    {row.score != null ? <><span className="mono" style={{ color: 'var(--text-700)' }}>{row.score}</span><ExecGrade8Badge band={row.band8} size="sm" /></> : <span className="t-caption" style={{ color: 'var(--text-400)' }}>—</span>}
                  </span>
                  <span className="mono" style={{ textAlign: 'center', color: 'var(--text-700)' }}>× {row.importance}</span>
                </div>
              ))}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

Object.assign(window, { WeekProgressSummary, PhaseRollupReport, ExecGradeBadge, ExecGrade8Badge, ExecImportance });
})();
