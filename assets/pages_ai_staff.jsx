/* ============================================================
   417 · Skill 维护工作台 — 列表页 + 顶层路由（pages_ai_staff.jsx）
   路由 id 仍为 `ai-staff`，组件仍名 AiStaffPage（app.jsx 同名引用，不改 app）。
   ------------------------------------------------------------
   原生移植自方案稿 417-skill-workbench/src/App.tsx，替换旧「AI 员工 · 能力库」。
   两页：① Skill 资产清单（本文件 SkwListPage）
        ② Skill 详情 + 演进（pages_ai_staff_detail.jsx 的 SkillDetailPage）
   本文件承载：术语横幅 / 真相源横幅 / 列表 + 顶层列表↔详情路由 + 可变 mock（发布/回滚）+ toast。
   共享组件（components.jsx）：Icon / Button / Card / Pill / Tag / EmptyState / Skel / Drawer / refreshIcons。
   数据：pages_ai_staff_data.jsx（SKW_* 经 window 取）。
   ============================================================ */

/* ============================================================
   顶部方案稿横幅
   ============================================================ */
/* 顶部方案稿横幅（SkwProtoBanner）已删除——评审：功能页不放提示/说明类内容；
   方案背景以注释存留：本页由「AI 员工」模块改造为 Skill 维护工作台（issue #417）。 */

/* 真相源横幅与术语切割提示已删除（评审：功能页不放提示/教学类内容，CLAUDE.md 产品语言规范）。 */

/* 状态药丸（复用 components.jsx 的 Pill；tone 取自 SKW_STATUS_META）。 */
function SkwStatusPill({ status }) {
  const m = window.SKW_STATUS_META[status] || { label: status, tone: 'neutral' };
  return <Pill tone={m.tone}>{m.label}</Pill>;
}

/* ============================================================
   PAGE 1 · Skill 资产清单
   ============================================================ */
function SkwListPage({ skills, onOpen }) {
  const [loading, setLoading] = React.useState(true);
  const [stage, setStage] = React.useState('all');
  const [q, setQ] = React.useState('');
  React.useEffect(() => { const t = setTimeout(() => setLoading(false), 360); return () => clearTimeout(t); }, []);
  React.useEffect(() => { refreshIcons(); });

  const STAGE_META = window.SKW_STAGE_META, STAGE_ORDER = window.SKW_STAGE_ORDER;

  const total = skills.length;
  const published = skills.filter(s => s.status === 'published').length;
  const calls30 = skills.reduce((a, s) => a + s.calls30, 0);
  const countOf = (k) => skills.filter(s => s.stage === k).length;

  // 过滤：环节 + 关键词
  const filtered = skills.filter(s =>
    (stage === 'all' || s.stage === stage) &&
    (q.trim() === '' || s.name.includes(q.trim()) || s.slug.includes(q.trim())),
  );
  // 按环节分组呈现
  const groups = STAGE_ORDER
    .map(k => ({ key: k, rows: filtered.filter(s => s.stage === k) }))
    .filter(g => g.rows.length > 0);

  return (
    <div className="content-inner page-fade">
      {/* 方案稿横幅已删除（评审） */}

      {/* 面包屑：管理工作台 › Skill 维护工作台 */}
      <Breadcrumb items={[{ label: '管理工作台' }, { label: 'Skill 维护工作台' }]} />

      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="puzzle" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">Skill 维护工作台</h1>
          </div>
        </div>
        <div className="page-head-right">
          <div className="skw-search">
            <Icon name="search" size={14} color="var(--text-400)" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="搜索 Skill 名 / slug" />
          </div>
        </div>
      </div>

      {/* 概览三数 */}
      <div className="as-stats">
        <div className="as-stat"><div className="as-stat-k">Skill 总数</div><div className="as-stat-v mono">{loading ? '—' : total}</div><div className="as-stat-s">平台全部方法论资产</div></div>
        <div className="as-stat"><div className="as-stat-k">已发布</div><div className="as-stat-v mono" style={{ color: 'var(--success)' }}>{loading ? '—' : published}</div><div className="as-stat-s">其余为草稿 / 停用</div></div>
        <div className="as-stat"><div className="as-stat-k">近 30 日被调用</div><div className="as-stat-v mono">{loading ? '—' : calls30.toLocaleString()}</div><div className="as-stat-s">各流水线节点调用合计</div></div>
      </div>

      {/* 环节筛选 */}
      <div className="as-filter">
        <button className="as-fbtn" data-on={stage === 'all'} onClick={() => setStage('all')}>
          <Icon name="layout-grid" size={14} color={stage === 'all' ? 'var(--blue-primary)' : 'var(--text-500)'} />全部<span className="as-fbtn-n mono">{total}</span>
        </button>
        {STAGE_ORDER.map(k => {
          const m = STAGE_META[k];
          return (
            <button key={k} className="as-fbtn" data-on={stage === k} style={{ '--fc': m.color, '--fbg': m.bg }} onClick={() => setStage(k)}>
              <Icon name={m.icon} size={14} color={stage === k ? m.color : 'var(--text-500)'} />{m.label}<span className="as-fbtn-n mono">{countOf(k)}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>{[0, 1, 2, 3].map(i => <Skel key={i} w="100%" h={62} />)}</div>
      ) : groups.length === 0 ? (
        <Card style={{ marginTop: 12 }}>
          <EmptyState glyph="search-x" title="没有匹配的 Skill"
            desc={q ? `没有名称或 slug 含「${q}」的 Skill，换个关键词或清空筛选。` : '该环节下暂无 Skill。'}
            action={<Button variant="secondary" size="sm" icon="rotate-ccw" onClick={() => { setQ(''); setStage('all'); }}>清空筛选</Button>} />
        </Card>
      ) : (
        <div className="skw-groups">
          {groups.map(g => {
            const m = STAGE_META[g.key];
            return (
              <section className="skw-group" key={g.key}>
                <div className="skw-group-head">
                  <span className="skw-group-badge" style={{ color: m.color, background: m.bg }}><Icon name={m.icon} size={13} color={m.color} />{m.label}</span>
                  <span className="skw-group-desc">{m.desc}</span>
                  <span className="skw-group-n mono">{g.rows.length}</span>
                </div>
                <div className="as-list">
                  {g.rows.map(s => (
                    <button className="as-row skw-row" key={s.id} onClick={() => onOpen(s.id)}>
                      <span className="as-row-avatar" style={{ background: m.bg }}><Icon name="puzzle" size={18} color={m.color} /></span>
                      <div className="as-row-id">
                        <div className="as-row-name">{s.name}<span className="skw-ver-tag mono">{s.curVer}</span></div>
                        <div className="as-row-role mono">{s.slug}</div>
                      </div>
                      <SkwStatusPill status={s.status} />
                      <span className="skw-evolve"><Icon name="git-commit-horizontal" size={12} color="var(--text-400)" />{s.evolvedAt}</span>
                      <div className="as-row-metrics">
                        <span className="as-m"><span className="v mono">{s.calls30.toLocaleString()}</span><span className="k">近30日调用</span></span>
                        <span className="as-m"><span className="v mono">{s.versions.length}</span><span className="k">版本</span></span>
                      </div>
                      <Icon name="chevron-right" size={16} color="var(--text-400)" />
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* 页尾语料说明已删除（评审）：语料沿用本仓真实 docs/skills/* 的 Skill 名与环节归类；
          版本/调用/演进时间为原型示意数据。 */}
    </div>
  );
}

/* ============================================================
   顶层：列表 ↔ 详情 路由 + 可变 mock 状态（发布/回滚原型切当前版指针）
   —— 组件名保持 AiStaffPage（app.jsx 路由 `ai-staff` 同名引用）
   ============================================================ */
function AiStaffPage({ onNavigate }) {
  const [skills, setSkills] = React.useState(() => window.skwCloneSkills());
  const [openId, setOpenId] = React.useState(null);
  const [toast, setToast] = React.useState(null);
  React.useEffect(() => { refreshIcons(); });

  const flashToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 2600); };

  // 发布新版：追加版本记录并切当前版指针
  const publish = (skillId, note, files) => {
    setSkills(prev => prev.map(s => {
      if (s.id !== skillId) return s;
      const nextNum = s.versions.length + 1;
      const nv = {
        ver: `v${nextNum}`, at: new Date().toISOString().slice(0, 16).replace('T', ' '),
        by: '你（当前登录 · 授权成员）', source: 'ai_confirmed', current: true, note, files,
      };
      const versions = [nv].concat(s.versions.map(v => Object.assign({}, v, { current: false })));
      return Object.assign({}, s, { curVer: nv.ver, versions, evolvedAt: nv.at.slice(0, 10) });
    }));
  };

  // 回滚：以目标版本内容生成一条来源=回滚的新当前版
  const rollback = (skillId, ver) => {
    setSkills(prev => prev.map(s => {
      if (s.id !== skillId) return s;
      const target = s.versions.find(v => v.ver === ver);
      if (!target) return s;
      const nextNum = s.versions.length + 1;
      const nv = {
        ver: `v${nextNum}`, at: new Date().toISOString().slice(0, 16).replace('T', ' '),
        by: '你（当前登录 · 授权成员）', source: 'rollback', current: true,
        note: `回滚到 ${ver}：${target.note}`, files: JSON.parse(JSON.stringify(target.files)),
      };
      const versions = [nv].concat(s.versions.map(v => Object.assign({}, v, { current: false })));
      return Object.assign({}, s, { curVer: nv.ver, versions, evolvedAt: nv.at.slice(0, 10) });
    }));
    flashToast(`已回滚到 ${ver} 内容并置为当前版 · 秒级生效`);
  };

  const openSkill = openId ? skills.find(s => s.id === openId) : null;

  // 详情页由 pages_ai_staff_detail.jsx 提供（window.SkillDetailPage）——沿用旧原型「同页内切换」模式。
  if (openSkill && window.SkwDetailPage) {
    return (
      <>
        <window.SkwDetailPage
          skill={openSkill}
          onBack={() => setOpenId(null)}
          onPublish={(id, note, files) => { publish(id, note, files); flashToast('已发布新版并置为当前版 · 下一节点即生效'); }}
          onRollback={rollback}
          onNavigate={onNavigate}
        />
        {toast && (
          <div className="skw-toast"><Icon name="circle-check-big" size={15} color="var(--success)" />{toast}</div>
        )}
      </>
    );
  }

  return (
    <>
      <SkwListPage skills={skills} onOpen={setOpenId} />
      {toast && (
        <div className="skw-toast"><Icon name="circle-check-big" size={15} color="var(--success)" />{toast}</div>
      )}
    </>
  );
}

/* 导出到 window，供 app.jsx 路由 `ai-staff` 引用（同名替换旧 AiStaffPage）。 */
Object.assign(window, { AiStaffPage, SkwListPage, SkwStatusPill });
