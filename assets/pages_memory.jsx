/* ============================================================
   DS-02 · 页面 p-memory · 项目记忆库（第二大脑 · 全生命周期）
   ------------------------------------------------------------
   定位：项目专属记忆 = ①运行记录（全生命周期运行动作流水，系统/AI 自动写入、只读）
                      + ②笔记（进度记录 / 复盘 / 随手记，人与 AI 共写、可编辑）。
   数据来源：assets/pages_memory_data.jsx（模型 / 枚举 / mock / 选择器全部来自数据文件，
            本文件只消费，不写死业务数据）。
   页面契约：
     · 上游 = 子项目工作台 NAV 入口（p-memory，与 p-home/p-tree 平级）；
       运行记录由各运行环节自动写入（立项审批 / 拆解 / 验收 / 卡点 / 成本审批 / 复盘…）。
     · 下游 = 目标树节点（p-tree 溯源）/ 平台知识库（knowledge，复盘与结项经验沉淀的去处）/
       记忆笔记（运行记录可跳转其写入的笔记）。
     · 职责边界：「结项」不是记忆库的笔记分类——结项纪要与可复用经验统一沉淀在
       平台知识库（管理工作台）；记忆库只保留「结项动作发生过」的运行记录，互不重复。
     · 不变量：运行记录 append-only 只读；笔记视觉上是「连续 markdown 笔记体」，
       不得套用目标树连线 / 验收评级徽章 / 进度条那套数据看板样式。
   ============================================================ */

/* 数据全部来自 assets/pages_memory_data.jsx（先于本文件加载，顶层声明全局可见）：
   MEM_CATS / MEM_CAT_MAP / RUN_STAGES / RUN_STAGE_MAP / RUN_ACTORS /
   PROJECT_MEMORY / PROJECT_RUNLOG 及选择器 memFilterByCat 等 —— 本文件只消费，不定义业务数据 */

/* ---------- 工具：从 markdown 取标题 / 摘要 / 相对时间 ---------- */
function memTitleOf(md) {
  const first = (md || '').split('\n').map(l => l.trim()).find(Boolean);
  if (!first) return '未命名笔记';
  return first.replace(/^#+\s*/, '').replace(/\*\*/g, '').replace(/`/g, '') || '未命名笔记';
}
function memSummaryOf(md) {
  const lines = (md || '').split('\n').map(l => l.trim());
  const firstIdx = lines.findIndex(Boolean);
  const body = lines.slice(firstIdx + 1)
    .filter(l => l && !/^#{1,3}\s/.test(l) && !/^```/.test(l))
    .map(l => l.replace(/^[>\-*]\s?/, '').replace(/^\d+\.\s/, '').replace(/\*\*/g, '').replace(/`/g, ''));
  return body.join(' ').slice(0, 110) || '（空笔记）';
}
function memRelTime(ts) {
  const d = new Date(ts), now = new Date('2026-06-08T10:00');
  const mins = Math.round((now - d) / 60000);
  if (mins < 1) return '刚刚';
  if (mins < 60) return mins + ' 分钟前';
  const h = Math.round(mins / 60);
  if (h < 24) return h + ' 小时前';
  const days = Math.round(h / 24);
  if (days < 30) return days + ' 天前';
  return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
}

/* ============================================================
   轻量 Markdown 渲染器（笔记体专用）
   ------------------------------------------------------------
   支持：# / ## / ### 标题、有序 / 无序列表、> 引用块、``` 代码块、
        **加粗**、`行内代码`。刻意保持「连续文档流」而非卡片化。
   ============================================================ */
function memInline(text) {
  const re = /(\*\*([^*]+)\*\*|`([^`]+)`)/g;
  const nodes = []; let last = 0, m, key = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    if (m[2] != null) nodes.push(<strong key={key++}>{m[2]}</strong>);
    else if (m[3] != null) nodes.push(<code key={key++} className="mem-icode">{m[3]}</code>);
    last = m.index + m[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}
function MemMarkdown({ md }) {
  const lines = (md || '').split('\n');
  const blocks = []; let i = 0, key = 0;
  const isSpecial = l => /^(#{1,3}\s|>\s?|\s*[-*]\s|\s*\d+\.\s|```)/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) {                                   // 代码块
      const code = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
      i++;
      blocks.push(<pre key={key++} className="mem-pre"><code>{code.join('\n')}</code></pre>);
      continue;
    }
    if (/^#{1,3}\s/.test(line)) {                              // 标题
      const lvl = line.match(/^#+/)[0].length;
      const txt = line.replace(/^#+\s/, '');
      const tag = lvl === 1 ? 'h2' : lvl === 2 ? 'h3' : 'h4';
      blocks.push(React.createElement(tag, { key: key++, className: 'mem-h mem-h' + lvl }, memInline(txt)));
      i++; continue;
    }
    if (/^>\s?/.test(line)) {                                  // 引用块
      const q = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { q.push(lines[i].replace(/^>\s?/, '')); i++; }
      blocks.push(<blockquote key={key++} className="mem-quote">{q.map((t, j) => <p key={j}>{memInline(t)}</p>)}</blockquote>);
      continue;
    }
    if (/^\s*[-*]\s/.test(line)) {                             // 无序列表
      const items = [];
      while (i < lines.length && /^\s*[-*]\s/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*]\s/, '')); i++; }
      blocks.push(<ul key={key++} className="mem-ul">{items.map((t, j) => <li key={j}>{memInline(t)}</li>)}</ul>);
      continue;
    }
    if (/^\s*\d+\.\s/.test(line)) {                            // 有序列表
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+\.\s/, '')); i++; }
      blocks.push(<ol key={key++} className="mem-ol">{items.map((t, j) => <li key={j}>{memInline(t)}</li>)}</ol>);
      continue;
    }
    if (line.trim() === '') { i++; continue; }
    const para = [line]; i++;                                  // 段落（合并连续行）
    while (i < lines.length && lines[i].trim() !== '' && !isSpecial(lines[i])) { para.push(lines[i]); i++; }
    blocks.push(<p key={key++} className="mem-p">{memInline(para.join(' '))}</p>);
  }
  return <div className="mem-doc">{blocks}</div>;
}

/* ---------- 作者 / 发起方 chip（笔记列表、阅读头、运行记录共用） ----------
   ai-node → 青色「AI · 节点名」；human → 蓝色「人工」；system → 灰色「系统」。 */
function MemSourceChip({ note, size = 'sm' }) {
  const ai = note.author === 'ai-node';
  return (
    <span className={`mem-chip ${ai ? 'is-ai' : 'is-human'} ${size === 'lg' ? 'lg' : ''}`}>
      <Icon name={ai ? 'sparkles' : 'user-round'} size={size === 'lg' ? 13 : 11} color={ai ? 'var(--ai)' : 'var(--blue-primary)'} />
      {ai ? `AI · ${note.author_node}` : '人工'}
    </span>
  );
}
/* 运行记录发起方 chip：system / ai-node / human 三态（元数据来自 RUN_ACTORS 枚举）。 */
function MemActorChip({ record }) {
  const meta = RUN_ACTORS[record.actor] || RUN_ACTORS.system;
  const label = record.actor === 'ai-node' ? `AI · ${record.actor_name}`
    : record.actor === 'human' ? `人工 · ${record.actor_name}` : meta.label;
  return (
    <span className={`mem-chip ${meta.cls}`}>
      <Icon name={meta.icon} size={11} color="currentColor" />{label}
    </span>
  );
}

/* ============================================================
   项目记忆视图 · MemDistilled（AI 主动沉淀的可加载上下文 · 价值层）
   ------------------------------------------------------------
   作用：整宽呈现 AI 从运行记录 / 笔记中提炼的记忆条目。每条 =
        一句可注入 AI 上下文的提炼 + 来源溯源 + 反哺证据（被哪些环节加载、最近一次用途）。
   输入：items 记忆数组 / onOpenNote 跳笔记 / onOpenRun 跳运行记录 /
        onCorrect(id,fb) 人工修正→AI 重沉淀 / onToggle(id) 停用恢复。
   交互：
     · 按记忆类型过滤（事实与口径 / 约束与依赖 / 决策与偏好 / 教训与方法）；
     · 点卡片展开：来源条目（点击跳转到原始运行记录 / 笔记）+ 反哺明细 + 修正 / 停用；
     · 修正 = 写一句意见提交 → 状态转 revising（AI 重沉淀中）；停用 = 不再加载进 AI 上下文。
   ============================================================ */
function MemDistilled({ items, onOpenNote, onOpenRun, onCorrect, onToggle }) {
  const [kind, setKind] = React.useState('all');           // 类型过滤（'all' | MEM_KINDS.id）
  const [openId, setOpenId] = React.useState(null);        // 展开详情的卡片
  const [fixId, setFixId] = React.useState(null);          // 正在填写修正意见的卡片
  const [fixText, setFixText] = React.useState('');
  const counts = React.useMemo(() => distCountByKind(items), [items]);
  const listed = React.useMemo(() => distFilterByKind(items, kind), [items, kind]);
  const activeN = items.filter(d => d.status === 'active').length;
  /* 最近一次沉淀时间（头部状态，从数据派生） */
  const lastAt = items.reduce((m, d) => (d.distilled_at > m ? d.distilled_at : m), '');

  /* 来源 chip 文案：运行记录用 action，笔记用标题（复用原始数据，不另造平行文案）。 */
  const srcLabel = (s) => {
    if (s.type === 'run') { const r = PROJECT_RUNLOG.find(x => x.id === s.id); return r ? r.action : s.id; }
    const n = PROJECT_MEMORY.find(x => x.id === s.id); return n ? memTitleOf(n.body_markdown) : s.id;
  };
  const submitFix = (d) => { if (!fixText.trim()) return; onCorrect(d.id, fixText.trim()); setFixId(null); setFixText(''); };

  return (
    <section className="mem-runlog">
      <header className="mem-list-head">
        <div className="mem-list-head-l">
          <span className="mem-list-cat">项目记忆</span>
          <span className="mem-list-count">{activeN} 条生效中 · AI 执行本项目事务时自动加载</span>
        </div>
        <span className="mem-runlog-auto"><Icon name="sparkles" size={13} color="var(--ai)" />AI 主动沉淀 · 最近 {lastAt.replace('T', ' ')}</span>
      </header>

      {/* 类型过滤 chips */}
      <div className="mem-runlog-filters">
        <button className="mem-stage-chip" data-on={kind === 'all'} onClick={() => setKind('all')}>
          全部<span className="mono">{items.length}</span>
        </button>
        {MEM_KINDS.map(k => (
          <button key={k.id} className="mem-stage-chip" data-on={kind === k.id} onClick={() => setKind(k.id)}>
            <Icon name={k.icon} size={13} color={kind === k.id ? k.c : 'var(--text-400)'} />
            {k.label}<span className="mono">{counts[k.id] || 0}</span>
          </button>
        ))}
      </div>

      <div className="mem-runlog-scroll is-dist">
        <div className="mem-dist-list">
          {listed.map(d => {
            const km = MEM_KIND_MAP[d.kind];
            const open = openId === d.id;
            return (
              <div className="mem-dist" key={d.id} data-paused={d.status === 'paused'}>
                <button className="mem-dist-main" onClick={() => setOpenId(open ? null : d.id)}>
                  <div className="mem-dist-top">
                    <span className="mem-dist-kind" style={{ color: km.c, background: km.bg }}>
                      <Icon name={km.icon} size={12} color={km.c} />{km.label}
                    </span>
                    {d.status === 'revising' && <span className="mem-dist-state is-rev"><Icon name="rotate-ccw" size={11} color="var(--ai)" />修正已记录 · AI 重沉淀中</span>}
                    {d.status === 'paused' && <span className="mem-dist-state is-off"><Icon name="pause" size={11} color="var(--text-400)" />已停用 · 不再加载</span>}
                    <span className="mem-dist-load mono">近 30 天被加载 {d.usage.total30} 次</span>
                  </div>
                  <div className="mem-dist-stmt">{d.statement}</div>
                  <div className="mem-dist-foot">
                    <span className="mem-chip is-ai"><Icon name="sparkles" size={11} color="var(--ai)" />AI · {d.distilled_by}</span>
                    <span className="mem-dist-at mono">{d.distilled_at.replace('T', ' ')} 沉淀</span>
                    <span className="mem-dist-scenes">
                      {d.usage.byScene.map(s => <span key={s.scene} className="mem-dist-scene">{s.scene} ×{s.hits}</span>)}
                    </span>
                    <Icon name={open ? 'chevron-up' : 'chevron-down'} size={15} color="var(--text-400)" />
                  </div>
                </button>

                {open && (
                  <div className="mem-dist-detail">
                    <div className="mem-dist-sec-label">适用说明</div>
                    <div className="mem-dist-use">{d.detail}</div>

                    <div className="mem-dist-sec-label">提炼来源 · 可溯源</div>
                    <div className="mem-run-links">
                      {d.sources.map((s, i) => (
                        <button key={i} className="mem-run-link" onClick={() => s.type === 'run' ? onOpenRun(s.id) : onOpenNote(s.id)}
                          title={s.type === 'run' ? '查看原始运行记录' : '查看原始笔记'}>
                          <Icon name={s.type === 'run' ? 'history' : 'notebook-pen'} size={12} color="var(--blue-primary)" />
                          <span className="mem-run-link-t">{srcLabel(s)}</span>
                        </button>
                      ))}
                    </div>

                    <div className="mem-dist-sec-label">最近一次被加载</div>
                    <div className="mem-dist-last">
                      <span className="mono">{d.usage.last.when}</span> · {d.usage.last.who} · {d.usage.last.what}
                    </div>

                    {fixId === d.id ? (
                      <div className="mem-dist-fix">
                        <textarea className="mem-dist-fix-ta" rows={2} autoFocus value={fixText}
                          placeholder="哪里不准？写一句，AI 会据此重新沉淀这条记忆。"
                          onChange={e => setFixText(e.target.value)} />
                        <div className="mem-dist-acts">
                          <button className="mem-new" disabled={!fixText.trim()} onClick={() => submitFix(d)}>
                            <Icon name="corner-up-left" size={13} color="#fff" />提交修正
                          </button>
                          <button className="mem-dist-ghost" onClick={() => { setFixId(null); setFixText(''); }}>取消</button>
                        </div>
                      </div>
                    ) : (
                      <div className="mem-dist-acts">
                        {d.status !== 'revising' && (
                          <button className="mem-dist-ghost" onClick={() => { setFixId(d.id); setFixText(''); }}>
                            <Icon name="pencil-line" size={13} color="var(--text-600)" />修正
                          </button>
                        )}
                        <button className="mem-dist-ghost" onClick={() => onToggle(d.id)}>
                          <Icon name={d.status === 'paused' ? 'play' : 'pause'} size={13} color="var(--text-600)" />
                          {d.status === 'paused' ? '恢复加载' : '停用'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   运行记录视图 · MemRunlog（全生命周期流水 · 只读时间线）
   ------------------------------------------------------------
   作用：替代中栏+右栏，整宽呈现项目从立项到当前的全部运行动作。
   输入：records 运行记录数组 / onNavigate 路由跳转 / onOpenNote 跳转关联笔记。
   交互：
     · 顶部按生命周期阶段过滤（全部 / 立项与规划 / 执行推进 / 验收与复盘 / 收尾归档）；
     · 每条记录可溯源：图节点 → p-tree；写入的笔记 → 切到对应笔记分类并选中；
       已沉淀知识 → 平台知识库（knowledge）；
     · 收尾阶段为空时给出空态说明（结项动作未发生 + 结项经验的去处），不另造内容；
     · focusId：从项目记忆溯源跳入时高亮并滚动定位到对应记录（手动设 scrollTop，不用 scrollIntoView）。
   ============================================================ */
function MemRunlog({ records, onNavigate, onOpenNote, focusId }) {
  const [stage, setStage] = React.useState('all');           // 阶段过滤（'all' | RUN_STAGES.id）
  const counts = React.useMemo(() => runCountByStage(records), [records]);
  const listed = React.useMemo(() => runFilterByStage(records, stage), [records, stage]);
  const scrollRef = React.useRef(null);
  const rowRefs = React.useRef({});

  /* 溯源定位：focusId 变化时把对应记录滚进可视区（容器 scrollTop 手动计算）。 */
  React.useEffect(() => {
    if (!focusId) return;
    const c = scrollRef.current, el = rowRefs.current[focusId];
    if (!c || !el) return;
    const cb = c.getBoundingClientRect(), eb = el.getBoundingClientRect();
    c.scrollTop = c.scrollTop + (eb.top - cb.top) - 60;
  }, [focusId, listed]);

  /* 图节点跳转标签：复用 NODE_MAP 反查真实节点标题（缺失时退回节点 id）。 */
  const nodeLabel = (id) => {
    const n = (window.NODE_MAP || {})[id];
    return n ? n.title : id;
  };

  return (
    <section className="mem-runlog">
      <header className="mem-list-head">
        <div className="mem-list-head-l">
          <span className="mem-list-cat">运行记录</span>
          <span className="mem-list-count">{listed.length} 条 · 项目全生命周期</span>
        </div>
        <span className="mem-runlog-auto"><Icon name="cog" size={13} color="var(--text-400)" />运行时自动写入 · 只读</span>
      </header>

      {/* 阶段过滤 chips */}
      <div className="mem-runlog-filters">
        <button className="mem-stage-chip" data-on={stage === 'all'} onClick={() => setStage('all')}>
          全部<span className="mono">{records.length}</span>
        </button>
        {RUN_STAGES.map(s => (
          <button key={s.id} className="mem-stage-chip" data-on={stage === s.id} onClick={() => setStage(s.id)}>
            <Icon name={s.icon} size={13} color={stage === s.id ? s.c : 'var(--text-400)'} />
            {s.label}<span className="mono">{counts[s.id] || 0}</span>
          </button>
        ))}
      </div>

      <div className="mem-runlog-scroll" ref={scrollRef}>
        {listed.length === 0 ? (
          <div className="mem-runlog-empty">
            <Icon name="package-check" size={34} color="var(--blue-border)" />
            <div className="mem-runlog-empty-t">项目尚未进入收尾，还没有这个阶段的运行动作</div>
            <div className="mem-runlog-empty-s">结项审批、归档等动作发生后会自动记录在这里；可复用的结项经验统一沉淀在平台知识库。</div>
            <button className="mem-new ghost" onClick={() => onNavigate && onNavigate('knowledge')}>
              <Icon name="library" size={14} color="var(--blue-primary)" />去知识库看结项经验
            </button>
          </div>
        ) : (
          <div className="mem-timeline">
            {listed.map(r => {
              const st = RUN_STAGE_MAP[r.stage];
              return (
                <div className="mem-run" key={r.id} data-hl={focusId === r.id} ref={el => (rowRefs.current[r.id] = el)}>
                  <span className="mem-run-dot" style={{ background: st.c }} />
                  <div className="mem-run-main">
                    <div className="mem-run-top">
                      <span className="mem-run-time mono">{r.ts.replace('T', ' ')}</span>
                      <span className="mem-run-stage" style={{ color: st.c }}>
                        <Icon name={st.icon} size={12} color={st.c} />{st.label}
                      </span>
                      <MemActorChip record={r} />
                    </div>
                    <div className="mem-run-action">{r.action}</div>
                    <div className="mem-run-detail">{r.detail}</div>
                    {(r.node || r.note || r.kb) && (
                      <div className="mem-run-links">
                        {r.node && (
                          <button className="mem-run-link" onClick={() => onNavigate && onNavigate('p-tree', { nodeId: r.node })} title="在目标树中查看该节点">
                            <Icon name="git-fork" size={12} color="var(--blue-primary)" />
                            <span className="mem-run-link-t">{nodeLabel(r.node)}</span>
                          </button>
                        )}
                        {r.note && (
                          <button className="mem-run-link" onClick={() => onOpenNote(r.note)} title="查看本次运行写入的笔记">
                            <Icon name="notebook-pen" size={12} color="var(--blue-primary)" />查看笔记
                          </button>
                        )}
                        {r.kb && (
                          <button className="mem-run-link is-kb" onClick={() => onNavigate && onNavigate('knowledge')} title="经验已沉淀至平台知识库">
                            <Icon name="library" size={12} color="var(--success)" />已沉淀至知识库
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

/* ============================================================
   主页面 · ProjectMemory
   ------------------------------------------------------------
   结构：左栏分类导航（全生命周期·运行记录 / 笔记·三分类）
        + 右侧主体（运行记录 = 整宽时间线；笔记 = 列表 + 阅读·编辑两栏）。
   状态：cat = 'runlog' | 笔记分类 id；笔记态沿用 read↔edit 两态机。
   ============================================================ */
function ProjectMemory({ project, onNavigate }) {
  const projName = (project && project.name) || '当前项目';
  const projPid = (project && project.id) || 'PRJ-2026-0137';

  const [notes, setNotes] = React.useState(PROJECT_MEMORY);   // ⚠后端契约：GET .../memory 返回后 setNotes
  const [dist, setDist] = React.useState(PROJECT_DISTILLED);  // 项目记忆（AI 沉淀）⚠后端契约：GET .../memory/distilled
  const [cat, setCat] = React.useState('distilled');          // 默认落在项目记忆（记忆库的价值层）
  const [runFocus, setRunFocus] = React.useState(null);       // 从项目记忆溯源跳入运行记录时高亮的条目 id
  const [activeId, setActiveId] = React.useState(null);
  const [view, setView] = React.useState('read');             // 两态机 read | edit
  const [draft, setDraft] = React.useState('');               // 编辑态草稿
  const [traceOpen, setTraceOpen] = React.useState(false);    // source_ref 溯源面板
  const [toast, setToast] = React.useState(null);
  const taRef = React.useRef(null);

  React.useEffect(() => { refreshIcons(); });

  const counts = React.useMemo(() => memCountByCat(notes), [notes]);
  const listed = React.useMemo(() => (cat === 'runlog' ? [] : memFilterByCat(notes, cat)), [notes, cat]);
  const active = notes.find(n => n.id === activeId) || null;
  const dirty = memIsDirty(draft, active);

  /* 切分类：'distilled'/'runlog' 只切视图；笔记分类联动列表并自动选中首条。 */
  function pickCat(id) {
    setCat(id);
    setRunFocus(null);
    if (id === 'runlog' || id === 'distilled') return;
    const first = memFilterByCat(notes, id)[0];
    selectNote(first ? first.id : null, notes);
  }
  /* 选笔记：复位为阅读态、收起溯源面板、同步草稿。 */
  function selectNote(id, src = notes) {
    setActiveId(id);
    setView('read');
    setTraceOpen(false);
    const n = src.find(x => x.id === id);
    setDraft(n ? n.body_markdown : '');
  }
  /* 从运行记录 / 项目记忆跳关联笔记：切到笔记所属分类并选中（双向溯源链）。 */
  function openNoteFromRun(noteId) {
    const n = notes.find(x => x.id === noteId);
    if (!n) return;
    setCat(n.category);
    selectNote(noteId);
  }
  /* 从项目记忆溯源跳运行记录：切到运行记录视图并高亮定位该条。 */
  function openRunFromDist(runId) {
    setCat('runlog');
    setRunFocus(runId);
  }
  /* 项目记忆 · 人工修正：状态转 revising（AI 据意见重沉淀）。
     ⚠后端契约：POST .../memory/distilled/{id}/correct body={feedback}。 */
  function correctDist(id, feedback) {
    setDist(prev => prev.map(d => d.id === id ? { ...d, status: 'revising' } : d));
    setToast({ msg: '修正已提交，AI 将重新沉淀这条记忆' });
  }
  /* 项目记忆 · 停用/恢复：paused 不再被加载进 AI 上下文。
     ⚠后端契约：PUT .../memory/distilled/{id}/status。 */
  function toggleDist(id) {
    setDist(prev => prev.map(d => d.id === id ? { ...d, status: d.status === 'paused' ? 'active' : 'paused' } : d));
  }
  /* 进入编辑态。 */
  function enterEdit() {
    if (!active) return;
    setDraft(active.body_markdown);
    setView(memViewReduce(view, 'toEdit'));
    setTimeout(() => taRef.current && taRef.current.focus(), 30);
  }
  /* 保存：仅 dirty 时可触发。⚠后端契约：PUT .../memory/{id} body={body_markdown}。 */
  function save() {
    if (!active || !dirty) return;
    setNotes(prev => prev.map(n => n.id === active.id
      ? { ...n, body_markdown: draft, author: 'human', author_node: '', timestamp: new Date('2026-06-08T10:00').toISOString().slice(0, 16) }
      : n));
    setView('read');
    setToast({ msg: '笔记已保存' });
  }
  /* 新建笔记：当前分类下插入空白笔记并进入编辑态（仅笔记分类可新建，运行记录只读）。
     ⚠后端契约：POST .../memory body={category,body_markdown}（BE-20）。 */
  function createNote() {
    const id = 'M-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const seed = MEM_CAT_MAP[cat] ? MEM_CAT_MAP[cat].label : '随手记';
    const blank = {
      id, project_pid: projPid, category: cat, author: 'human', author_node: '',
      source_ref: null, timestamp: new Date('2026-06-08T10:00').toISOString().slice(0, 16),
      body_markdown: `# 新建${seed}\n\n在这里写下你的笔记，支持 Markdown：标题、列表、引用块、\`代码\` 与 **加粗**。`,
    };
    setNotes(prev => [blank, ...prev]);
    setActiveId(id);
    setDraft(blank.body_markdown);
    setView('edit');
    setTimeout(() => taRef.current && taRef.current.focus(), 40);
  }

  return (
    <div className="mem-page page-fade">
      <Breadcrumb items={[{ label: projName }, { label: '记忆库' }]} />

      <div className="mem-body">
        {/* ───────── 左栏 · 分类导航 ───────── */}
        <aside className="mem-rail">
          <div className="mem-rail-head">
            <span className="mem-rail-ico"><Icon name="notebook-pen" size={18} color="var(--blue-primary)" /></span>
            <div className="mem-rail-meta">
              <div className="mem-rail-title">项目记忆库</div>
              <div className="mem-rail-proj">{projName}</div>
            </div>
          </div>
          <div className="mem-rail-total">
            <span className="mono">{dist.filter(d => d.status === 'active').length}</span> 条记忆生效 · <span className="mono">{PROJECT_RUNLOG.length}</span> 条运行记录 · <span className="mono">{notes.length}</span> 条笔记
          </div>

          <nav className="mem-cats">
            <div className="mem-group-label">AI 沉淀 · 执行时自动加载</div>
            <button className="mem-cat" data-on={cat === 'distilled'} onClick={() => pickCat('distilled')} title="AI 从运行记录与笔记中主动提炼，执行项目事务时注入其上下文">
              <Icon name="brain" size={17} color={cat === 'distilled' ? 'var(--blue-primary)' : 'var(--text-500)'} />
              <span className="mem-cat-label">项目记忆</span>
              <span className="mem-cat-badge mono">{dist.length}</span>
            </button>

            <div className="mem-group-label">原料 · 全生命周期</div>
            <button className="mem-cat" data-on={cat === 'runlog'} onClick={() => pickCat('runlog')} title="项目从立项到收尾的全部运行动作，自动写入、只读">
              <Icon name="history" size={17} color={cat === 'runlog' ? 'var(--blue-primary)' : 'var(--text-500)'} />
              <span className="mem-cat-label">运行记录</span>
              <span className="mem-cat-badge mono">{PROJECT_RUNLOG.length}</span>
            </button>

            <div className="mem-group-label">笔记 · 人与 AI 共写</div>
            {MEM_CATS.map(c => (
              <button key={c.id} className="mem-cat" data-on={cat === c.id} onClick={() => pickCat(c.id)} title={c.desc}>
                <Icon name={c.icon} size={17} color={cat === c.id ? 'var(--blue-primary)' : 'var(--text-500)'} />
                <span className="mem-cat-label">{c.label}</span>
                <span className="mem-cat-badge mono">{counts[c.id] || 0}</span>
              </button>
            ))}
          </nav>
        </aside>

        {/* ───────── 主体 · 项目记忆（AI 沉淀 · 整宽） ───────── */}
        {cat === 'distilled' && (
          <MemDistilled items={dist} onOpenNote={openNoteFromRun} onOpenRun={openRunFromDist}
            onCorrect={correctDist} onToggle={toggleDist} />
        )}

        {/* ───────── 主体 · 运行记录（整宽时间线） ───────── */}
        {cat === 'runlog' && (
          <MemRunlog records={PROJECT_RUNLOG} onNavigate={onNavigate} onOpenNote={openNoteFromRun} focusId={runFocus} />
        )}

        {/* ───────── 主体 · 笔记（列表 + 阅读·编辑） ───────── */}
        {cat !== 'runlog' && cat !== 'distilled' && (
          <>
            <section className="mem-list">
              <header className="mem-list-head">
                <div className="mem-list-head-l">
                  <span className="mem-list-cat">{MEM_CAT_MAP[cat] ? MEM_CAT_MAP[cat].label : '全部'}</span>
                  <span className="mem-list-count">{listed.length} 条</span>
                </div>
                <button className="mem-new" onClick={createNote}>
                  <Icon name="plus" size={15} color="#fff" />新建笔记
                </button>
              </header>

              <div className="mem-list-scroll">
                {listed.length === 0 ? (
                  <div className="mem-list-empty">
                    <Icon name="notebook" size={32} color="var(--blue-border)" />
                    <div className="t-caption">该分类下还没有笔记</div>
                    <button className="mem-new ghost" onClick={createNote}><Icon name="plus" size={14} color="var(--blue-primary)" />写第一条</button>
                  </div>
                ) : listed.map(n => (
                  <button key={n.id} className="mem-card" data-on={activeId === n.id} onClick={() => selectNote(n.id)}>
                    <div className="mem-card-title">{memTitleOf(n.body_markdown)}</div>
                    <div className="mem-card-sum">{memSummaryOf(n.body_markdown)}</div>
                    <div className="mem-card-foot">
                      <MemSourceChip note={n} />
                      <span className="mem-card-time">{memRelTime(n.timestamp)}</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            <section className="mem-reader">
              {!active ? (
                <div className="mem-reader-empty">
                  <Icon name="book-open" size={40} color="var(--blue-border)" />
                  <div className="t-h3">选择一条笔记开始阅读</div>
                  <div className="t-caption">或在左侧新建一条，记下此刻的想法。</div>
                </div>
              ) : (
                <>
                  <header className="mem-reader-bar">
                    <div className="mem-reader-bar-l">
                      <MemSourceChip note={active} size="lg" />
                      <span className="mem-reader-time mono">{active.timestamp.replace('T', ' ')}</span>
                    </div>
                    <div className="mem-reader-bar-r">
                      {active.source_ref && (
                        <button className="mem-trace-btn" data-on={traceOpen} onClick={() => setTraceOpen(o => !o)} title="查看来源">
                          <Icon name="link" size={14} color={traceOpen ? 'var(--ai)' : 'var(--text-500)'} />可追溯
                        </button>
                      )}
                      <div className="mem-seg" role="tablist">
                        <button className="mem-seg-btn" data-on={view === 'read'} onClick={() => setView('read')}>
                          <Icon name="book-open" size={14} color={view === 'read' ? 'var(--blue-primary)' : 'var(--text-500)'} />阅读
                        </button>
                        <button className="mem-seg-btn" data-on={view === 'edit'} onClick={enterEdit}>
                          <Icon name="pencil" size={14} color={view === 'edit' ? 'var(--blue-primary)' : 'var(--text-500)'} />编辑
                        </button>
                      </div>
                      {view === 'edit' && (
                        <button className="mem-save" disabled={!dirty} onClick={save} title={dirty ? '保存改动' : '没有未保存改动'}>
                          <Icon name="check" size={14} color={dirty ? '#fff' : 'var(--text-400)'} />保存
                        </button>
                      )}
                    </div>
                  </header>

                  {/* source_ref 溯源面板（点「可追溯」展开） */}
                  {traceOpen && active.source_ref && (() => {
                    /* 复用既有目标树数据模型：按 source_ref.node 反查 NODE_MAP，取真实节点标题/层级。 */
                    const sr = active.source_ref;
                    const tnode = (window.NODE_MAP || {})[sr.node];
                    const tLevel = tnode && window.NODE_LEVEL && window.NODE_LEVEL[tnode.level] ? window.NODE_LEVEL[tnode.level].short : '图节点';
                    const tTitle = tnode ? tnode.title : sr.label;
                    return (
                    <div className="mem-trace">
                      <span className="mem-trace-ico"><Icon name="git-fork" size={15} color="var(--ai)" /></span>
                      <div className="mem-trace-main">
                        <div className="mem-trace-t">
                          此笔记来自目标树<b>{tLevel}</b>：<b>{tTitle}</b>
                          <span className="mono mem-trace-node">{sr.node}</span>
                          · <span className="mono">{sr.when}</span>
                        </div>
                        <div className="mem-trace-s">
                          {active.author === 'ai-node'
                            ? <>运行实体 <span className="mono">{sr.run}</span> 在执行该图节点时写入了这条笔记，可回溯定位到目标树对应节点。</>
                            : <>人工沉淀时关联到目标树该节点，点右侧可回溯定位。</>}
                        </div>
                      </div>
                      <button className="mem-trace-go" onClick={() => onNavigate && onNavigate('p-tree', { nodeId: sr.node })}>
                        查看图节点<Icon name="arrow-up-right" size={13} color="var(--blue-primary)" />
                      </button>
                    </div>
                    );
                  })()}

                  {/* 正文：阅读态连续 markdown 文档 / 编辑态可编辑文本域 */}
                  <div className="mem-reader-body">
                    {view === 'read' ? (
                      <MemMarkdown md={active.body_markdown} />
                    ) : (
                      <textarea
                        ref={taRef}
                        className="mem-editor"
                        value={draft}
                        onChange={e => setDraft(e.target.value)}
                        spellCheck={false}
                        placeholder="# 标题&#10;&#10;用 Markdown 写下你的笔记…" />
                    )}
                  </div>

                  {/* 编辑态底部作者标识 */}
                  {view === 'edit' && (
                    <footer className="mem-edit-foot">
                      <span className="mem-edit-by"><Icon name="user-round" size={13} color="var(--blue-primary)" />人工编辑 · 管理者</span>
                      <span className="mem-edit-hint">{dirty ? '有未保存改动' : '已是最新'}</span>
                    </footer>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

Object.assign(window, { ProjectMemory });
