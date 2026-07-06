/* ============================================================
   意见分析池（pages_opinion.jsx）· 路由 `opinion`
   ------------------------------------------------------------
   重定义：全产品异步反馈的**收集漏斗**。用户在任意页面（管理工作台 / 项目工作台）通过
   「异步反馈」按钮提交的意见，自动带上所属模块 + 数据来源，统一汇聚到此池。
   处理流程（本期重点=收集）：① 收集 → ② 人工采纳 → ③ 完成（记录采纳/完成动态，留下达成过程）。
   数据来源：pages_opinion_data.jsx（allFeedback / FB_STATUS / FB_DYN / fbModuleIcon）。
   采纳/完成为本地演示态（⚠后端契约：POST /api/feedback/{id}/adopt|done，写入处理动态）。
   ============================================================ */

/* 单条反馈卡。 */
function FbCard({ item, onOpen }) {
  const st = FB_STATUS[item.status];
  return (
    <button className={`fb-card${item._new ? ' is-new' : ''}`} onClick={() => onOpen(item)}>
      <span className="fb-card-mod" title={item.module}><Icon name={fbModuleIcon(item.module)} size={16} color="var(--blue-primary)" /></span>
      <div className="fb-card-main">
        <div className="fb-card-top">
          <span className="fb-card-modname">{item.module}</span>
          <span className="fb-card-scope">{item.scope}{item.proj && item.proj !== '—' ? ` · ${item.proj}` : ''}</span>
          {item._new && <span className="fb-new-tag">新</span>}
          <span className="fb-card-status" style={{ color: st.c, background: st.bg }}><Icon name={st.icon} size={11} color={st.c} />{st.label}</span>
        </div>
        <div className="fb-card-content">{item.content}</div>
        <div className="fb-card-foot">
          <span className="fb-card-src"><Icon name="link" size={11} color="var(--text-400)" />来源 · {item.source}</span>
          <span className="fb-card-by"><Icon name="user-round" size={11} color="var(--text-400)" />{item.submitter} · {item.role}</span>
          <span className="fb-card-when mono">{item.when}</span>
        </div>
      </div>
      <Icon name="chevron-right" size={16} color="var(--text-400)" />
    </button>
  );
}

/* 反馈详情抽屉 · 完整内容 + 处理动态时间线 + 人工采纳 / 完成。 */
function FbDrawer({ item, onClose, onAdopt, onReject, onDone, onNavigate }) {
  const [reason, setReason] = React.useState('');
  React.useEffect(() => { refreshIcons(); });
  React.useEffect(() => { setReason(''); }, [item && item.id]);
  if (!item) return null;
  const st = FB_STATUS[item.status];
  const modRoute = (window.FB_ROUTE_MODULE && Object.keys(window.FB_ROUTE_MODULE).find(k => window.FB_ROUTE_MODULE[k] === item.module));
  return (
    <Drawer open={!!item} onClose={onClose} width={560}
      title={`反馈 · ${item.id}`} sub={`${item.module} · ${item.scope}`} icon={{ name: fbModuleIcon(item.module), color: 'var(--blue-primary)' }}
      footer={
        item.status === 'collected' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="t-micro" style={{ color: 'var(--text-400)', flex: 1 }}>采纳或拒绝（拒绝须填理由），都会提醒提出者。</span>
            <Button variant="secondary" size="sm" icon="x" onClick={() => onReject(item.id, reason)} disabled={!reason.trim()}>拒绝</Button>
            <Button variant="primary" size="sm" icon="check" onClick={() => onAdopt(item.id, reason)}>采纳</Button>
          </div>
        ) : item.status === 'adopted' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="t-micro" style={{ color: 'var(--text-400)', flex: 1 }}>回填处理结果并标记完成，提醒提出者。</span>
            <Button variant="primary" size="sm" icon="flag" onClick={() => onDone(item.id, reason)}>回填并完成</Button>
          </div>
        ) : item.status === 'rejected' ? (
          <span className="ru-rule-status" style={{ color: 'var(--text-500)' }}><Icon name="x-circle" size={12} color="var(--text-400)" />已拒绝 · 理由已回复提出者</span>
        ) : (
          <span className="ru-rule-status ratified"><Icon name="circle-check" size={12} color="var(--success)" />已完成 · 达成过程已留痕</span>
        )
      }>
      <DocDoc>
        <DocBanner tone={item.status === 'done' ? 'success' : item.status === 'adopted' ? 'info' : 'warning'} icon={st.icon}>
          这条反馈当前处于<b>「{st.label}」</b>。意见分析池统一收集全产品异步反馈，由人工处理：采纳后记录推进与完成动态。
        </DocBanner>

        <DocSec no="01" title="反馈内容" icon="message-square-text">
          <div className="fb-content-box">{item.content}</div>
        </DocSec>

        <DocSec no="02" title="来源 · 自动识别" icon="crosshair">
          <DocMeta items={[
            { k: '所属模块', v: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name={fbModuleIcon(item.module)} size={13} color="var(--blue-primary)" />{item.module}{modRoute && <button className="fb-jump" onClick={() => { onNavigate && onNavigate(modRoute); onClose(); }}>前往<Icon name="arrow-up-right" size={11} color="var(--blue-primary)" /></button>}</span> },
            { k: '数据来源', v: item.source },
            { k: '来自', v: item.scope + (item.proj && item.proj !== '—' ? ` · ${item.proj}` : '') },
            { k: '提交人', v: `${item.submitter} · ${item.role}` },
            { k: '提交时间', v: <span className="mono">{item.when}</span> },
          ]} />
        </DocSec>

        <DocSec no="03" title="处理动态 · 收集 → 采纳 → 完成" icon="git-commit-horizontal">
          <DocChain items={item.dynamics.map(d => ({ act: (FB_DYN[d.type] || {}).label + (d.note ? ` · ${d.note}` : ''), actor: `${d.when} · ${d.by}`, ai: /系统|AI/.test(d.by) }))} />
        </DocSec>

        {(item.status === 'collected' || item.status === 'adopted') && (
          <DocSec no="04" title={item.status === 'collected' ? '处理说明 · 采纳选填 / 拒绝必填理由' : '完成回填 · 具体处理内容（选填）'} icon="pen-line">
            <textarea className="fb-reason" value={reason} onChange={e => setReason(e.target.value)} placeholder={item.status === 'collected' ? '拒绝必须填理由（会随拒绝回复给提出者）；采纳可选填说明…' : '回填你做了什么（随完成动态留痕、并提醒提出者）…'} />
          </DocSec>
        )}
      </DocDoc>
    </Drawer>
  );
}

/* ============================================================
   主页面 · 意见分析池（收集漏斗）
   ============================================================ */
function OpinionPool({ onNavigate }) {
  const [loading, setLoading] = React.useState(true);
  const [fMod, setFMod] = React.useState('all');
  const [fStatus, setFStatus] = React.useState('all');
  const [active, setActive] = React.useState(null);
  const [statusMap, setStatusMap] = React.useState({});  // id -> 覆盖状态
  const [dynMap, setDynMap] = React.useState({});        // id -> 追加动态
  const [toast, setToast] = React.useState(null);
  React.useEffect(() => { const t = setTimeout(() => setLoading(false), 500); return () => clearTimeout(t); }, []);
  React.useEffect(() => { refreshIcons(); });

  const FB = window.FeedbackEntry;
  // 合并：种子 + 实时入池，叠加本地处理态（采纳/完成）。
  const base = (window.allFeedback ? window.allFeedback() : []).map(it => {
    const status = statusMap[it.id] || it.status;
    const dynamics = dynMap[it.id] ? [...it.dynamics, ...dynMap[it.id]] : it.dynamics;
    return { ...it, status, dynamics };
  });
  const modules = [...new Set(base.map(i => i.module))];
  const counts = { collected: 0, adopted: 0, done: 0 };
  base.forEach(i => { counts[i.status] = (counts[i.status] || 0) + 1; });

  const items = base.filter(i => (fMod === 'all' || i.module === fMod) && (fStatus === 'all' || i.status === fStatus));
  const activeLive = active ? base.find(i => i.id === active.id) || active : null;

  const notifyFor = (id, type, note) => {
    const it = base.find(x => x.id === id) || (window.allFeedback ? window.allFeedback().find(x => x.id === id) : null);
    if (!it || !window.pushNotif) return;
    const txt = type === 'adopted' ? `你在「${it.module}」提的建议已被采纳，正在处理${note ? '：' + note : ''}。`
      : type === 'rejected' ? `你在「${it.module}」提的建议未被采纳。理由：${note}`
      : `你在「${it.module}」提的建议已落地完成${note ? '：' + note : ''}。`;
    window.pushNotif({ to: it.submitter, type, fbId: id, module: it.module, text: txt });
  };
  const adopt = (id, note) => {
    setStatusMap(m => ({ ...m, [id]: 'adopted' }));
    setDynMap(m => ({ ...m, [id]: [...(m[id] || []), { type: 'adopted', when: '刚刚', by: '你（管理者）', note: note && note.trim() ? note.trim() : '采纳，排入处理' }] }));
    notifyFor(id, 'adopted', note && note.trim());
    setActive(null);
    setToast({ msg: '已采纳 · 进行中 · 已提醒提出者' });
  };
  const reject = (id, note) => {
    setStatusMap(m => ({ ...m, [id]: 'rejected' }));
    setDynMap(m => ({ ...m, [id]: [...(m[id] || []), { type: 'reject', when: '刚刚', by: '你（管理者）', note: note.trim() }] }));
    notifyFor(id, 'rejected', note.trim());
    setActive(null);
    setToast({ msg: '已拒绝 · 理由已回复并提醒提出者' });
  };
  const done = (id, note) => {
    setStatusMap(m => ({ ...m, [id]: 'done' }));
    setDynMap(m => ({ ...m, [id]: [...(m[id] || []), { type: 'done', when: '刚刚', by: '你（管理者）', note: note && note.trim() ? note.trim() : '已达成，标记完成' }] }));
    notifyFor(id, 'done', note && note.trim());
    setActive(null);
    setToast({ msg: '已完成 · 处理结果已回填并提醒提出者' });
  };

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: '管理工作台' }, { label: '意见分析池' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="messages-square" size={22} color="var(--blue-primary)" /></span>
          <div><h1 className="t-h1">意见分析池</h1></div>
        </div>
        <div className="page-head-right">
          {FB && <FB context={{ scene: '意见分析池', did: '正在查看全产品异步反馈的收集漏斗' }} />}
        </div>
      </div>

      {loading ? (
        <Card style={{ padding: 18 }}>{[0,1,2,3].map(i => <Skel key={i} w="100%" h={64} style={{ marginBottom: 10 }} />)}</Card>
      ) : (
        <>
          {/* 漏斗三态概览 */}
          <div className="fb-stat-row">
            <button className="fb-stat" data-on={fStatus === 'all'} onClick={() => setFStatus('all')}><span className="v mono">{base.length}</span><span className="k">全部收集</span></button>
            {FB_STATUS_ORDER.map(s => (
              <button className="fb-stat" key={s} data-on={fStatus === s} onClick={() => setFStatus(s)}>
                <span className="v mono" style={{ color: FB_STATUS[s].c }}>{counts[s] || 0}</span>
                <span className="k"><span className="fb-stat-dot" style={{ background: FB_STATUS[s].dot }} />{FB_STATUS[s].label}</span>
              </button>
            ))}
          </div>

          {/* 模块筛选 */}
          <div className="fb-modbar">
            <button className="fb-modchip" data-on={fMod === 'all'} onClick={() => setFMod('all')}><Icon name="layout-grid" size={13} color={fMod === 'all' ? 'var(--blue-primary)' : 'var(--text-500)'} />全部模块</button>
            {modules.map(mo => (
              <button className="fb-modchip" key={mo} data-on={fMod === mo} onClick={() => setFMod(mo)}>
                <Icon name={fbModuleIcon(mo)} size={13} color={fMod === mo ? 'var(--blue-primary)' : 'var(--text-500)'} />{mo}
                <span className="fb-modchip-n mono">{base.filter(i => i.module === mo).length}</span>
              </button>
            ))}
          </div>

          {items.length === 0 ? (
            <Card><EmptyState glyph="inbox" title="没有匹配的反馈" desc="换个模块或状态筛选。用户在任意页面的「异步反馈」都会收集到这里。" action={<Button variant="secondary" icon="rotate-ccw" onClick={() => { setFMod('all'); setFStatus('all'); }}>清除筛选</Button>} /></Card>
          ) : (
            <div className="fb-list">
              {items.map(it => <FbCard key={it.id} item={it} onOpen={setActive} />)}
            </div>
          )}
        </>
      )}

      <FbDrawer item={activeLive} onClose={() => setActive(null)} onAdopt={adopt} onReject={reject} onDone={done} onNavigate={onNavigate} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

Object.assign(window, { OpinionPool });
