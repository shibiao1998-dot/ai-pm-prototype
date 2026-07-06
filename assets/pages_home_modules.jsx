/* ============================================================
   项目主页 · 模块分区组件（pages_home_modules.jsx）
   ------------------------------------------------------------
   作用：渲染项目主页六大模块的 UI（数据来自 pages_home_data.jsx 的 HOME_*）。
         每个模块独占一个区域，保留旧系统结构以降低迁移成本。
   依赖：components.jsx（Icon/Ring/Button）、pages_home_data.jsx（HOME_* 数据）。
   关键契约：onOpen(detail) — 所有模块的「点项 → 开详情」都调这个回调，
         由父组件 ProjectHome 统一弹出详情抽屉（detail 是一个描述该目标的对象）。
   ============================================================ */

/* ---------- 共享小件 ----------
   ImpBadge 重要度徽章 / VerChip 版本片 / ModuleHead 模块头 /
   MiniTabs 小页签（可带计数）/ ProgInline 行内进度条。 */
function ImpBadge({ v = 5 }) {
  return <span className="hm-imp"><span className="hm-imp-k">重要度</span><span className="hm-imp-v">{v}</span></span>;
}
function VerChip({ children }) {
  return <span className="hm-verchip"><Icon name="git-commit-horizontal" size={11} color="var(--blue-primary)" />{children}</span>;
}
function ModuleHead({ idx, icon, c, bg, title, en, count, hint, right }) {
  return (
    <div className="hm-head">
      <span className="hm-head-ico" style={{ background: bg }}><Icon name={icon} size={19} color={c} /></span>
      <div className="hm-head-tt">
        <div className="hm-head-title">{title}</div>
      </div>
      {right && <div className="hm-head-right">{right}</div>}
    </div>
  );
}
function MiniTabs({ tabs, active, onPick }) {
  return (
    <div className="hm-tabs">
      {tabs.map(t => {
        const key = typeof t === 'string' ? t : t.k;
        const n = typeof t === 'string' ? null : t.n;
        return (
          <button key={key} className="hm-tab" data-on={active === key} onClick={() => onPick(key)}>
            {key}{n != null && <span className="hm-tab-n">{n}</span>}
          </button>
        );
      })}
    </div>
  );
}
function ProgInline({ p }) {
  return (
    <span className="hm-prog">
      <span className="hm-prog-bar"><span style={{ width: p + '%', background: progColor(p) }} /></span>
      <span className="hm-prog-n mono" style={{ color: progColor(p) }}>{p}%</span>
    </span>
  );
}

/* ---------- 模块一 · 理想化状态 ----------
   作用：展示项目终态锡点。分类页签过滤 + 重要度 + 进度环。
   交互：cat 状态控制分类筛选；点任一行调 onOpen() 传出该理想态的详情对象。 */
function IdealModule({ onOpen, sectionRef }) {
  const [cat, setCat] = React.useState('全部');
  const items = HOME_IDEAL.items.filter(it => cat === '全部' || it.cat === cat);
  const tabs = HOME_IDEAL.cats.map(c => ({ k: c, n: c === '全部' ? HOME_IDEAL.items.length : HOME_IDEAL.items.filter(i => i.cat === c).length }));
  return (
    <section className="hm-sec" ref={sectionRef} id="sec-ideal">
      <ModuleHead idx="01" icon="target" c="var(--blue-primary)" bg="var(--blue-tint)" title="理想化状态" en="IDEAL STATE"
        count={HOME_IDEAL.items.length} hint="项目达成后的稳定终态 · 向下拆解的总锚点" />
      <MiniTabs tabs={tabs} active={cat} onPick={setCat} />
      <div className="hm-ideal-list">
        {items.map(it => (
          <button key={it.id} className="hm-ideal-row" onClick={() => onOpen({
            level: 'ideal', title: it.text, imp: it.imp, def: it.def, prog: it.prog,
            meta: [{ k: '所属分类', v: it.cat }, { k: '推进度', v: it.prog + '%' }],
            up: null, down: [], note: '理想化状态是项目根基三要素之一，作为向下拆解中短期 / 阶段目标 / 执行事务的总锚点。',
          })}>
            <span className="hm-ideal-dot" style={{ background: progColor(it.prog) }} />
            <span className="hm-ideal-main">
              <span className="hm-ideal-text">{it.text}</span>
              <span className="hm-ideal-tags"><ImpBadge v={it.imp} /><span className="hm-cat">{it.cat}</span></span>
            </span>
            <span className="hm-ideal-prog"><Ring value={it.prog} size={40} stroke={4} color={progColor(it.prog)} animate={false} /></span>
          </button>
        ))}
      </div>
    </section>
  );
}

/* ---------- 模块二 · 目标用户 ----------
   作用：展示各类目标用户。sel 控制当前选中用户（点胶囊切换右侧详情）；
   sceneIdx 控制「典型用户场景」轮播（一个用户可有多个场景，prev/next + 圆点切换，切用户时复位）。 */
function UsersModule({ sectionRef }) {
  const [sel, setSel] = React.useState(HOME_USERS[0].id);
  const [sceneIdx, setSceneIdx] = React.useState(0); // 当前展示的典型场景序号（轮播）
  const u = HOME_USERS.find(x => x.id === sel) || HOME_USERS[0];
  const scenes = u.scenarios || (u.scenario ? [u.scenario] : []);
  // 切换用户时把场景轮播复位到第 1 条
  React.useEffect(() => { setSceneIdx(0); }, [sel]);
  const sceneCount = scenes.length;
  const goScene = (d) => setSceneIdx(i => (i + d + sceneCount) % sceneCount);
  return (
    <section className="hm-sec" ref={sectionRef} id="sec-users">
      <ModuleHead idx="02" icon="users" c="var(--ai)" bg="var(--ai-soft)" title="目标用户" en="TARGET USERS"
        count={HOME_USERS.length} hint="描述语言请使用正向描述" />
      <div className="hm-users-pills">
        {HOME_USERS.map(x => (
          <button key={x.id} className="hm-upill" data-on={sel === x.id} onClick={() => setSel(x.id)}>
            <span className="hm-upill-name">{x.name}</span>
            <span className="hm-upill-role">{x.role}</span>
          </button>
        ))}
      </div>
      <div className="hm-user-panel">
        <div className="hm-user-def">
          <div className="hm-user-name">{u.name}</div>
          <div className="hm-user-deftext">{u.def}</div>
        </div>
        <div className="hm-user-grid">
          <div className="hm-user-block hm-user-traits">
            <div className="hm-sub-label" style={{ color: 'var(--success)' }}>特征属性描述</div>
            <div className="hm-trait-list">
              {u.traits.map((t, i) => (
                <div className="hm-trait" key={i}>
                  <span className="hm-trait-dot" />
                  <span className="hm-trait-k">{t.k}</span>
                  <span className="hm-trait-v">{t.v}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="hm-user-side">
            <div className="hm-user-block">
              <div className="hm-sub-label" style={{ color: 'var(--success)' }}>目标用户市场</div>
              <div className="hm-user-market"><Icon name="globe" size={15} color="var(--text-400)" />{u.market}</div>
            </div>
            <div className="hm-user-block">
              <div className="hm-scene-head">
                <div className="hm-sub-label" style={{ color: 'var(--success)', margin: 0 }}>典型用户场景</div>
                {sceneCount > 1 && (
                  <div className="hm-scene-nav">
                    <button type="button" className="hm-scene-arrow" aria-label="上一个场景" onClick={() => goScene(-1)}><Icon name="chevron-left" size={15} color="var(--text-500)" /></button>
                    <span className="hm-scene-count mono">{sceneIdx + 1}/{sceneCount}</span>
                    <button type="button" className="hm-scene-arrow" aria-label="下一个场景" onClick={() => goScene(1)}><Icon name="chevron-right" size={15} color="var(--text-500)" /></button>
                  </div>
                )}
              </div>
              <div className="hm-user-scene" key={sceneIdx}>{scenes[sceneIdx]}</div>
              {sceneCount > 1 && (
                <div className="hm-scene-dots">
                  {scenes.map((_, i) => (
                    <button type="button" key={i} className="hm-scene-dot" data-on={i === sceneIdx} aria-label={`场景 ${i + 1}`} onClick={() => setSceneIdx(i)} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- 模块三 · 核心价值 ----------
   作用：展示干系人价值。每张卡默认全部展开（实现价值 + 实现方式），不做折叠。 */
function ValueModule({ sectionRef }) {
  const V = HOME_VALUE;
  return (
    <section className="hm-sec" ref={sectionRef} id="sec-value">
      <ModuleHead idx="03" icon="gem" c="var(--success)" bg="var(--success-bg)" title="核心价值" en="CORE VALUE"
        count={V.items.length} />
      <div className="hm-value-list">
        {V.items.map(it => {
          return (
            <div className="hm-value-card" key={it.id}>
              <div className="hm-value-top">
                <span className="hm-value-who"><Icon name="user-round" size={14} color="var(--text-500)" />干系人：<b>{it.who}</b></span>
                <span className="hm-prio"><span className="hm-prio-k">优先级</span><span className="hm-prio-v">{it.priority}</span></span>
              </div>
              <div className="hm-value-body">
                <div className="hm-value-row">
                  <div className="hm-sub-label" style={{ color: 'var(--blue-primary)' }}>实现价值</div>
                  <div className="hm-value-text">{it.value}</div>
                </div>
                <div className="hm-value-row">
                  <div className="hm-sub-label" style={{ color: 'var(--success)' }}>实现方式</div>
                  <div className="hm-value-text">{it.method}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ---------- 中短期 / 阶段 / 周 共用的三个组件 ----------
   VersionPicker 版本选择器：variant='tabs' 为页签式；默认 'select' 为带时间周期的下拉。
     open 状态控制下拉菜单；选中后 onChange(id) 回传父级，父级据此联动下一级（季→月→周）。 */
function VersionPicker({ value, options, onChange, variant = 'select' }) {
  const [open, setOpen] = React.useState(false);
  const cur = options.find(o => o.id === value) || options[0] || {};
  if (variant === 'tabs') {
    return (
      <div className="hm-vtabs">
        {options.map(o => (
          <button key={o.id} className="hm-vtab" data-on={o.id === value} onClick={() => onChange(o.id)}>{o.big || o.id}</button>
        ))}
      </div>
    );
  }
  return (
    <div className="hm-vsel">
      <button className="hm-vsel-btn" onClick={() => setOpen(o => !o)}>
        <span className="hm-vsel-col">
          <span className="hm-vsel-num">v{cur.num || cur.id}<Icon name="chevron-down" size={14} color="var(--text-400)" /></span>
          <span className="hm-vsel-range mono">{cur.sub}</span>
        </span>
      </button>
      {open && (
        <div className="hm-vmenu" onMouseLeave={() => setOpen(false)}>
          <div className="hm-vmenu-h">切换版本 · 时间周期</div>
          {options.map(o => (
            <button key={o.id} className="hm-vitem" data-on={o.id === value} onClick={() => { onChange(o.id); setOpen(false); }}>
              <span className="hm-vitem-num">v{o.num || o.id}</span>
              <span className="hm-vitem-range mono">{o.sub}</span>
              {o.tag && <span className={`hm-vitem-tag${o.current ? ' cur' : ''}`}>{o.tag}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// StepBar 步骤条：展示「审核通过 → 执行中 → 验收」进度。state: done 已完成/cur 当前/todo 待办。
function StepBar({ items }) {
  if (!items || !items.length) return null;
  return (
    <div className="hm-steps">
      {items.map((s, i) => (
        <React.Fragment key={s.k}>
          <div className="hm-step" data-state={s.state}>
            <span className="hm-step-dot">{s.state === 'done' ? <Icon name="check" size={13} color="#fff" /> : (i + 1)}</span>
            <div className="hm-step-tt"><div className="hm-step-k">{s.k}</div><div className="hm-step-d mono">{s.date}</div></div>
          </div>
          {i < items.length - 1 && <span className="hm-step-line" data-done={items[i + 1].state !== 'todo'} />}
        </React.Fragment>
      ))}
    </div>
  );
}

// GoalRow 目标行：全站目标列表的统一行。显示状态药丸 + 标题 + 重要度 + 承接来源 + 进度，
// 整行可点（onClick 通常走 onOpen 开详情）。status='kapian' 时行高亮提醒。
function GoalRow({ status, title, imp, prog, worth, source, onClick }) {
  const st = status ? HOME_STATUS[status] : null;
  return (
    <button className="hm-goal-row" data-kapian={status === 'kapian'} onClick={onClick}>
      <span className="hm-goal-main">
        <span className="hm-goal-titlerow">
          {st && <span className="hm-statuspill" style={{ background: st.bg, color: st.c }}><Icon name={st.icon} size={11} color={st.c} className={st.spin ? 'spin' : ''} />{st.label}</span>}
          <span className="hm-goal-title">{title}</span>
        </span>
        <span className="hm-goal-sub">
          <ImpBadge v={imp} />
          {source && <span className="hm-source"><Icon name="corner-left-up" size={12} color="var(--text-400)" />承接{source.label}{source.ver && <VerChip>v{source.ver}</VerChip>}<span className="hm-source-t">{source.title}</span></span>}
          {worth && <span className="hm-worth">值得</span>}
        </span>
      </span>
      <span className="hm-goal-right"><ProgInline p={prog} /><Icon name="chevron-right" size={16} color="var(--text-400)" /></span>
    </button>
  );
}

/* ---------- 模块四 · 中短期目标 ----------
   作用：按 90 天周期大版本（v1.0/2.0/3.0）展示中短期目标（去季度化：立项日顺推 90 天）。
   关键交互：quarter 由父级 ProjectHome 持有（因为要联动下方阶段模块），
     切换周期时 onChangeQuarter 回传（变量名沿用 quarter，语义 = 90 天周期 id）；tab 状态态本地过滤（全部/执行中/卡点/通过验收/未验收）。
     list 里未显式给 status 的，按 prog 推导（≥100 已验收 / >0 执行中 / 否则编写中）。 */
/* ---------- 模块四（母项目版）· 中短期目标 · 规划型 ----------
   仅规划型母项目渲染：母项目的中短期目标【无版本概念】（6–12 月规划周期只复盘与推进），
   故不出版本选择器、不显示版本号；每条目标承接「理想化状态」。
   只读 + 内联展开（canon）：母项目主页「只读不操作」——本模块不承载任何拍板/确认动作；
     但每条目标可展开查看其「已拆解子项目」卡片（取代原独立「子项目」模块）：
       · 已立项子项目（chartered）→ 卡片可「下钻」进子工作台；
       · 备选池候选（pool，已入池分析中、未立项）→ 卡片只读、不可下钻；
       · 尚未拆解出子项目（total=0，候选还在介入工作台待确认）→ 该行不可点击。
   数据：window.MOTHER_MID（承接关系 + 五态状态）/ window.midDecomposed(midId)（已拆解子项目）。
   props：onDrill(child) — 由 App.drillToSub 注入 subPid，切到子工作台。
   ⚠后端契约：MOTHER_MID / midDecomposed 换为后端「母项目中短期目标 + 子项目聚合」接口。 */
function MotherMidModule({ onOpen, sectionRef, onDrill, onNavigate }) {
  const mids = window.MOTHER_MID || [];
  const DM = window.DOMAIN_META || {};
  const SP = window.StatusPill;
  const [openMid, setOpenMid] = React.useState(null); // 打开子项目抽屉的中短期目标 id
  React.useEffect(() => { refreshIcons(); });
  const cur = openMid ? mids.find(m => m.id === openMid) : null;
  const curDec = openMid ? ((window.midDecomposed && window.midDecomposed(openMid)) || { pending: [], pool: [], chartered: [], total: 0 }) : null;
  return (
    <section className="hm-sec" ref={sectionRef} id="sec-mid">
      <ModuleHead icon="flag" c="var(--blue-primary)" bg="var(--blue-tint)" title="中短期目标" />
      <div className="m9-midlist" style={{ marginTop: 4 }}>
        {mids.map((m, i) => {
          const dec = (window.midDecomposed && window.midDecomposed(m.id)) || { pending: [], pool: [], chartered: [], total: 0 };
          const hasSubs = dec.total > 0;
          return (
            <div className="m9-midrow" key={m.id} data-kapian={m.status === 'kapian'} data-clickable={hasSubs}
              role={hasSubs ? 'button' : undefined} tabIndex={hasSubs ? 0 : undefined}
              onClick={hasSubs ? () => setOpenMid(m.id) : undefined}
              onKeyDown={hasSubs ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpenMid(m.id); } } : undefined}>
              <span className="m9-midrow-idx mono">{String(i + 1).padStart(2, '0')}</span>
              <div className="m9-midrow-main">
                <div className="m9-midrow-title">{m.title}</div>
                <div className="m9-midrow-meta">
                  <span className="m9-midrow-up"><Icon name="corner-left-up" size={12} color="var(--text-400)" />承接理想化状态 · {m.up_ideal}</span>
                </div>
              </div>
              <div className="m9-midrow-side">
                {SP ? <SP status={m.status} /> : null}
                <div className="m9-midrow-prog">
                  <div className="m9-bar"><span className="m9-bar-fill" style={{ width: `${m.rollup}%`, background: progColor(m.rollup) }} /></div>
                  <span className="mono m9-midrow-pct" style={{ color: progColor(m.rollup) }}>{m.rollup}%</span>
                </div>
                {/* AI 已自动拆解：总数 + 「待确认 / 备选池」分态小签；整行可点开抽屉 */}
                <span className="m9-subcount">
                  <Icon name="git-fork" size={12} color="var(--text-400)" />已拆解 <b className="mono">{dec.total}</b> 子项目
                  {dec.pending.length > 0 && <span className="m9-subcount-pend"><span className="mono">{dec.pending.length}</span> 待确认</span>}
                  {dec.pool.length > 0 && <span className="m9-subcount-pool"><span className="mono">{dec.pool.length}</span> 备选池</span>}
                  <Icon name="chevron-right" size={14} color="var(--text-300)" />
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {/* 子项目抽屉：展示该中短期目标 AI 拆解出的子项目（待确认 / 备选池 / 已立项） */}
      <MidSubprojectsDrawer mid={cur} dec={curDec} onClose={() => setOpenMid(null)}
        onDrill={(c) => { setOpenMid(null); onDrill && onDrill(c); }}
        onGoConfirm={() => { setOpenMid(null); onNavigate && onNavigate('p-intervene'); }} />
    </section>
  );
}

/* ---------- 中短期目标 · 已拆解子项目抽屉 ----------
   props：mid / dec（{pending, pool, chartered, total} 来自 midDecomposed）/ onClose / onDrill(child) / onGoConfirm()。
   三态分组：待确认（AI 拆解、去介入工作台确认）/ 备选池（分析中、只读）/ 已立项（可下钻）。 */
function MidSubprojectsDrawer({ mid, dec, onClose, onDrill, onGoConfirm }) {
  const DM = window.DOMAIN_META || {};
  const [drilling, setDrilling] = React.useState(null);
  React.useEffect(() => { refreshIcons(); });
  React.useEffect(() => { if (!mid) setDrilling(null); }, [mid]);
  if (!mid) return <Drawer open={false} onClose={onClose} width={620} />;
  const d = dec || { pending: [], pool: [], chartered: [], total: 0 };
  const drill = (child) => { if (drilling) return; setDrilling(child.id); setTimeout(() => { onDrill && onDrill(child); }, 340); };
  return (
    <Drawer open={!!mid} onClose={onClose} width={620}
      icon={{ name: 'git-fork', color: 'var(--blue-primary)' }}
      title="AI 已拆解子项目"
      sub={mid.title}>
      <div className="msd-tally">
        <span className="msd-tally-item"><Icon name="sparkles" size={13} color="var(--ai)" />待确认 <span className="mono">{d.pending.length}</span></span>
        <span className="msd-tally-item"><Icon name="inbox" size={13} color="var(--ai)" />备选池 <span className="mono">{d.pool.length}</span></span>
        <span className="msd-tally-item"><Icon name="square-check-big" size={13} color="var(--blue-primary)" />已立项 <span className="mono">{d.chartered.length}</span></span>
        <span className="msd-tally-sum mono">共 {d.total}</span>
      </div>

      {d.pending.length > 0 && (
        <div className="msd-group">
          <div className="msd-group-head"><Icon name="sparkles" size={13} color="var(--ai)" />待确认·AI 刚拆解<span className="msd-group-rule" /></div>
          <div className="msd-pendhint"><Icon name="info" size={13} color="var(--text-400)" />这些是 AI 自动拆解出的候选，还需你在「介入工作台」逐条确认：拆对入备选池开始多维分析，拆错则删除并反馈。</div>
          <div className="msd-cards">
            {d.pending.map(c => {
              const dm = DM[c.domain] || {};
              return (
                <div className="m9-child" data-pending="true" key={c.id} style={{ '--dm-c': dm.c, '--dm-bd': dm.bd }}>
                  <span className="m9-child-rail" style={{ background: 'var(--ai)' }} />
                  <div className="m9-child-top">
                    <span className="m9-child-name">{c.name}</span>
                    <span className="m9-pendbadge"><Icon name="sparkles" size={11} color="var(--ai)" />待确认</span>
                  </div>
                  <div className="m9-child-meta">
                    {dm.label && <span className="ds10-domain" style={{ color: dm.c, background: dm.bg, borderColor: dm.bd }}><Icon name={dm.icon} size={10} color={dm.c} />{dm.label}</span>}
                    <span className="mono">{c.id}</span>
                  </div>
                  <div className="m9-child-gt"><Icon name="info" size={12} color="var(--text-400)" />{c.definition}</div>
                  {c.rationale && <div className="m9-child-why"><Icon name="sparkles" size={12} color="var(--ai)" /><span><b>AI 拆解理由·</b> {c.rationale}</span></div>}
                </div>
              );
            })}
          </div>
          <button type="button" className="msd-goconfirm" onClick={onGoConfirm}>
            <Icon name="arrow-up-right" size={14} color="var(--ai)" />去「介入工作台」确认这 {d.pending.length} 个候选
          </button>
        </div>
      )}

      {d.pool.length > 0 && (
        <div className="msd-group">
          <div className="msd-group-head"><Icon name="inbox" size={13} color="var(--ai)" />备选池·分析中（未立项）<span className="msd-group-rule" /></div>
          <div className="msd-cards">
            {d.pool.map(c => {
              const dm = DM[c.domain] || {};
              return (
                <div className="m9-child" data-pool="true" key={c.id} style={{ '--dm-c': dm.c, '--dm-bd': dm.bd }}>
                  <span className="m9-child-rail" style={{ background: 'var(--ai)' }} />
                  <div className="m9-child-top">
                    <span className="m9-child-name">{c.name}</span>
                    <span className="m9-poolbadge"><Icon name="inbox" size={11} color="var(--ai)" />备选池</span>
                  </div>
                  <div className="m9-child-meta">
                    {dm.label && <span className="ds10-domain" style={{ color: dm.c, background: dm.bg, borderColor: dm.bd }}><Icon name={dm.icon} size={10} color={dm.c} />{dm.label}</span>}
                    <span className="mono">{c.id}</span>
                  </div>
                  <div className="m9-child-gt"><Icon name="info" size={12} color="var(--text-400)" />{c.definition}</div>
                  {c.score != null && (
                    <div className="m9-child-prog">
                      <span className="t-micro">综合评分</span>
                      <div className="m9-bar"><span className="m9-bar-fill" style={{ width: `${c.score}%`, background: 'var(--ai)' }} /></div>
                      <span className="mono m9-child-pct">{c.score}<span className="m9-child-th">/{c.threshold}</span></span>
                    </div>
                  )}
                  <div className="m9-poolfoot"><Icon name="loader" size={12} color="var(--text-400)" />{c.stage} · 未立项，不可下钻</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {d.chartered.length > 0 && (
        <div className="msd-group">
          <div className="msd-group-head"><Icon name="square-check-big" size={13} color="var(--blue-primary)" />已立项·执行型子项目<span className="msd-group-rule" /></div>
          <div className="msd-cards">
            {d.chartered.map(c => {
              const dm = DM[c.domain] || {};
              const isDrill = drilling === c.id;
              return (
                <div className="m9-child" key={c.id} data-drill={isDrill} style={{ '--dm-c': dm.c, '--dm-bd': dm.bd }}>
                  <span className="m9-child-rail" style={{ background: dm.c }} />
                  <div className="m9-child-top">
                    <span className="m9-child-name">{c.name}</span>
                    <span className="ds10-cexec"><Icon name="square-check-big" size={11} color="var(--blue-primary)" />已立项</span>
                  </div>
                  <div className="m9-child-meta">
                    {dm.label && <span className="ds10-domain" style={{ color: dm.c, background: dm.bg, borderColor: dm.bd }}><Icon name={dm.icon} size={10} color={dm.c} />{dm.label}</span>}
                    <span className="mono">{c.id}</span><span className="m9-vertag mono">{c.version}</span>
                  </div>
                  <div className="m9-child-gt"><Icon name="target" size={12} color="var(--text-400)" />{c.gt}</div>
                  <div className="m9-child-prog">
                    <span className="t-micro">汇聚进度</span>
                    <div className="m9-bar"><span className="m9-bar-fill" style={{ width: `${c.prog}%`, background: dm.c }} /></div>
                    <span className="mono m9-child-pct">{c.prog}%</span>
                  </div>
                  <button type="button" className="m9-drill" disabled={isDrill} onClick={() => drill(c)}>
                    {isDrill ? <><Icon name="loader-2" size={15} color="#fff" className="spin" />切换中…</> : <>下钻到子项目<Icon name="arrow-right" size={15} color="#fff" /></>}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Drawer>
  );
}

function MidModule({ quarter, onChangeQuarter, onOpen, sectionRef, isMother, onDrill, onNavigate }) {
  if (isMother) return <MotherMidModule onOpen={onOpen} sectionRef={sectionRef} onDrill={onDrill} onNavigate={onNavigate} />;
  const [tab, setTab] = React.useState('全部');
  React.useEffect(() => { setTab('全部'); }, [quarter]);
  const qv = MID_VERSIONS.find(v => v.id === quarter) || MID_VERSIONS[0];
  const list = (HOME_MID.byVer[quarter] || []).map(it => ({ ...it, status: it.status || (it.prog >= 100 ? 'accepted' : it.prog > 0 ? 'run' : 'draft') }));
  const items = tab === '全部' ? list
    : tab === '执行中' ? list.filter(i => i.status === 'run')
    : tab === '卡点' ? list.filter(i => i.status === 'kapian')
    : tab === '通过验收' ? list.filter(i => i.status === 'accepted')
    : list.filter(i => i.status !== 'accepted');
  const cnt = (s) => list.filter(i => i.status === s).length;
  const tabs = [{ k: '全部', n: list.length }, { k: '通过验收', n: cnt('accepted') }, { k: '执行中', n: cnt('run') }, { k: '卡点', n: cnt('kapian') }, { k: '未验收', n: list.filter(i => i.status !== 'accepted').length }];
  const opts = MID_VERSIONS.map(v => ({ id: v.id, sub: `${v.cycle} · ${v.range}`, tag: v.tag, current: v.current }));
  return (
    <section className="hm-sec" ref={sectionRef} id="sec-mid">
      <ModuleHead icon="flag" c="var(--blue-primary)" bg="var(--blue-tint)" title="中短期目标"
        right={<VersionPicker value={quarter} options={opts} onChange={onChangeQuarter} />} />
      <StepBar items={qv.step} />
      <MiniTabs tabs={tabs} active={tab} onPick={setTab} />
      {items.length === 0 ? <div className="hm-empty">该版本下暂无中短期目标</div> : (
        <div className="hm-card-list">
          {items.map(it => (
            <GoalRow key={it.id} status={it.status} title={it.title} imp={it.imp} prog={it.prog}
              source={{ label: '理想化状态', title: it.up.title }}
              onClick={() => onOpen({
                level: 'mid', title: it.title, imp: it.imp, def: it.def, prog: it.prog,
                meta: [{ k: '时间周期', v: qv.range, mono: true }, { k: '版本', v: 'v' + quarter, mono: true }, { k: '负责人', v: it.owner }],
                // midId：供 GoalDetail 用 homeMidTasks(midId) 归集本周期目标向下拆解出的全部执行事务
                midId: it.id, up: it.up, down: it.down,
              })} />
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------- 模块五 · 阶段结项目标 ----------
   作用：按 30 天阶段版本展示阶段目标（去季度化：周期内顺推 30 天，与自然月无关）。
   month 由父级持有，随 quarter 联动（MONTHS_OF(quarter) 取该周期下的 30 天版本；变量名沿用 month）。
     每个阶段目标携 source = 「来源中短期版本」，详情里通过 up/down 与上下层互链。 */
function PhaseModule({ quarter, month, onChangeMonth, onOpen, sectionRef }) {
  const months = MONTHS_OF(quarter);
  const mv = MONTH_OF(month) || months[0] || {};
  const data = HOME_PHASE.byVer[month] || { statusTabs: [{ k: '全部', n: 0 }], items: [] };
  const [tab, setTab] = React.useState('全部');
  React.useEffect(() => { setTab('全部'); }, [month]);
  const items = tab === '全部' ? data.items
    : tab === '执行中' ? data.items.filter(i => i.status === 'run')
    : tab === '卡点' ? data.items.filter(i => i.status === 'kapian')
    : tab === '通过验收' ? data.items.filter(i => i.status === 'accepted')
    : data.items.filter(i => i.status !== 'accepted');
  const opts = months.map(m => ({ id: m.id, sub: `${m.label} · ${m.range}`, tag: m.cropped ? '立项裁剪' : '' }));
  return (
    <section className="hm-sec" ref={sectionRef} id="sec-phase">
      <ModuleHead icon="milestone" c="var(--info)" bg="var(--info-bg)" title="阶段结项目标"
        right={<VersionPicker value={month} options={opts} onChange={onChangeMonth} />} />
      <StepBar items={mv.step} />
      <MiniTabs tabs={data.statusTabs} active={tab} onPick={setTab} />
      {items.length === 0 ? <div className="hm-empty">该阶段版本下暂无目标</div> : (
        <div className="hm-card-list">
          {items.map(it => (
            <GoalRow key={it.id} status={it.status} title={it.title} imp={it.imp} prog={it.prog}
              source={{ label: '中短期', ver: it.source.ver, title: it.source.title }}
              onClick={() => onOpen({
                level: 'phase', title: it.title, imp: it.imp, def: it.title, prog: it.prog,
                meta: [{ k: '时间周期', v: mv.range, mono: true }, { k: '负责人', v: it.owner }, { k: '版本', v: 'v' + month, mono: true }],
                // phaseId：供 GoalDetail 用 homePhaseTasks(phaseId) 归集本阶段目标拆解出的全部执行事务
                phaseId: it.id, up: it.up, down: it.down, kapian: it.kapian, status: it.status,
              })} />
          ))}
        </div>
      )}
    </section>
  );
}

/* 模块六（周计划 → 周期观察）已删除：旧版执行事务 store（pages_exec_data.jsx / pages_exec.jsx）与其派生的
   「周期观察」模块属旧一版原型，与最新「执行事务池」（pages_claim.jsx · TP_* 8 态）同名冲突，已整体移除；
   项目主页不再设周层模块，事务层由「执行事务池」页承载。 */

Object.assign(window, { IdealModule, UsersModule, ValueModule, MidModule, MotherMidModule, PhaseModule, VersionPicker, StepBar, GoalRow, ImpBadge, VerChip, progColor });
