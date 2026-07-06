/* ============================================================
   417 · Skill 维护工作台 — 详情页 + 演进（pages_ai_staff_detail.jsx）
   ------------------------------------------------------------
   原生移植自方案稿 417-skill-workbench/src/App.tsx（SkillDetailPage / IterateDrawer / DiffView）。
   Tabs：正文（多文件，SKILL.md 渲染样式）/ 版本历史（时间线 + 一键回滚）/ 进化日志。
   核心流程：AI 辅助迭代抽屉 —— 修改意图 → AI 生成 → diff 预览（红绿行）→ 人确认发布（不确认不生效）→ 回滚。
   共享组件（components.jsx）：Icon / Button / Card / Pill / Tag / Drawer。
   全局名 Skw* 前缀，主入口 window.SkwDetailPage 由 pages_ai_staff.jsx 消费。
   注：老原型 Button 无 ghost 变体（只 primary/secondary/text/danger），
       方案稿的 variant="ghost" 一律映射为 secondary；loader 图标用老原型习惯的 loader-2。
   ============================================================ */

/* ============================================================
   Diff 视图（简单红绿行）
   ============================================================ */
function SkwDiffView({ before, after }) {
  const bl = before.split('\n');
  const al = after.split('\n');
  // 极简 LCS 行对齐：相同前缀 → 上下文；after 多出的尾行 → 新增（本原型 diff 为追加型）
  const common = Math.min(bl.length, al.length);
  const rows = [];
  for (let i = 0; i < common; i++) {
    if (bl[i] === al[i]) rows.push({ type: 'ctx', text: al[i] });
    else { rows.push({ type: 'del', text: bl[i] }); rows.push({ type: 'add', text: al[i] }); }
  }
  for (let i = common; i < bl.length; i++) rows.push({ type: 'del', text: bl[i] });
  for (let i = common; i < al.length; i++) rows.push({ type: 'add', text: al[i] });
  const adds = rows.filter(r => r.type === 'add').length;
  const dels = rows.filter(r => r.type === 'del').length;
  const DRAFT = window.SKW_AI_DRAFT_DEMO;
  return (
    <div className="skw-diff">
      <div className="skw-diff-head">
        <span className="skw-diff-file mono"><Icon name="file-diff" size={13} color="var(--text-500)" />{DRAFT.targetFile}</span>
        <span className="skw-diff-stat"><span className="add mono">+{adds}</span><span className="del mono">-{dels}</span></span>
      </div>
      <pre className="skw-diff-body">
        {rows.map((r, i) => (
          <div key={i} className={`skw-diff-line ${r.type}`}>
            <span className="skw-diff-gutter">{r.type === 'add' ? '+' : r.type === 'del' ? '-' : ' '}</span>
            <span className="skw-diff-text">{r.text || ' '}</span>
          </div>
        ))}
      </pre>
    </div>
  );
}

/* ============================================================
   AI 辅助迭代抽屉：输入意图 → 生成 → diff 预览 → 确认发布
   状态机：idle → generating → review →（确认）published
   ============================================================ */
function SkwIterateDrawer({ open, skill, onClose, onPublish }) {
  const [state, setState] = React.useState('idle');   // idle | generating | review | published
  const [intent, setIntent] = React.useState('');
  React.useEffect(() => {
    if (open) { setState('idle'); setIntent(''); }
  }, [open, skill && skill.id]);
  React.useEffect(() => { refreshIcons(); });
  if (!skill) return null;

  const draft = window.SKW_AI_DRAFT_DEMO;
  const generate = () => {
    setState('generating');
    setTimeout(() => setState('review'), 900);
  };
  const confirmPublish = () => {
    // 以草稿的 after 覆盖目标文件，其余文件保留当前版
    const cur = skill.versions.find(v => v.current) || skill.versions[0];
    const files = cur.files.map(f => f.path === draft.targetFile ? { path: f.path, body: draft.after } : f);
    if (!files.some(f => f.path === draft.targetFile)) files.push({ path: draft.targetFile, body: draft.after });
    onPublish(draft.note, files);
    setState('published');
  };

  const footer =
    state === 'idle' ? (
      <div className="skw-dr-foot">
        <Button variant="secondary" onClick={onClose}>取消</Button>
        <Button variant="primary" icon="sparkles" disabled={!intent.trim()} onClick={generate}>让 AI 生成新版</Button>
      </div>
    ) : state === 'generating' ? (
      <div className="skw-dr-foot"><Button variant="primary" disabled icon="loader-2">AI 生成中…</Button></div>
    ) : state === 'review' ? (
      <div className="skw-dr-foot">
        <Button variant="secondary" onClick={() => setState('idle')} icon="arrow-left">改一下意图</Button>
        <div className="skw-gate-hint"><Icon name="shield-alert" size={13} color="#d97706" />不确认不生效</div>
        <Button variant="primary" icon="check" onClick={confirmPublish}>确认发布为新版并置为当前版</Button>
      </div>
    ) : (
      <div className="skw-dr-foot"><Button variant="primary" icon="check" onClick={onClose}>完成</Button></div>
    );

  return (
    <Drawer open={open} onClose={onClose} width={620}
      icon={{ name: 'sparkles', color: 'var(--ai)' }}
      title={`AI 辅助迭代 · ${skill.name}`}
      sub="输入修改意图 → AI 生成新版 → diff 预览 → 人确认发布"
      footer={footer}>

      {/* 步骤条 */}
      <div className="skw-steps">
        {[
          { k: 'intent', label: '修改意图', done: state !== 'idle' },
          { k: 'gen', label: 'AI 生成', done: state === 'review' || state === 'published' },
          { k: 'diff', label: 'diff 预览', done: state === 'published' },
          { k: 'pub', label: '确认发布', done: state === 'published' },
        ].map((s, i) => (
          <React.Fragment key={s.k}>
            <span className={`skw-step ${s.done ? 'done' : ''} ${
              (state === 'idle' && i === 0) || (state === 'review' && i <= 2) ? 'active' : ''}`}>
              <span className="skw-step-dot">{s.done ? <Icon name="check" size={11} color="#fff" /> : i + 1}</span>{s.label}
            </span>
            {i < 3 && <span className="skw-step-line" />}
          </React.Fragment>
        ))}
      </div>

      {state === 'idle' && (
        <div className="skw-iter-input">
          <div className="skw-field-lab">修改意图（自然语言，人不手写 prompt）</div>
          <textarea value={intent} onChange={e => setIntent(e.target.value)} rows={4}
            placeholder="例：要求每条事务的进度必须附证据链接，没有链接的一律不计入进度…" />
          <div className="skw-quick">
            <span className="skw-quick-lab">快捷填充：</span>
            <button onClick={() => setIntent('要求 raw_task_fact_table 每一行必须附证据链接，无链接的事务不计入进度。')}>加「证据链接强约束」</button>
          </div>
          <div className="skw-iter-tip"><Icon name="info" size={13} color="var(--blue-primary)" />
            AI 会读当前版全文，判断改哪个文件、怎么改，产出新版内容与修改说明；<b>你只看 diff 拍板，不手改正文</b>。</div>
        </div>
      )}

      {state === 'generating' && (
        <div className="skw-gen-wait">
          <span className="skw-gen-spin"><Icon name="sparkles" size={22} color="var(--ai)" /></span>
          <div>AI 正在依据修改意图生成新版内容与修改说明…</div>
          <div className="t-micro" style={{ color: 'var(--text-400)' }}>经公司网关调用，读取当前版 {skill.curVer} 全文</div>
        </div>
      )}

      {(state === 'review' || state === 'published') && (
        <div className="skw-review">
          <div className="skw-review-head">
            <Tag mono>{skill.curVer}</Tag>
            <Icon name="arrow-right" size={14} color="var(--text-400)" />
            <Tag mono style={{ color: 'var(--ai)', background: 'var(--ai-soft)' }}>{draft.ver}（新）</Tag>
            {state === 'published' && <Pill tone="success">已发布 · 当前版</Pill>}
          </div>

          <div className="skw-ai-note">
            <span className="skw-ai-note-ico"><Icon name="sparkles" size={14} color="var(--ai)" /></span>
            <div><div className="skw-ai-note-t">AI 修改说明</div><div className="skw-ai-note-d">{draft.note}</div></div>
          </div>

          <div className="skw-review-diff-t"><Icon name="file-diff" size={14} color="var(--blue-primary)" />新旧版本 diff</div>
          <SkwDiffView before={draft.before} after={draft.after} />

          {state === 'published' && (
            <div className="skw-published-ok">
              <Icon name="circle-check-big" size={16} color="var(--success)" />
              已发布为 <b>{draft.ver}</b> 并置为当前版；<b>在跑流水线的下一个节点即用新版</b>（R3）。如有问题可在版本历史里一键回滚。
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}

/* ============================================================
   PAGE 2 · Skill 详情 + 演进
   Tabs：正文（多文件）/ 版本历史 / 进化日志
   ============================================================ */
function SkwDetailPage({ skill, onBack, onPublish, onRollback }) {
  const STAGE_META = window.SKW_STAGE_META, SOURCE_META = window.SKW_SOURCE_META;
  const m = STAGE_META[skill.stage];
  const cur = skill.versions.find(v => v.current) || skill.versions[0];
  const [tab, setTab] = React.useState('content');   // content | versions | log
  const [activeFile, setActiveFile] = React.useState((cur.files[0] && cur.files[0].path) || '');
  const [iterOpen, setIterOpen] = React.useState(false);
  const [rollbackTarget, setRollbackTarget] = React.useState(null);

  React.useEffect(() => { setActiveFile((cur.files[0] && cur.files[0].path) || ''); }, [cur.ver]);
  React.useEffect(() => { refreshIcons(); });
  const file = cur.files.find(f => f.path === activeFile) || cur.files[0];

  return (
    <div className="content-inner page-fade">
      {/* 方案稿横幅已删除（评审） */}

      {/* 面包屑 + 返回 */}
      <Breadcrumb items={[{ label: '管理工作台' }, { label: 'Skill 维护工作台', onClick: onBack }, { label: skill.name }]} />
      <button className="skw-back" onClick={onBack}><Icon name="arrow-left" size={15} color="var(--text-500)" />Skill 维护工作台</button>

      {/* 详情页头 */}
      <div className="skw-detail-head">
        <span className="skw-detail-ico" style={{ background: m.bg }}><Icon name="puzzle" size={24} color={m.color} /></span>
        <div className="skw-detail-main">
          <div className="skw-detail-namerow">
            <h1 className="t-h1">{skill.name}</h1>
            <span className="skw-ver-tag mono lg">{skill.curVer}</span>
            <SkwStatusPill status={skill.status} />
            <span className="skw-detail-stage" style={{ color: m.color, background: m.bg }}><Icon name={m.icon} size={12} color={m.color} />{m.label}</span>
          </div>
          <div className="skw-detail-slug mono"><Icon name="download" size={12} color="var(--text-400)" />种子：docs/skills/{skill.slug}/</div>
          <div className="skw-detail-desc">{skill.desc}</div>
        </div>
        <div className="skw-detail-actions">
          <Button variant="primary" icon="sparkles" onClick={() => setIterOpen(true)}>AI 辅助迭代</Button>
        </div>
      </div>

      {/* 详情三指标 */}
      <div className="skw-detail-metrics">
        <div className="skw-dm"><span className="v mono">{skill.versions.length}</span><span className="k">历史版本</span></div>
        <div className="skw-dm"><span className="v mono">{skill.calls30.toLocaleString()}</span><span className="k">近 30 日被调用</span></div>
        <div className="skw-dm"><span className="v mono">{cur.files.length}</span><span className="k">当前版文件数</span></div>
        <div className="skw-dm"><span className="v" style={{ fontSize: 14 }}>{skill.evolvedAt}</span><span className="k">最近演进</span></div>
      </div>

      {/* Tabs */}
      <div className="skw-tabs">
        {[['content', '正文（多文件）', 'file-text'], ['versions', '版本历史', 'history'], ['log', '进化日志', 'scroll-text']].map(entry => {
          const k = entry[0], label = entry[1], ic = entry[2];
          return (
            <button key={k} className="skw-tab" data-on={tab === k} onClick={() => setTab(k)}>
              <Icon name={ic} size={14} color={tab === k ? 'var(--blue-primary)' : 'var(--text-500)'} />{label}
            </button>
          );
        })}
        <span className="skw-tabs-cur"><Icon name="dot" size={16} color="var(--success)" />当前版 <b className="mono">{cur.ver}</b> · {SOURCE_META[cur.source].label} · {cur.at}</span>
      </div>

      {/* Tab: 正文（多文件视图） */}
      {tab === 'content' && (
        <div className="skw-content-view">
          <div className="skw-file-list">
            <div className="skw-file-list-t">文件列表 <span className="mono">×{cur.files.length}</span></div>
            {cur.files.map(f => (
              <button key={f.path} className="skw-file-item" data-on={f.path === activeFile} onClick={() => setActiveFile(f.path)}>
                <Icon name="file-code" size={13} color={f.path === activeFile ? 'var(--blue-primary)' : 'var(--text-400)'} />
                <span className="mono">{f.path}</span>
              </button>
            ))}
            <div className="skw-file-note"><Icon name="database" size={11} color="var(--text-400)" />读自库内当前版 = 运行时正在加载的这份</div>
          </div>
          <Card className="skw-file-body">
            <div className="skw-file-body-head">
              <span className="mono"><Icon name="file-text" size={13} color="var(--text-500)" />{file && file.path}</span>
              <span className="skw-file-body-badge mono">{cur.ver}</span>
            </div>
            <pre className="skw-md">{file && file.body}</pre>
          </Card>
        </div>
      )}

      {/* Tab: 版本历史（时间线 + 一键回滚） */}
      {tab === 'versions' && (
        <div className="skw-timeline">
          {skill.versions.map(v => {
            const sm = SOURCE_META[v.source];
            return (
              <div className={`skw-tl-item ${v.current ? 'is-cur' : ''}`} key={v.ver}>
                <span className={`skw-tl-node ${sm.cls}`}><Icon name={sm.icon} size={13} color="#fff" /></span>
                <div className="skw-tl-body">
                  <div className="skw-tl-top">
                    <span className="skw-tl-ver mono">{v.ver}</span>
                    <span className={`skw-tl-src ${sm.cls}`}>{sm.label}</span>
                    {v.current && <Pill tone="success">当前版</Pill>}
                    <span className="skw-tl-at">{v.at}</span>
                  </div>
                  <div className="skw-tl-note">{v.note}</div>
                  <div className="skw-tl-foot">
                    <span className="skw-tl-by"><Icon name="user-round" size={12} color="var(--text-400)" />{v.by}</span>
                    {!v.current && (
                      <button className="skw-rollback-btn" onClick={() => setRollbackTarget(v)}>
                        <Icon name="rotate-ccw" size={12} color="var(--blue-primary)" />回滚到此版本
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab: 进化日志（由版本记录派生：谁 / 何时 / 为什么 / 改了什么） */}
      {tab === 'log' && (
        <Card className="skw-log">
          <div className="skw-log-head"><Icon name="scroll-text" size={14} color="var(--blue-primary)" />进化日志 · 由版本记录派生（谁 / 何时 / 为什么 / 改了什么）</div>
          <table className="skw-log-table">
            <thead><tr><th>版本</th><th>时间</th><th>发布者</th><th>来源</th><th>变更说明</th></tr></thead>
            <tbody>
              {skill.versions.map(v => (
                <tr key={v.ver} className={v.current ? 'is-cur' : ''}>
                  <td className="mono">{v.ver}{v.current && <span className="skw-log-cur">当前</span>}</td>
                  <td className="skw-log-at">{v.at}</td>
                  <td>{v.by}</td>
                  <td><span className={`skw-tl-src ${SOURCE_META[v.source].cls}`}>{SOURCE_META[v.source].label}</span></td>
                  <td className="skw-log-note">{v.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* AI 迭代抽屉 */}
      <SkwIterateDrawer open={iterOpen} skill={skill} onClose={() => setIterOpen(false)}
        onPublish={(note, files) => onPublish(skill.id, note, files)} />

      {/* 回滚确认弹层 */}
      {rollbackTarget && (
        <div className="skw-modal-overlay" onClick={() => setRollbackTarget(null)}>
          <div className="skw-modal" onClick={e => e.stopPropagation()}>
            <div className="skw-modal-head"><Icon name="rotate-ccw" size={18} color="var(--blue-primary)" />回滚到 <span className="mono">{rollbackTarget.ver}</span></div>
            <div className="skw-modal-body">
              将把 <b className="mono">{rollbackTarget.ver}</b>（{rollbackTarget.at}）置为当前版，<b>秒级生效</b>，在跑流水线的下一节点即用回滚后的版本。此操作本身也会记为一条新的版本记录（来源=回滚）。
              <div className="skw-modal-note">{rollbackTarget.note}</div>
            </div>
            <div className="skw-modal-foot">
              <Button variant="secondary" onClick={() => setRollbackTarget(null)}>取消</Button>
              <Button variant="primary" icon="rotate-ccw" onClick={() => { onRollback(skill.id, rollbackTarget.ver); setRollbackTarget(null); setTab('versions'); }}>确认回滚（秒级生效）</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

Object.assign(window, { SkwDetailPage, SkwIterateDrawer, SkwDiffView });
