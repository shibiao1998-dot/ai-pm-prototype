/* ============================================================
   总入口 Portal — pages_portal.jsx
   ------------------------------------------------------------
   作用：平台落地页（mode='portal' 时全屏渲染）。两大入口在此分流：
         ① 中央搜索框：模糊匹配项目名/ID → onEnterProject 进入该项目专属工作区
         ② 右上角按钮：onEnterWorkbench 进入管理工作台
   数据来源：PROJECTS / HEALTH 定义在 pages_projects.jsx（mock）。
   ============================================================ */

/* portalMatch — 项目搜索的匹配算法。
   作用：判断项目 p 是否命中查询 q。三种命中方式（任一即可）：
     ① ID 包含查询  ② 名称包含查询  ③ 名称「子序列」模糊匹配（逐字顺序出现即可，不要求连续）。
     空查询返回 true（不过滤）。 */
function portalMatch(q, p) {
  const query = q.trim().toLowerCase();
  if (!query) return true;
  const id = p.pid.toLowerCase();
  if (id.includes(query)) return true;
  const name = p.name.toLowerCase();
  if (name.includes(query)) return true;
  let i = 0;
  for (const ch of name) { if (ch === query[i]) i++; if (i === query.length) return true; }
  return false;
}

/* 账户权限：是否有「管理工作台」访问权。
   有权限 → hover 账户头像弹出下拉，含「管理工作台」入口；
   无权限 → hover 仅显示账户信息，不出现管理工作台项。
   （演示用常量；真实场景由后端按角色下发。改为 false 可预览无权限态。） */
const HAS_WORKBENCH_ACCESS = true;
const ACCOUNT = { name: '管理员', role: HAS_WORKBENCH_ACCESS ? '组合管理者 · 全域' : '项目成员 · 只读', initial: '管' };

function Portal({ onEnterProject, onEnterWorkbench, onEnterStrategy, onOpenReleases }) {
  const [q, setQ] = React.useState('');               // 搜索词
  const [focused, setFocused] = React.useState(false); // 输入框是否聚焦（控制结果浮层显示）
  const [active, setActive] = React.useState(0);       // 键盘上下选中的结果下标
  const [relOpen, setRelOpen] = React.useState(false); // 发布履历弹窗开关
  const [acctOpen, setAcctOpen] = React.useState(false); // 账户下拉开关（hover 控制）
  const acctHideTimer = React.useRef(null);            // hover 离开延迟收起，避免移动到下拉时闪烁
  const inputRef = React.useRef(null);

  const openAcct = () => { clearTimeout(acctHideTimer.current); setAcctOpen(true); };
  const closeAcct = () => { acctHideTimer.current = setTimeout(() => setAcctOpen(false), 120); };

  React.useEffect(() => { refreshIcons(); });

  // 全局 ⌘K / Ctrl+K 聚焦搜索框
  React.useEffect(() => {
    const h = (e) => {
      // e.key 可能为 undefined（合成键盘事件）——兜底为空串，避免 toLowerCase 崩溃
      if ((e.metaKey || e.ctrlKey) && (e.key || '').toLowerCase() === 'k') { e.preventDefault(); inputRef.current && inputRef.current.focus(); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  // 过滤 + 限最多 8 条。q 变化名重算。
  const results = React.useMemo(() => PROJECTS.filter(p => portalMatch(q, p)).slice(0, 8), [q]);
  React.useEffect(() => { setActive(0); }, [q]);      // 换词时选中回首位
  const showResults = focused && q.trim().length > 0; // 仅「聚焦 + 有输入」时才显示结果浮层

  const recent = PROJECTS.slice(0, 6);                // 「最近访问」区（mock：取前 6 个）
  const kapianTotal = PROJECTS.reduce((s, p) => s + p.kapian, 0);

  // 键盘导航：↑↓ 移动选中、Enter 进入选中项目、Esc 清空并失焦。
  const onKeyDown = (e) => {
    if (!showResults) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (results[active]) onEnterProject(results[active]); }
    else if (e.key === 'Escape') { setQ(''); inputRef.current && inputRef.current.blur(); }
  };

  return (
    <div className="portal">
      <header className="portal-top">
        <div className="portal-brand">
          <span className="brand-mark"><Icon name="orbit" size={19} color="#fff" /></span>
          <span className="portal-brand-name">AI 项目官网</span>
        </div>
        <div className="portal-top-right">
          <button className="portal-rl-btn" onClick={() => setRelOpen(true)} title="查看发布履历 · 产品更新">
            <Icon name="rocket" size={16} color="var(--blue-primary)" />
            <span>发布履历</span>
          </button>
          <div
            className="portal-acct"
            onMouseEnter={openAcct}
            onMouseLeave={closeAcct}
          >
            <button
              className={`portal-avatar${acctOpen ? ' open' : ''}`}
              title="账户"
              aria-haspopup="menu"
              aria-expanded={acctOpen}
              onClick={() => setAcctOpen(o => !o)}
            >{ACCOUNT.initial}<NotifDot /></button>

            {acctOpen && (
              <div className="portal-acct-menu" role="menu">
                <div className="portal-acct-head">
                  <span className="portal-acct-ava">{ACCOUNT.initial}</span>
                  <span className="portal-acct-id">
                    <span className="portal-acct-name">{ACCOUNT.name}</span>
                  </span>
                </div>
                <AcctMessages />
                {HAS_WORKBENCH_ACCESS && (
                  <div className="portal-acct-group">
                    <button
                      className="portal-acct-item primary"
                      role="menuitem"
                      onClick={() => { setAcctOpen(false); onEnterWorkbench(); }}
                    >
                      <Icon name="layout-dashboard" size={16} color="var(--blue-primary)" />
                      <span className="portal-acct-item-main">
                        <span className="portal-acct-item-t">管理工作台</span>
                      </span>
                      <Icon name="arrow-right" size={15} color="var(--text-400)" />
                    </button>
                    {/* 战略工作台直达入口（与管理工作台同闸）：反向对齐仓库 Portal onEnterStrategy。 */}
                    {onEnterStrategy && (
                      <button
                        className="portal-acct-item primary"
                        role="menuitem"
                        onClick={() => { setAcctOpen(false); onEnterStrategy(); }}
                      >
                        <Icon name="compass" size={16} color="var(--blue-primary)" />
                        <span className="portal-acct-item-main">
                          <span className="portal-acct-item-t">战略工作台</span>
                        </span>
                        <Icon name="arrow-right" size={15} color="var(--text-400)" />
                      </button>
                    )}
                  </div>
                )}
                <div className="portal-acct-group">
                  <button className="portal-acct-item" role="menuitem" title="退出登录（演示）">
                    <Icon name="log-out" size={15} color="var(--text-500)" />
                    <span className="portal-acct-item-t">退出登录</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="portal-main">
        <div className="portal-hero">
          <span className="portal-eyebrow"><Icon name="orbit" size={13} color="var(--blue-primary)" />AI 原生项目管理平台</span>
          <h1 className="portal-title">进入你的工作区</h1>
        </div>

        <div className="portal-search-wrap">
          <div className={`portal-search${focused ? ' focused' : ''}`} onClick={() => inputRef.current && inputRef.current.focus()}>
            <Icon name="search" size={20} color={focused ? 'var(--blue-primary)' : 'var(--text-400)'} />
            {/* onBlur 延迟 140ms 再隐藏结果：避免点击结果项时浮层先消失、导致 onClick 丢失 */}
            <input
              ref={inputRef}
              value={q}
              onChange={e => setQ(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 140)}
              onKeyDown={onKeyDown}
              placeholder="搜索项目名称或项目 ID，进入专属工作区…"
            />
            {q ? (
              <button className="portal-search-clear" onClick={() => { setQ(''); inputRef.current && inputRef.current.focus(); }} title="清除">
                <Icon name="x" size={18} color="var(--text-400)" />
              </button>
            ) : (
              <span className="portal-search-kbd"><Icon name="corner-down-left" size={13} color="var(--text-500)" />Enter</span>
            )}
          </div>

          {showResults && (
            <div className="portal-results">
              <div className="portal-results-head">
                <span className="t-label-caps">项目 · 模糊匹配</span>
                <span className="t-micro" style={{ color: 'var(--text-400)' }}>{results.length} 个结果</span>
              </div>
              {results.length === 0 ? (
                <div className="portal-empty">没有匹配的项目，换个名称或项目 ID 试试。</div>
              ) : (
                <div className="portal-results-list">
                  {results.map((p, i) => (
                    <button
                      key={p.pid}
                      className="portal-res"
                      data-active={i === active}
                      onMouseEnter={() => setActive(i)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onEnterProject(p)}
                    >
                      <span className="portal-res-ico"><Icon name="box" size={18} color="var(--blue-primary)" /></span>
                      <span className="portal-res-main">
                        <span className="portal-res-name">{p.name}</span>
                        <span className="portal-res-sub">
                          <span className="portal-res-id">{p.pid}</span>
                          <span>·</span>
                          <span>{((window.teamLead && teamLead(p.portfolio)) || { name: p.owner }).name} · 负责人</span>
                        </span>
                      </span>
                      <Pill tone={HEALTH[p.health].tone}>{p.health}</Pill>
                      <span className="portal-res-enter">进入<Icon name="corner-down-left" size={13} color="var(--blue-primary)" /></span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <section className="portal-recent">
          <div className="portal-recent-head">
            <span className="portal-recent-title">最近访问</span>
          </div>
          <div className="portal-grid">
            {recent.map(p => (
              <button key={p.pid} className="portal-card" onClick={() => onEnterProject(p)}>
                <div className="portal-card-top">
                  <div style={{ minWidth: 0 }}>
                    <div className="portal-card-name">{p.name}</div>
                    <div className="portal-card-id">{p.pid}</div>
                  </div>
                  <Ring value={p.progress} size={44} stroke={5} color={p.progress >= 80 ? 'var(--success)' : p.progress >= 50 ? 'var(--blue-primary)' : 'var(--warning)'} />
                </div>
                <div className="portal-card-meta">
                  <Pill tone={HEALTH[p.health].tone}>{p.health}</Pill>
                  <span className="portal-card-mode"><Icon name="crown" size={13} color="#7C3AED" />{((window.teamLead && teamLead(p.portfolio)) || { name: p.owner }).name} · 负责人</span>
                </div>
                <div className="portal-card-foot">
                  <span className="portal-card-owner"><span className="portal-card-ava">{p.owner[0]}</span>{p.owner}</span>
                  <span className="t-caption mono" style={{ color: p.kapian > 0 ? 'var(--danger)' : 'var(--text-400)', fontWeight: 600 }}>
                    {p.kapian > 0 ? `${p.kapian} 卡点` : '无卡点'}
                  </span>
                </div>
              </button>
            ))}
          </div>

        </section>
      </main>

      <ReleaseChangelogModal open={relOpen} onClose={() => setRelOpen(false)} />
    </div>
  );
}

Object.assign(window, { Portal });
