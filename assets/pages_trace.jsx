/* ============================================================
   批 8 · 治理 · 留痕（pages_trace.jsx）→ 路由 'trace'
   ------------------------------------------------------------
   文件定位：
     从原「规则与留痕」拆出的**留痕**独立页。留痕 = 全站所有动作的 append-only 账本，
     唯一事实来源；本页是一个"主动追溯的目的地"，不承载任何决策动作（决策在规则治理 /
     介入工作台）。人在这里只做：看、筛、顺着决策链回溯、跳到关联实体。
   数据来源：pages_trace_data.jsx（TRACE_EVENTS / TRACE_TYPES / TRACE_RISK / filterTrace…）。
   页面契约：上游 = append-only 事件流；下游无（纯只读）；onNavigate 跳关联实体。
   ============================================================ */

/* ============================================================
   留痕详情抽屉 · 完整回溯
   ------------------------------------------------------------
   TraceDrawer：点某条留痕，用 doc_kit 展开 概要 / 触发条件 / 决策链 / 依据 / 关联实体跳转。
   props：ev 当前留痕（null 不渲染）/ onClose / onNavigate。
   ============================================================ */
function TraceDrawer({ ev, onClose, onNavigate }) {
  const ty = ev ? TRACE_TYPES[ev.type] : null;
  const rk = ev ? TRACE_RISK[ev.risk] : null;
  const extra = ev ? TRACE_EXTRA[ev.id] : null;
  React.useEffect(() => { refreshIcons(); });
  return (
    <Drawer open={!!ev} onClose={onClose} width={620}
      title={ev ? `留痕详情 · ${ev.id}` : ''} sub={ev ? `${ev.date} ${ev.time} · append-only 唯一事实来源` : ''}
      icon={{ name: 'history', color: 'var(--blue-primary)' }}
      headRight={ev && (
        <FeedbackEntry label="反馈"
          context={{ scene: '留痕 · 事件详情', did: `当前查看留痕 ${ev.id}「${ev.act}」的完整回溯（触发、决策链、依据与关联）`, ask: '该事件的某一步决策、依据或风险定级' }}
          onClick={() => {}} />
      )}
      footer={ev && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="t-micro" style={{ color: 'var(--text-400)', flex: 1 }}>留痕只增不减，是唯一事实来源。</span>
          <span className="ru-append"><Icon name="lock" size={11} color="var(--success)" />不可篡改</span>
        </div>
      )}>
      {ev && (
        <DocDoc>
          <DocBanner tone={ev.risk === 'risk' ? 'danger' : ev.risk === 'warn' ? 'warning' : 'info'} icon={rk.icon}>
            {ev.detail}
          </DocBanner>

          <DocSec no="01" title="留痕概要" icon="file-badge">
            <DocMeta items={[
              { k: '动作', v: ev.act },
              { k: '动作类型', v: <span className="ru-type-tag" style={{ color: ty.c, background: ty.bg }}>{ty.label}</span> },
              { k: '触发人 / 主体', v: ev.aiActor ? <span style={{ color: 'var(--ai)' }}>{ev.actor}</span> : <b>{ev.actor}</b> },
              { k: '触发地点', v: <span className="mono">{ev.proj}</span> },
              { k: '风险级别', v: <span style={{ color: rk.c, fontWeight: 600 }}>{rk.label}级</span> },
              { k: '触发时间', v: <span className="mono">{ev.date} {ev.time}</span> },
            ]} />
          </DocSec>

          {extra && (
            <DocSec no="02" title="触发条件" icon="zap">
              <DocVerdict tone={ev.risk === 'risk' ? 'stop' : ev.risk === 'warn' ? 'warn' : 'pass'} icon={rk.icon} title="本次留痕的触发起点">
                {extra.trigger}
              </DocVerdict>
            </DocSec>
          )}

          <DocSec no="03" title="决策链 · 逐步回溯" icon="git-commit-horizontal">
            <DocChain items={ev.trace.map(t => ({ act: t.t, actor: t.m, ai: /自动|API/.test(t.m) }))} />
          </DocSec>

          {extra && (
            <DocSec no="04" title="依据" icon="scale">
              <DocPeople rows={extra.basis.map(b => ({ role: b.k, who: b.v, icon: b.k === '命中规则' ? 'book-check' : b.k.includes('数据') || b.k.includes('证据') || b.k.includes('校验') ? 'database' : 'link' }))} />
            </DocSec>
          )}

          <DocSec no="05" title="回溯 · 关联实体" icon="link">
            <div className="ru-jump">
              {ev.jumps.map((j, i) => (
                <button className="ru-jump-btn" key={i} onClick={() => { onNavigate && onNavigate(j.route); onClose(); }}>
                  <span className="ru-jump-ico"><Icon name={j.icon} size={16} color="var(--blue-primary)" /></span>
                  <div className="ru-jump-main">
                    <div className="ru-jump-k">{j.k}</div>
                    <div className="ru-jump-t">{j.t}</div>
                  </div>
                  <Icon name="arrow-up-right" size={15} color="var(--text-400)" />
                </button>
              ))}
            </div>
          </DocSec>
        </DocDoc>
      )}
    </Drawer>
  );
}

/* ============================================================
   主页面 · 留痕账本
   ------------------------------------------------------------
   AuditTrail：状态 filter 类型筛选 / q 检索 / activeEv 事件抽屉。
   纯只读，无任何处置动作。events 经 filterTrace 派生；stats 经 traceStats 派生。
   ============================================================ */
function AuditTrail({ onNavigate }) {
  const [loading, setLoading] = React.useState(true);
  const [filter, setFilter] = React.useState('all');
  const [q, setQ] = React.useState('');
  const [activeEv, setActiveEv] = React.useState(null);
  React.useEffect(() => { const t = setTimeout(() => setLoading(false), 500); return () => clearTimeout(t); }, []);
  React.useEffect(() => { refreshIcons(); });

  const events = filterTrace(filter, q);
  const stats = traceStats();

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: '管理工作台' }, { label: '治理' }, { label: '留痕' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="history" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">留痕</h1>
          </div>
        </div>
        <div className="page-head-right">
          <span className="ru-append" style={{ height: 30 }}><Icon name="lock" size={12} color="var(--success)" />append-only 不可篡改</span>
          <FeedbackEntry
            context={{ scene: '留痕', did: '留痕是全站动作的 append-only 账本，唯一事实来源；人在这里只做追溯，不做决策（决策在规则治理 / 介入工作台）', ask: '某条留痕的决策链、依据或风险定级' }}
            onClick={() => {}} />
        </div>
      </div>

      {loading ? (
        <Card style={{ padding: 18 }}>{[0,1,2,3,4].map(i => <Skel key={i} w="100%" h={56} style={{ marginBottom: 10 }} />)}</Card>
      ) : (
        <>
          {/* 账本概览三联 */}
          <div className="tr-stat-row">
            <div className="tr-stat"><span className="v mono">{stats.total}</span><span className="k">今日留痕</span></div>
            <div className="tr-stat"><span className="v mono" style={{ color: 'var(--danger)' }}>{stats.risk}</span><span className="k">风险级</span></div>
            <div className="tr-stat"><span className="v mono">{stats.human}</span><span className="k">人工动作</span></div>
            <div className="tr-stat tr-stat-ai"><span className="v mono" style={{ color: 'var(--ai)' }}>{stats.total - stats.human}</span><span className="k">AI 自动动作</span></div>
          </div>

          {/* 留痕账本（全宽，原右栏提升为整页） */}
          <div className="ru-stream">
            <div className="ru-stream-head">
              <span className="t"><Icon name="history" size={17} color="var(--blue-primary)" />全局留痕流</span>
              <div className="ru-filters">
                {TRACE_FILTERS.map(f => <button key={f.id} className="ru-filter" data-on={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>)}
              </div>
            </div>
            <div style={{ padding: '11px 18px', borderBottom: '1px solid var(--divider)' }}>
              <div className="b8-search" style={{ height: 36 }}>
                <Icon name="search" size={15} color="var(--text-400)" />
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="追溯留痕：动作 / 触发人 / 触发地点 / 留痕号…" style={{ fontSize: 13 }} />
                {q && <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => setQ('')}><Icon name="x" size={14} color="var(--text-400)" /></button>}
              </div>
            </div>

            {events.length === 0 ? (
              <div style={{ padding: 40 }}><EmptyState glyph="history" title="无匹配留痕" desc="换个类型或关键词试试。留痕只增不减，是唯一事实来源。" action={<Button variant="secondary" icon="rotate-ccw" onClick={() => { setFilter('all'); setQ(''); }}>清除筛选</Button>} /></div>
            ) : (
              <div className="ru-events">
                {events.map(e => {
                  const ty = TRACE_TYPES[e.type];
                  const rk = TRACE_RISK[e.risk];
                  return (
                    <button className="ru-event" key={e.id} onClick={() => setActiveEv(e)}>
                      <div className="ru-event-time">
                        <div className="t">{e.time}</div>
                        <div className="d">{e.date}</div>
                      </div>
                      <div className="ru-event-rail">
                        <span className="ru-event-dot" style={{ color: ty.dot, background: ty.dot }} />
                        <span className="ru-event-line" />
                      </div>
                      <div className="ru-event-main">
                        <div className="ru-event-act">{e.act}</div>
                        <div className="ru-event-meta">
                          <span className="ru-type-tag" style={{ color: ty.c, background: ty.bg }}>{ty.label}</span>
                          <span className="ru-actor" data-ai={e.aiActor}><Icon name={e.aiActor ? 'bot' : 'user-round-check'} size={12} color={e.aiActor ? 'var(--ai)' : 'var(--text-500)'} />{e.actor}</span>
                          <span className="ru-event-proj">{e.proj}</span>
                          {e.risk !== 'info' && <span className="ru-risk-flag" style={{ color: rk.c, background: rk.bg }}><Icon name={rk.icon} size={11} color={rk.c} />{rk.label}</span>}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      <TraceDrawer ev={activeEv} onClose={() => setActiveEv(null)} onNavigate={onNavigate} />
    </div>
  );
}

Object.assign(window, { AuditTrail, TraceDrawer });
