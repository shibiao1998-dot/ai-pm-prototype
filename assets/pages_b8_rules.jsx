/* ============================================================
   批 8 · 治理 · 规则治理（pages_b8_rules.jsx）【已下线 · 存档】
   ------------------------------------------------------------
   评审合并：本页已并入经验资产库（pages_b7_knowledge.jsx）——规则本质上也是
   经验资产（强制型子集，enforce 字段区分约束强度），统一维护、统一 RAG 检索。
   本文件已从 HTML 移除不再加载，保留作实现参考；待确认区 / 规则库 / 规则详情
   的职责分别由经验资产库的 pending 状态 + 确认门、约束强度筛选、资产详情抽屉承接。
   数据层 pages_rules_data.jsx 仍在线（RULES 被经验资产库适配 + Skill 工作台 rulesForSkill 消费）。
   以下为历史实现：
   ============================================================ */
   文件定位：
     从原「规则与留痕」拆出的**规则治理**页（留痕已独立成 pages_trace.jsx）。
     规则 = AI 自治运行的硬约束，是技能的上位：技能怎么干活由各 AI 员工自己进化，
     但都必须踩在这些规则之上。本页是管理者在治理上的**决策收件箱 + 规则库**：
       · 唯一需要主动决策的事 = 确认 / 驳回规则变更（AI 自主进化 或 决策显性化而来）；
       · 规则库可逐条溯源，每条显式声明三件事 —— 作用方式 / 作用对象 / 作用范围。
   数据来源：pages_rules_data.jsx（RULES / RULE_MODE / RULE_SCOPE / RULE_SOURCE / 选择器）。
            「近期命中留痕」只读引用 pages_trace_data.jsx 的 TRACE_EVENTS。
   页面契约：
     · 上游：知识库决策显性化 / AI 自主进化 / 管理者设定 → 规则中枢；
     · 下游：规则的 mode 决定其在底层 Agent 框架的生效方式（人审闸门 / 自动校验 / 准则注入）；
             gate_human 类规则与「介入工作台 / 结项审批」打通（命中即在那里处置）；
     · onNavigate 跳来源、关联技能员工、闸门处置页、留痕页。
   ============================================================ */

/* ============================================================
   规则详情抽屉 · 三维（作用方式 / 作用对象 / 作用范围）+ 来源 + 确认状态
   ------------------------------------------------------------
   RuleDrawer：展示一条规则的全部信息。isPending（待确认）时底部给「确认生效」。
   关键设计：作用对象里的"受约束技能"只做引用链接（规则是唯一出处），不复制规则正文，
            从根上消除"规则 / 技能两处各写一份、必然漂移"的问题。
   ============================================================ */
function RuleDrawer({ rule, ratified, onClose, onNavigate, onRatify }) {
  React.useEffect(() => { refreshIcons(); });
  if (!rule) return null;
  const src = RULE_SOURCE[rule.source];
  const mode = RULE_MODE[rule.mode];
  const scope = RULE_SCOPE[rule.scope];
  const isPending = rule.pending && !ratified;
  // 近期命中留痕：从留痕流里按规则名粗匹配（演示用），真实开发按规则 id 关联。
  const relEvents = (window.TRACE_EVENTS || []).filter(e => {
    const ex = (window.TRACE_EXTRA || {})[e.id];
    return ex && (ex.basis || []).some(b => b.v && b.v.includes(rule.t.slice(0, 4)));
  }).slice(0, 3);
  const skillTargets = (rule.targets || []).filter(t => t.kind === 'skill');
  const gateTargets = (rule.targets || []).filter(t => t.kind === 'gate');

  return (
    <Drawer open={!!rule} onClose={onClose} width={600}
      title={rule.t} sub={`${rule.id} · 生效规则 · AI 照着走的稳定轨道`}
      icon={{ name: rule.ico, color: 'var(--blue-primary)' }}
      footer={
        isPending ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="t-micro" style={{ color: 'var(--text-400)', flex: 1 }}>该规则待你确认后全域生效。</span>
            <Button variant="secondary" size="sm" onClick={onClose}>暂不</Button>
            <Button variant="primary" size="sm" icon="check" onClick={() => { onRatify(rule.id); onClose(); }}>确认生效</Button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="t-micro" style={{ color: 'var(--text-400)', flex: 1 }}>规则{rule.system ? '为系统底座，' : ''}生效中，命中动作自动留痕。</span>
            <span className="ru-rule-status ratified"><Icon name="circle-check" size={12} color="var(--success)" />{rule.system ? '系统底座' : '已确认生效'}</span>
          </div>
        )
      }>
      <DocDoc>
        <DocBanner tone={isPending ? 'warning' : 'success'} icon={isPending ? 'alert-triangle' : 'shield-check'}>
          {isPending
            ? '这是一条尚未全域生效的规则变更 —— 需要你作为管理者确认。这正是你在本页的职责：把关规则的来源与变更，而非操作日常。'
            : '这是一条生效中的规则，AI 照着它稳定运行。规则是技能的上位 —— 各 AI 员工的技能必须踩在它之上，不能违反。'}
        </DocBanner>

        <DocSec no="01" title="规则内容" icon="book-check">
          <div className="kb-rule">
            <span className="kb-rule-ico"><Icon name={rule.ico} size={20} color="var(--blue-primary)" /></span>
            <div><div className="kb-rule-txt">{rule.s}</div></div>
          </div>
        </DocSec>

        {/* 作用方式 —— 说人话 + 一句底层映射（不暴露黑话） */}
        <DocSec no="02" title="怎么生效 · 作用方式" icon={mode.icon}>
          <div className="rg-mode" style={{ '--mc': mode.c, '--mbg': mode.bg }}>
            <span className="rg-mode-ico"><Icon name={mode.icon} size={18} color={mode.c} /></span>
            <div className="rg-mode-main">
              <div className="rg-mode-t" style={{ color: mode.c }}>{mode.label}</div>
              <div className="rg-mode-d">{mode.desc}</div>
              <div className="rg-mode-dev"><Icon name="cpu" size={11} color="var(--text-400)" />{mode.dev}</div>
            </div>
          </div>
          {rule.gate && (
            <button className="rg-gate" onClick={() => { onNavigate && onNavigate(rule.gate.route); onClose(); }}>
              <span className="rg-gate-ico"><Icon name="hand" size={16} color="var(--warning)" /></span>
              <div className="rg-gate-main">
                <div className="rg-gate-t">命中条件「{rule.gate.when}」→ 流程暂停，等你处理</div>
                <div className="rg-gate-s">处置在 <b>{rule.gate.routeLabel}</b> 完成，授权后流程恢复</div>
              </div>
              <Icon name="arrow-up-right" size={15} color="var(--text-400)" />
            </button>
          )}
        </DocSec>

        {/* 作用对象 —— 闸门 + 受约束技能（技能只引用、不复制） */}
        <DocSec no="03" title="作用于什么 · 作用对象" icon="crosshair">
          {gateTargets.length > 0 && (
            <div className="rg-targets">
              {gateTargets.map((t, i) => (
                <div className="rg-target" key={i}>
                  <span className="rg-target-ico"><Icon name="dot" size={16} color="var(--blue-primary)" /></span>
                  <span className="rg-target-t">{t.label}</span>
                  <span className="rg-target-kind gate">流程闸门</span>
                </div>
              ))}
            </div>
          )}
          {skillTargets.length > 0 && (
            <div className="rg-skillref">
              <div className="rg-skillref-head"><Icon name="bot" size={13} color="var(--ai)" />受约束的 AI 技能 · 技能只遵照本规则，不另写一份</div>
              <div className="rg-skillref-list">
                {skillTargets.map((t, i) => (
                  <button className="rg-skillchip" key={i} onClick={() => { onNavigate && onNavigate('ai-staff'); onClose(); }}>
                    <Icon name="puzzle" size={12} color="var(--text-500)" />
                    <span>{t.staff} · {t.label}</span>
                    <Icon name="arrow-up-right" size={12} color="var(--text-400)" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </DocSec>

        {/* 作用范围 */}
        <DocSec no="04" title="作用多大范围 · 作用范围" icon="globe">
          <DocMeta items={[
            { k: '生效范围', v: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}><Icon name={scope.icon} size={13} color={scope.c} />{scope.label}</span> },
          ]} />
        </DocSec>

        {/* 规则来源 */}
        <DocSec no="05" title="从哪来 · 规则来源" icon="route">
          <div className={`ru-srcbox ${rule.source}`}>
            <span className="ru-srcbox-ico"><Icon name={src.icon} size={16} color={rule.source === 'auto' ? 'var(--ai)' : rule.source === 'decision' ? 'var(--blue-primary)' : 'var(--text-500)'} /></span>
            <div className="ru-srcbox-main">
              <div className="ru-srcbox-t">{src.label}</div>
              <div className="ru-srcbox-s">{rule.srcText}</div>
              {rule.srcRoute && (
                <button className="ru-srcbox-link" onClick={() => { onNavigate && onNavigate(rule.srcRoute); onClose(); }}>
                  查看来源<Icon name="arrow-up-right" size={13} color="var(--blue-primary)" />
                </button>
              )}
            </div>
          </div>
        </DocSec>

        {/* 确认状态 */}
        <DocSec no="06" title="确认状态" icon="badge-check">
          {isPending ? (
            <DocVerdict tone="warn" icon="clock" title="待管理者确认">
              该规则{rule.source === 'auto' ? '由 AI 自主进化产生' : '由管理决策显性化而来'}，影响全局，须你确认后方可全域生效。确认与否都会写入留痕。
            </DocVerdict>
          ) : (
            <DocMeta items={[
              { k: '当前状态', v: <span className="ru-rule-status ratified"><Icon name="circle-check" size={12} color="var(--success)" />{rule.system ? '系统底座 · 不可关闭' : '已确认生效'}</span> },
              { k: '确认人', v: ratified ? '你（管理者）' : (rule.by || '管理者') },
              { k: '确认时间', v: <span className="mono">{ratified ? '刚刚' : (rule.when || '—')}</span> },
            ]} />
          )}
        </DocSec>

        {relEvents.length > 0 && (
          <DocSec no="07" title="近期命中留痕" icon="history">
            <DocLog rows={relEvents.map(e => ({ when: `${e.date} ${e.time}`, main: e.act, tail: e.proj }))} />
            <button className="ru-srcbox-link" style={{ marginTop: 10 }} onClick={() => { onNavigate && onNavigate('trace'); onClose(); }}>
              在留痕里查看全部<Icon name="arrow-up-right" size={13} color="var(--blue-primary)" />
            </button>
          </DocSec>
        )}
      </DocDoc>
    </Drawer>
  );
}

/* ============================================================
   主页面 · 规则治理
   ------------------------------------------------------------
   RulesGovernance：状态 modeFilter 作用方式筛选 / activeRule 规则抽屉 /
     ratified 已确认规则 / dismissed 已驳回规则。
   pendingList / ratifyRule / dismissRule 经数据层选择器派生，不另造平行数据。
   ============================================================ */
function RulesGovernance({ onNavigate }) {
  const [loading, setLoading] = React.useState(true);
  const [modeFilter, setModeFilter] = React.useState('all');
  const [activeRule, setActiveRule] = React.useState(null);
  const [ratified, setRatified] = React.useState({});   // ruleId -> true
  const [dismissed, setDismissed] = React.useState({}); // ruleId -> true（驳回）
  const [dismissArm, setDismissArm] = React.useState(null); // 二步驳回：正在填理由的 ruleId
  const [dismissReason, setDismissReason] = React.useState('');
  const [toast, setToast] = React.useState(null);
  React.useEffect(() => { const t = setTimeout(() => setLoading(false), 600); return () => clearTimeout(t); }, []);
  React.useEffect(() => { refreshIcons(); });
  // 外部直达（一次性句柄）：介入工作台等处点「关联规则」时，先把规则 id 放到 window.__openRuleId，
  // 这里挂载时消费一次并清空——避免残留导致下次从侧边栏进来时误自动打开。
  React.useEffect(() => {
    const id = window.__openRuleId;
    if (id) { const r = RULES.find(x => x.id === id); if (r) setActiveRule(r); window.__openRuleId = null; }
  }, []);

  const state = { ratified, dismissed };
  const pendingList = pendingRules(state);
  const ratifyRule = (id) => { setRatified(r => ({ ...r, [id]: true })); setToast({ msg: '已确认规则全域生效 · 写入留痕' }); };
  // 二步驳回：先 setDismissArm 进入填理由态，填完再 commit（理由随决策写入留痕）。
  const dismissRule = (id) => { setDismissed(d => ({ ...d, [id]: true })); setDismissArm(null); setDismissReason(''); setToast({ msg: '已驳回规则变更 · 理由与决策写入留痕' }); };
  const ratifiedN = ratifiedCount(state);

  // 作用方式筛选（含"全部"）。
  const MODE_TABS = [{ id: 'all', label: '全部' }, ...Object.keys(RULE_MODE).map(m => ({ id: m, label: RULE_MODE[m].label }))];
  const shownRules = RULES.filter(r => modeFilter === 'all' || r.mode === modeFilter);

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: '管理工作台' }, { label: '治理' }, { label: '规则治理' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="gavel" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">规则治理</h1>
          </div>
        </div>
        <div className="page-head-right">
          <Button variant="secondary" size="sm" icon="history" onClick={() => onNavigate && onNavigate('trace')}>查看留痕</Button>
          <FeedbackEntry
            context={{ scene: '规则治理', did: '规则是 AI 自治运行的硬约束、是技能的上位；管理者在此只确认 / 驳回规则变更，并可逐条溯源。日常处置在介入工作台，事后追溯在留痕', ask: '某条规则的作用方式、作用对象、作用范围，或你在此的职责边界' }}
            onClick={() => setToast({ msg: '异步反馈入口已打开（演示）' })} />
        </div>
      </div>

      {loading ? (
        <>
          <Card style={{ padding: 18, marginBottom: 18 }}>{[0,1,2].map(i => <Skel key={i} w="100%" h={56} style={{ marginBottom: 10 }} />)}</Card>
          <Card style={{ padding: 18 }}>{[0,1,2,3,4].map(i => <Skel key={i} w="100%" h={64} style={{ marginBottom: 10 }} />)}</Card>
        </>
      ) : (
        <>
          {/* 待确认的规则变更 —— 本页唯一需要主动决策的事 */}
          <div className="ru-todo-wrap">
            <div className="ru-todo-head">
              <span className="t"><Icon name="inbox" size={17} color="var(--blue-primary)" />待确认的规则变更{pendingList.length > 0 && <span className="ru-todo-n">{pendingList.length}</span>}</span>
            </div>
            {pendingList.length === 0 ? (
              <div className="ru-todo-empty">
                <span className="ru-todo-empty-ico"><Icon name="check-check" size={22} color="var(--success)" /></span>
                <div>
                  <div className="ru-todo-empty-t">当前没有待确认的规则变更</div>
                  <div className="ru-todo-empty-s">现行规则均已确认生效，AI 照此自治运行。有规则被自主进化或从决策显性化时，会在此请你确认。</div>
                </div>
              </div>
            ) : (
              pendingList.map(r => {
                const src = RULE_SOURCE[r.source];
                const mode = RULE_MODE[r.mode];
                return (
                  <div className="ru-todo-item" key={r.id}>
                    <span className="ru-todo-ico" style={{ background: src.bg }}><Icon name={r.ico} size={20} color={src.c} /></span>
                    <div className="ru-todo-main">
                      <div className="ru-todo-toprow">
                        <span className="ru-todo-kind" style={{ color: src.c, background: src.bg }}><Icon name={src.icon} size={11} color={src.c} />{src.label}</span>
                        <span className="rg-mode-chip" style={{ color: mode.c, background: mode.bg }}><Icon name={mode.icon} size={11} color={mode.c} />{mode.label}</span>
                        <span className="ru-todo-t">{r.t}</span>
                      </div>
                      <div className="ru-todo-why">{r.pendingWhy}</div>
                      <div className="ru-todo-meta"><span>规则内容：{r.s}</span></div>
                      <div className="ru-todo-meta">
                        <span><Icon name="clock" size={11} color="var(--text-400)" style={{ verticalAlign: '-2px', marginRight: 3 }} />提交于 {r.pendingSince}</span>
                      </div>
                      {dismissArm === r.id ? (
                        <div className="rg-dismiss">
                          <label className="t-caption" style={{ fontWeight: 500, color: 'var(--text-700)' }}>驳回理由<span style={{ color: 'var(--danger)' }}> *</span></label>
                          <textarea className="rg-dismiss-ta" value={dismissReason} onChange={e => setDismissReason(e.target.value)} placeholder="说明为何不让该规则变更生效——理由会随决策写入留痕，退回来源（AI 自主进化 / 决策显性化）…" />
                          <div className="ru-todo-acts" style={{ marginTop: 10 }}>
                            <Button variant="danger" size="sm" icon="x" onClick={() => dismissRule(r.id)} disabled={!dismissReason.trim()}>确认驳回</Button>
                            <Button variant="text" size="sm" onClick={() => { setDismissArm(null); setDismissReason(''); }}>取消</Button>
                          </div>
                        </div>
                      ) : (
                        <div className="ru-todo-acts">
                          <Button variant="primary" size="sm" icon="check" onClick={() => ratifyRule(r.id)}>确认生效</Button>
                          <Button variant="secondary" size="sm" icon="file-search" onClick={() => setActiveRule(r)}>查看详情</Button>
                          <Button variant="secondary" size="sm" onClick={() => { setDismissArm(r.id); setDismissReason(''); }}>驳回</Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* 规则库 —— 按作用方式可筛，每条显式三维 */}
          <div className="rg-lib">
            <div className="rg-lib-head">
              <span className="t"><Icon name="book-check" size={17} color="var(--blue-primary)" />规则库</span>
              <span className="s">{ratifiedN}/{RULES.length} 已确认</span>
              <div className="ru-filters">
                {MODE_TABS.map(t => <button key={t.id} className="ru-filter" data-on={modeFilter === t.id} onClick={() => setModeFilter(t.id)}>{t.label}</button>)}
              </div>
            </div>
            {shownRules.map(r => {
              const isPending = r.pending && !ratified[r.id];
              const src = RULE_SOURCE[r.source];
              const mode = RULE_MODE[r.mode];
              const scope = RULE_SCOPE[r.scope];
              return (
                <button className="ru-rule-btn" key={r.id} data-pending={isPending} onClick={() => setActiveRule(r)}>
                  <span className="ru-rule-ico"><Icon name={r.ico} size={16} color="var(--blue-primary)" /></span>
                  <div className="ru-rule-main">
                    <div className="ru-rule-t">{r.t}{r.system && <span className="rg-sys-tag"><Icon name="lock" size={10} color="var(--text-400)" />系统底座</span>}</div>
                    <div className="ru-rule-s">{r.s}</div>
                    <div className="ru-rule-foot">
                      <span className="rg-mode-chip" style={{ color: mode.c, background: mode.bg }}><Icon name={mode.icon} size={11} color={mode.c} />{mode.label}</span>
                      <span className="rg-scope-chip"><Icon name={scope.icon} size={11} color="var(--text-500)" />{scope.label}</span>
                      <span className={`ru-rule-src ${r.source}`}><Icon name={src.icon} size={11} color={r.source === 'auto' ? 'var(--ai)' : r.source === 'decision' ? 'var(--blue-primary)' : 'var(--text-500)'} />{src.label}</span>
                      {isPending
                        ? <span className="ru-rule-status pending"><Icon name="clock" size={11} color="var(--warning)" />待你确认</span>
                        : <span className="ru-rule-status ratified"><Icon name="circle-check" size={11} color="var(--success)" />已生效</span>}
                    </div>
                  </div>
                  <span className="ru-rule-cta"><Icon name="chevron-right" size={16} color="var(--text-400)" /></span>
                </button>
              );
            })}
          </div>
        </>
      )}

      <RuleDrawer rule={activeRule} ratified={activeRule ? !!ratified[activeRule.id] : false} onClose={() => setActiveRule(null)} onNavigate={onNavigate} onRatify={(id) => ratifyRule(id)} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

Object.assign(window, { RulesGovernance });
