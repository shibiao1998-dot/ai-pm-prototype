/* ============================================================
   需求提交入口（pages_funnel_submit.jsx）
   ------------------------------------------------------------
   文件定位：
     全平台**唯一**的需求提交入口。两个调用点、一个池：
       ① 总入口官网（Portal 右上角「提交需求」）
       ② 全站反馈按钮（FeedbackEntry）—— 站内任意页面，自动带所在模块
     入口刻意放在项目结构之外：投递人不需要（也不该）先判断归属，
     否则 AI 定性就没有存在意义。归属方向是**可选提示**，AI 可推翻。

   为什么是结构化表单而不是一个大文本框：
     需求要能被 AI 判「有效性 / 类型 / 归属」，还要能进 DS-11 五维前置分析
     （战略契合 / 方向明确 / 可达成 / 项目可行 / 资源就绪）。这几维分别依赖
     「背景与目的」「使用场景」「期望达成的效果」——把它们拆成字段，AI 才判得动；
     混在一段自由文本里，多半会被定性为「信息不足」再回问一轮。

   界面结构（无编号分节，只有字段 + 细分隔线）：
     · 需求内容 —— 需求标题【必填】/ 需求详情【必填】/ 使用场景 / 背景与目的 / 期望达成的效果
       「需求详情」鼓励自然语言，不套格式、不写方案；结构化整理交给后续 AI 处理。
     · 需求信息 —— 需求方（恒为当前登录用户，只读，不提供代提）/ 提交时间（系统读取，只读）/ 附件与链接
     · 提给哪个项目 —— 一个搜索框，同时接受项目集 / 母项目 / 子项目；默认「不确定 · 交给 AI 判」。
       选到具体项目 → 直接进该项目的需求池（零中转）；只选项目集或不选 → 进**定性中**：
       AI 直接和提出人把归属与口径问清楚，问不到人 / 问了没人回就自己收口，不进任何管理队列。

   标注口径（#419 评审约定）：
     必填只用一个红点（.rf-req），非必填不加任何字样；解释不常驻正文，
     一律收进 HelpTip（悬停即显、离开即消失）。正文越少越好读。

   数据来源 / 写入：rfPush（pages_funnel_data.jsx），入池即 stage='inbox'。
   ⚠后端契约：真实实现 POST /api/projects/{pid}/requirements
     · 请求体禁止额外字段；title / source_unique_id / source_type 必填非空
     · content 必填但允许空串；proposed_at 必传但允许 null，非空须带时区
     · source_unique_id 全局唯一：首次创建返回 201（created=true），更新返回 200
     · 以下为本设计新增、后端**尚未有**的字段，需补迁移与契约：
       scenario / background / expected（结构化正文）、attachments（附件表）、
       hint_target_level + hint_target_id（归属提示，可到项目粒度）
     · proposer_id / proposer_name 由服务端按会话解析，前端不可伪造
       （当前后端仅在 BCS 同步路径回填，人工投递路径需补）

   页面契约：
     上游 · Portal / FeedbackEntry 调用；
     下游 · 写入需求池后由「需求定性 Agent」接手（inbox → qualified）。
   状态机：compose 填写 → running AI 定性中 → done 展示定性与归属建议
   ============================================================ */

/* AI 定性过程的可见步骤：让「AI 在判什么」对投递人透明，
   而不是提交后一句「已收到」就结束。四步对应定性三问 + 归属。 */
const RF_SUBMIT_STEPS = [
'读需求，判断是否为有效需求…',
'与已有需求比对，检查是否重复…',
'匹配项目集三根基（理想化状态 / 目标用户 / 核心价值）…',
'给出归属建议，写入需求池…'];


/* 附件大小的人话化。 */
function rfSize(n) {
  if (!n) return '';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}

/* ---------- 「提给哪个项目」级联选择器 ----------
   为什么是级联而不是平铺：项目集 5 个、项目 22 个，平铺一屏塞不下也看不出层级；
   而「提给哪个项目」本身就是**逐层收窄**的判断（项目集 → 母项目 → 子项目），
   交互该跟着这个结构走。复用全站 PortfolioPicker 的 st-pf-* 视觉语言，只加：
     ① 顶部搜索行 —— 输入即跨层模糊搜索（级联的快捷通道，清空即回级联）
     ② 三列联动 —— 选左列筛右列；**点到哪一层就以那一层为提示**，不必选到底
     ③ 底部已选路径条 —— 让「选到了哪一层」一眼可见
   选得越细，AI 要判的层级越少（子项目 → 项目集/母项目由项目树确定性上卷）。
   props：value = {level,id,name} | null（null = 不确定）；onChange(next)
         projectOnly —— 只能选具体项目（母/子），隐去「不确定」与项目集可选态。 */
function RfTargetPicker({ value, onChange, projectOnly }) {
  const [open, setOpen] = React.useState(false);
  const [kw, setKw] = React.useState('');
  /* 级联的两个游标：当前展开的项目集 / 母项目。与 value 解耦 ——
     用户可以只是「展开看看」而不改选中值。 */
  const [colPf, setColPf] = React.useState(null);
  const [colParent, setColParent] = React.useState(null);
  /* flipUp：向上展开。「提给哪个项目」是表单最后一个字段，向下展开必被对话框滚动容器裁掉，
     所以打开时量一次触发器位置——位于容器下半部就翻转。不用 scrollIntoView（项目约定禁用）。 */
  const [flipUp, setFlipUp] = React.useState(false);
  const boxRef = React.useRef(null);
  React.useEffect(() => {refreshIcons();});
  React.useEffect(() => {
    if (!open) return;
    const h = (e) => {if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);};
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  /* 打开时决定展开方向：触发器底边超过滚动容器可视区中线 → 向上展开。 */
  React.useEffect(() => {
    if (!open || !boxRef.current) return;
    const scroller = boxRef.current.closest('.rf-submit-b') || boxRef.current.closest('.drawer-body');
    if (!scroller) return;
    const b = boxRef.current.getBoundingClientRect(), s = scroller.getBoundingClientRect();
    setFlipUp(b.bottom > s.top + s.height / 2);
  }, [open]);
  /* 打开时把游标对齐到当前选中值，用户能看到自己选在哪 */
  React.useEffect(() => {
    if (!open || !value) return;
    const t = rfTargetById(value.level, value.id);
    if (!t) return;
    setColPf(t.pfId);
    setColParent(value.level === 'child' ? t.parentId : value.level === 'parent' ? t.id : null);
  }, [open]);

  const lv = value ? RF_TARGET_LEVELS[value.level] : null;
  const isOn = (t) => !!value && value.level === t.level && value.id === t.id;
  /* 选中即生效并关闭 —— 不必选到底，停在哪一层就是提示的粒度 */
  const pick = (t) => {onChange({ level: t.level, id: t.id, name: t.name });setOpen(false);setKw('');};
  /* 展开某一层：同时把它设为选中值（点了就是选了），并把下一列的游标清空 */
  const openPf = (t) => {setColPf(t.id);setColParent(null);if (!projectOnly) onChange({ level: 'pf', id: t.id, name: t.name });};
  const openParent = (t) => {setColParent(t.id);onChange({ level: 'parent', id: t.id, name: t.name });};

  const parents = colPf ? rfParentsOfPf(colPf) : [];
  const children = colParent ? rfChildrenOfParent(colParent) : [];
  const searching = kw.trim().length > 0;
  /* projectOnly（人工指定落点）：必须落到具体项目，停在项目集等于没定。
     所以隐去「不确定」哨兵项与搜索结果里的项目集分组，项目集列只能用于展开。 */
  const groups = searching ? rfTargetSearch(kw).filter((g) => !projectOnly || g.level !== 'pf') : [];
  /* 已选路径：项目集 › 母项目 › 子项目，缺的层不显示 */
  const path = (() => {
    if (!value) return null;
    const t = rfTargetById(value.level, value.id);
    if (!t) return [value.name];
    const out = [];
    if (t.pfId) out.push((RF_PF_MAP[t.pfId] || {}).name || t.pfId);
    if (t.level === 'child') {
      const mother = rfTargetById('parent', t.parentId);
      if (mother) out.push(mother.name);
    }
    if (t.level !== 'pf') out.push(t.name);
    return out;
  })();

  const Opt = ({ t, onClickRow, expandable, expanded }) => (
    <button className="st-pf-opt" data-on={isOn(t)} onClick={() => onClickRow(t)}>
      <span className="st-pf-opt-main">
        <span className="st-pf-opt-name">{t.name}</span>
        <span className="st-pf-opt-sub">{t.sub}</span>
      </span>
      <span className="st-pf-opt-mark">
        {isOn(t) && <Icon name="check" size={15} color="var(--blue-primary)" />}
        {expandable && <Icon name="chevron-right" size={14} color={expanded ? 'var(--blue-primary)' : 'var(--text-400)'} />}
      </span>
    </button>);


  return (
    <div className="st-pf-pick" ref={boxRef}>
      <button className="st-pf-btn" data-on={!!value} data-new={!value} data-empty={!value}
      onClick={() => setOpen((o) => !o)}>
        <Icon name={value ? lv.icon : projectOnly ? 'crosshair' : 'sparkles'} size={15}
      color={value ? 'var(--blue-primary)' : projectOnly ? 'var(--text-400)' : 'var(--ai)'} />
        <span className="st-pf-label">{value ? value.name : projectOnly ? '选一个项目' : '不确定 · 交给 AI 判'}</span>
        {value && <span className="st-pf-owner">{lv.label}</span>}
        <Icon name="chevron-down" size={14} color="var(--text-400)" />
      </button>
      {open &&
      <div className="st-pf-menu rf-tp-menu" data-up={flipUp}>
          <div className="rf-tp-search">
            <Icon name="search" size={13} color="var(--text-400)" />
            <input value={kw} onChange={(e) => setKw(e.target.value)} autoFocus
          placeholder="搜项目集或项目名，也可以在下面逐层选" />
            {searching && <button className="rf-me-alt" onClick={() => setKw('')}>回到逐层选</button>}
          </div>

          {!projectOnly &&
          <button className="st-pf-opt st-pf-opt-new" data-on={!value}
        onClick={() => {onChange(null);setColPf(null);setColParent(null);setOpen(false);setKw('');}}>
            <Icon name="sparkles" size={14} color="var(--ai)" />
            <span className="st-pf-opt-main">
              <span className="st-pf-opt-name">不确定 · 交给 AI 判</span>
              <span className="st-pf-opt-sub">AI 按项目集三根基与项目目标匹配落点</span>
            </span>
            <span className="st-pf-opt-mark">{!value && <Icon name="check" size={15} color="var(--ai)" />}</span>
          </button>}

          {searching ?
        /* 搜索态：跨层平铺结果（级联的快捷通道） */
        <div className="rf-tp-flat">
              {groups.length === 0 ?
          <div className="rf-tp-none">没有匹配的项目集或项目</div> :
          groups.map((g) =>
          <React.Fragment key={g.level}>
                    <div className="rf-tp-grp">
                      <Icon name={RF_TARGET_LEVELS[g.level].icon} size={11} color="var(--text-400)" />
                      {RF_TARGET_LEVELS[g.level].label}
                    </div>
                    {g.items.map((t) => <Opt key={t.level + t.id} t={t} onClickRow={pick} />)}
                  </React.Fragment>
          )}
            </div> :

        /* 级联态：三列联动，选左列筛右列 */
        <div className="rf-tp-cols">
              <div className="rf-tp-col">
                <div className="rf-tp-colh"><Icon name="layers" size={11} color="var(--text-400)" />项目集</div>
                {RF_PORTFOLIOS.map((p) =>
            <Opt key={p.id} expandable expanded={colPf === p.id}
            t={{ level: 'pf', id: p.id, name: p.name, sub: '负责人 ' + p.owner }}
            onClickRow={openPf} />
            )}
              </div>
              <div className="rf-tp-col" data-empty={!colPf}>
                <div className="rf-tp-colh"><Icon name="compass" size={11} color="var(--text-400)" />母项目</div>
                {!colPf ?
            <div className="rf-tp-none">先选左边的项目集</div> :
            parents.length === 0 ?
            <div className="rf-tp-none">该项目集下暂无母项目</div> :
            parents.map((t) =>
            <Opt key={t.id} t={t} expandable expanded={colParent === t.id} onClickRow={openParent} />
            )}
              </div>
              <div className="rf-tp-col" data-empty={!colParent}>
                <div className="rf-tp-colh"><Icon name="box" size={11} color="var(--text-400)" />子项目 · 不可选</div>
                {/* 第三列只读：需求只提给母项目。子项目是执行型的，它接的是母项目规划后
                    派下来的事务，不重新判一遍需求。保留这一列而不是直接删掉，是为了让投递人
                    看得到「我想提的那个子项目在哪个母项目下」。 */}
                {!colParent ?
            <div className="rf-tp-none">选中母项目后，这里列出它下面的子项目</div> :
            children.length === 0 ?
            <div className="rf-tp-none">该母项目下暂无子项目</div> :
            <>
                  {children.map((t) =>
              <div className="st-pf-opt" data-off="true" key={t.id}>
                      <span className="st-pf-opt-main">
                        <span className="st-pf-opt-name">{t.name}</span>
                        <span className="st-pf-opt-sub">{t.sub}</span>
                      </span>
                    </div>
              )}
                  <div className="rf-tp-none">需求提到母项目就行 —— 由它规划后再派给子项目执行。</div>
                </>}
              </div>
            </div>
        }

          {path &&
        <div className="rf-tp-path">
              <Icon name="check-circle-2" size={12} color="var(--success)" />
              已选：
              {path.map((n, i) =>
          <React.Fragment key={i}>
                  {i > 0 && <span className="ar">›</span>}
                  {i === path.length - 1 ? <b>{n}</b> : <span>{n}</span>}
                </React.Fragment>
          )}
              <span className="ar">·</span>{lv.label}
            </div>
        }
        </div>
      }
    </div>);

}

/* ---------- 表单字段外壳 Field ----------
   标注口径（#419 评审约定）：必填只用一个红点；非必填不加任何字样；
   解释不常驻正文，一律收进 HelpTip（悬停即显、离开即消失）——正文越少越好读。
   ⚠必须定义在模块作用域：若写在 RequirementSubmit 内部，每次 render 都是新的函数标识，
     React 会卸载重挂整棵子树，RfTargetPicker 的展开状态会被清掉（菜单一点就闪关）。
   props：label 标签；req 必填（红点）；tip 悬停说明；children 控件 */
function RfField({ label, req, tip, children }) {
  return (
    <div className="rf-fld">
      <label>
        {req && <i className="rf-req" title="必填" />}
        {label}
        {tip && <HelpTip text={tip} />}
      </label>
      {children}
    </div>);

}

/* ---------- 提交需求弹层 ----------
   props：
     onClose  关闭
     onDone   投递完成回调（拿到入池后的 Requirement）
     module   来源模块名（FeedbackEntry 调用时自动带，用于留痕）
     source   来源类型：'portal'（官网）｜'feedback'（站内反馈） */
function RequirementSubmit({ onClose, onDone, module, source = 'portal' }) {
  const [phase, setPhase] = React.useState('compose'); // compose | running | done
  /* 需求内容：标题 + 详情必填，其余三段选填 */
  const [title, setTitle] = React.useState('');
  const [content, setContent] = React.useState('');
  const [scenario, setScenario] = React.useState('');
  const [background, setBackground] = React.useState('');
  const [expected, setExpected] = React.useState('');
  /* 需求信息：需求方 = 当前登录用户（系统需登录，谁提交就是谁，不提供代提） */
  const me = window.currentUser && window.currentUser() || {};
  const [atts, setAtts] = React.useState([]);
  const [linkDraft, setLinkDraft] = React.useState('');
  /* 归属提示：null = 不确定，交给 AI 判（默认） */
  const [target, setTarget] = React.useState(null);
  /* 处理通道：funnel 规划承接（默认）｜direct 直通执行（过渡通道，原文打包直进事务池） */
  const [mode, setMode] = React.useState('funnel');
  const [step, setStep] = React.useState(0);
  const [item, setItem] = React.useState(null);
  const timers = React.useRef([]);
  const fileRef = React.useRef(null);
  /* 提交时间：系统在打开表单时记一次，提交时以入池时间为准（此处只作展示） */
  const openedAt = React.useRef(new Date().toISOString());

  React.useEffect(() => {refreshIcons();});
  /* Esc 关闭：依赖 phase（running 时不允许关）。
     ⚠定时器清理不能放这个 effect —— phase 切到 running 时它的 cleanup 会清掉刚排的定时器。 */
  React.useEffect(() => {
    const h = (e) => {if (e.key === 'Escape' && phase !== 'running') onClose();};
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [phase, onClose]);
  React.useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /* 必填：标题 + 详情。标题是后端硬约束（title 非空）；详情是 AI 定性的最低输入，
     没有它几乎必然被判「信息不足」再回问一轮，所以在前端就拦住。 */
  /* 直通执行必须选定一个具体母项目：事务要落进某个项目的执行事务池，没有「待落点」可去。 */
  const directReady = mode !== 'direct' || (target && target.level === 'parent');
  const canSubmit = title.trim().length > 0 && content.trim().length > 0 && directReady;
  /* 完整度：五段内容填了几段。AI 定性置信度与此强相关，所以显式告诉投递人。 */
  const filled = [title, content, scenario, background, expected].filter((s) => s.trim()).length;

  /* 附件：本地演示只记录文件名与大小，不做真实上传。
     ⚠后端契约：真实需要对象存储直传 + 返回可访问 url，并对类型/大小做白名单校验。 */
  const addFiles = (fl) => {
    const next = [...fl].map((f) => ({ kind: 'file', name: f.name, size: f.size }));
    setAtts((a) => [...a, ...next]);
  };
  /* 链接：粘贴即校验协议，非法不入列（与详情页外链同一把关口径）。 */
  const addLink = () => {
    const safe = rfSafeHref(linkDraft.trim());
    if (!safe) return;
    setAtts((a) => [...a, { kind: 'link', name: linkDraft.trim(), url: safe }]);
    setLinkDraft('');
  };

  const submit = () => {
    if (!canSubmit) return;
    /* 直通执行：没有 AI 定性步骤可演 —— 打包是逐字段映射，即刻派发即刻完成 */
    if (mode === 'direct') {
      setPhase('running');setStep(0);
      timers.current.push(setTimeout(() => {
        const it = rfPushDirect({
          title: title.trim(), content: content.trim(),
          detail: scenario.trim() || background.trim() || expected.trim() ?
          { scenario: scenario.trim(), background: background.trim(), expected: expected.trim() } : null,
          attachments: atts,
          proposerId: window.CURRENT_USER_ID || null, proposerName: me.name || null,
          sourceType: source, hintTarget: target
        });
        setItem(it);setPhase('done');
        onDone && onDone(it);
      }, 900));
      return;
    }
    setPhase('running');setStep(0);
    RF_SUBMIT_STEPS.forEach((_, i) => {
      if (i === 0) return;
      timers.current.push(setTimeout(() => setStep(i), i * 900));
    });
    timers.current.push(setTimeout(() => {
      const it = rfPush({
        title: title.trim(), content: content.trim(),
        detail: scenario.trim() || background.trim() || expected.trim() ?
        { scenario: scenario.trim(), background: background.trim(), expected: expected.trim() } : null,
        attachments: atts,
        /* 系统需登录才能用：谁提交就是谁，不提供代提。
           ⚠后端契约：proposer_id / proposer_name 应由服务端按会话解析，前端不可伪造。 */
        proposerId: window.CURRENT_USER_ID || null,
        proposerName: me.name || null,
        sourceType: source, hintTarget: target, module
      });
      setItem(it);setPhase('done');
      onDone && onDone(it);
    }, RF_SUBMIT_STEPS.length * 900 + 300));
  };

  return (
    <div className="rf-mask" onClick={(e) => {if (e.target === e.currentTarget && phase !== 'running') onClose();}}>
      <div className="rf-submit rf-submit-wide" role="dialog" aria-modal="true">
        <div className="rf-submit-h">
          <span className="ico"><Icon name={phase === 'done' ? 'check-circle-2' : 'clipboard-pen-line'} size={17}
            color={phase === 'done' ? 'var(--success)' : 'var(--blue-primary)'} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="t-h3">{phase === 'done' ?
        (item && item.mode === 'direct' ? '已直通执行事务池' :
        item && item.projectId ? '已进入项目需求池' : '已提交 · AI 开始定性') : '提交需求'}
              {phase === 'compose' && <HelpTip w={250}
              text="归到哪个项目、算不算有效需求，都由 AI 判定。填得越完整判得越准；只填标题和详情也能提交。" />}
            </div>
            {phase !== 'compose' &&
            <div className="t-caption">{phase === 'running' ? '正在判定，请稍候' : '后续进展会在需求漏斗池里可查'}</div>}
          </div>
          {phase === 'compose' &&
          <span className="rf-filled" data-ok={filled >= 4}>
              <Icon name={filled >= 4 ? 'check-circle-2' : 'circle-dashed'} size={12} />完整度 {filled}/5
            </span>}
          {phase !== 'running' && <Button variant="ghost" size="sm" icon="x" onClick={onClose} />}
        </div>

        <div className="rf-submit-b">
          {phase === 'compose' && <>
            {/* 需求内容：标题 + 详情必填，其余三段选填 */}
            <div className="rf-sec">
              <RfField label="需求标题" req>
                <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={256}
                placeholder="一句话说清你要什么" autoFocus />
              </RfField>
              <RfField label="需求详情" req
              tip="用平常说话的方式写就行，不用套格式、不用写方案。写清「现在怎样、希望怎样」，剩下的交给 AI 整理。">
                <textarea rows={4} value={content} onChange={(e) => setContent(e.target.value)}
                placeholder="描述你的想法：现在怎样，希望怎样" />
              </RfField>
              <div className="rf-fld-2">
                <RfField label="使用场景" tip="什么时候、谁、在哪一步会用到。">
                  <textarea rows={3} value={scenario} onChange={(e) => setScenario(e.target.value)}
                  placeholder="什么时候、谁会用到" />
                </RfField>
                <RfField label="背景与目的" tip="为什么现在提，不做会怎样。">
                  <textarea rows={3} value={background} onChange={(e) => setBackground(e.target.value)}
                  placeholder="为什么现在提" />
                </RfField>
              </div>
              <RfField label="期望达成的效果"
              tip="做完之后应该变成什么样。这条是 AI 判断「能不能做成、怎么算做完」的依据，能给出结果的说法最好。">
                <textarea rows={2} value={expected} onChange={(e) => setExpected(e.target.value)}
                placeholder="做完之后应该变成什么样" />
              </RfField>
            </div>

            {/* 需求信息：需求方与提交时间都由系统读取，只读展示，不给改 */}
            <div className="rf-sec">
              <div className="rf-fld-2">
                <RfField label="需求方">
                  <div className="rf-me">
                    <span className="av">{(me.name || '你').slice(0, 1)}</span>
                    <span className="n">{me.name || '当前登录用户'}</span>
                    {me.title && <span className="t">{me.title}</span>}
                  </div>
                </RfField>
                <RfField label="提交时间">
                  <div className="rf-ro"><Icon name="clock" size={13} color="var(--text-400)" />
                    {rfLocalTime(openedAt.current)}</div>
                </RfField>
              </div>
              <RfField label="附件与链接" tip="截图、录音、表格、外部文档都可以。链接会先校验协议再收。">
                <div className="rf-att">
                  {atts.map((a, i) =>
                  <span className="rf-att-i" key={i}>
                      <Icon name={a.kind === 'file' ? 'paperclip' : 'link'} size={12} color="var(--text-400)" />
                      <span className="n">{a.name}</span>
                      {a.size ? <span className="s mono">{rfSize(a.size)}</span> : null}
                      <button onClick={() => setAtts((x) => x.filter((_, j) => j !== i))} aria-label="移除">
                        <Icon name="x" size={11} color="var(--text-400)" />
                      </button>
                    </span>
                  )}
                  <button className="rf-att-add" onClick={() => fileRef.current && fileRef.current.click()}>
                    <Icon name="paperclip" size={12} />上传附件
                  </button>
                  <input ref={fileRef} type="file" multiple style={{ display: 'none' }}
                  onChange={(e) => {addFiles(e.target.files);e.target.value = '';}} />
                </div>
                <div className="rf-link-row">
                  <input value={linkDraft} onChange={(e) => setLinkDraft(e.target.value)}
                  onKeyDown={(e) => {if (e.key === 'Enter') {e.preventDefault();addLink();}}}
                  placeholder="粘贴链接后回车，例 https://…" />
                  <Button variant="secondary" size="sm" icon="plus"
                  disabled={!rfSafeHref(linkDraft.trim())} onClick={addLink}>加链接</Button>
                </div>
              </RfField>
            </div>

            {/* 处理通道：规划承接（默认）｜直通执行（过渡通道）。
                直通 = 提出人自己判断这是一件完整独立的事：原文打包（零 AI 预处理）
                直进执行事务池，无交互派发 AI 员工平台，产出直接返回 —— 不定性、不动目标。 */}
            <div className="rf-sec">
              <RfField label="怎么处理"
              tip="规划承接：进母项目需求漏斗池，AI 定性、判该不该做、承接目标后拆事务。直通执行：跳过全部规划环节，原文打包成一条独立事务直接执行，产出直接返回给你。">
                <div className="rf-cl-opts rf-mode-opts">
                  <button className="rf-cl-opt" data-on={mode === 'funnel'} onClick={() => setMode('funnel')}>
                    <span className="rf-cl-opt-main">
                      <span className="n"><Icon name="filter" size={13} color="var(--blue-primary)" />规划承接<em className="rf-mode-tag">默认</em></span>
                      <span className="w">进母项目需求漏斗池：AI 定性 → 判该不该做 → 承接目标 → 拆事务派发。</span>
                    </span>
                    {mode === 'funnel' && <Icon name="check" size={16} color="var(--blue-primary)" />}
                  </button>
                  <button className="rf-cl-opt" data-on={mode === 'direct'} onClick={() => setMode('direct')}>
                    <span className="rf-cl-opt-main">
                      <span className="n"><Icon name="zap" size={13} color="var(--warning)" />直通执行<em className="rf-mode-tag" data-w="true">过渡通道</em></span>
                      <span className="w">原文打包成一条独立事务（不经任何 AI 预处理），直进执行事务池、无交互派发 AI 员工平台，产出直接返回给你。不定性、不挂目标、不影响规划。</span>
                    </span>
                    {mode === 'direct' && <Icon name="check" size={16} color="var(--warning)" />}
                  </button>
                </div>
              </RfField>
            </div>

            {/* 提给哪个项目：可选提示，默认「不确定」；解释收进 HelpTip 不常驻 */}
            <div className="rf-sec">
              <RfField label="提给哪个项目"
              tip="选到具体项目 → 直接进那个项目的需求池，由该项目 AI 判该不该做。只选项目集或不选 → AI 帮你定落点；判不动会发消息回问你一个问题。">
                <RfTargetPicker value={target} onChange={setTarget} />
              </RfField>
            </div>
          </>}

          {phase === 'running' && mode === 'direct' &&
          <div className="rf-run">
              <div className="rf-run-i" data-s="doing">
                <span className="d"><Icon name="package" size={12} /></span>
                原文打包中（不调用任何 AI 预处理），即将无交互派发 AI 员工平台…
              </div>
            </div>}
          {phase === 'running' && mode !== 'direct' &&
          <div className="rf-run">
              {RF_SUBMIT_STEPS.map((s, i) =>
            <div className="rf-run-i" key={i} data-on={i <= step}>
                  {i === step ? <span className="sp" /> :
              i < step ? <Icon name="check" size={14} color="var(--success)" /> :
              <Icon name="circle" size={14} color="var(--border-300)" />}
                  {s}
                </div>
            )}
            </div>}

          {phase === 'done' && item && <>
            <div className="rf-run-res">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="rf-mini" style={{ background: RF_STAGES[item.stage].bg, color: RF_STAGES[item.stage].c }}>
                  <Icon name={RF_STAGES[item.stage].icon} size={11} />{RF_STAGES[item.stage].label}
                </span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-500)' }}>{item.id}</span>
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-900)' }}>{item.title}</div>
              {/* 直通结果：已打包成独立事务，无交互派发；不定性、不挂目标 */}
              {item.mode === 'direct' ? (
                <div style={{ fontSize: 13, lineHeight: '20px', color: 'var(--text-700)' }}>
                  已原文打包为独立事务 <b className="mono">{item.direct.taskId}</b>，进入 <b>{rfProjName(item.projectId)}</b> 的执行事务池，
                  并无交互派发 AI 员工平台。
                  <span style={{ color: 'var(--text-500)' }}>不做定性、不挂目标、不影响规划；产出返回后会通知你，进展在「我的需求」里看。</span>
                </div>
              ) : item.projectId ? (
                <div style={{ fontSize: 13, lineHeight: '20px', color: 'var(--text-700)' }}>
                  已直接进入 <b>{rfProjName(item.projectId)}</b> 的需求池。
                  <span style={{ color: 'var(--text-500)' }}>接下来由该项目专属 AI 判该不该做、排什么优先级。</span>
                </div>
              ) : (
                <div style={{ fontSize: 13, lineHeight: '20px', color: 'var(--text-700)' }}>
                  你没指定具体项目，这条先进入定性。
                  <span style={{ color: 'var(--text-500)' }}>
                    AI 会在{target ? '「' + target.name + '」范围内' : '全平台'}判归属；判不动时直接来问你，答完就落进对应项目。进展在「我的需求」里看。
                  </span>
                </div>
              )}
              {/* 生命周期说明按通道分：规划承接讲项目内闭环；直通讲三步返回，不提定性与目标 */}
              <div style={{ fontSize: 12, color: 'var(--text-500)' }}>
                {item.mode === 'direct' ?
            '直通三步：信息打包（原文，零 AI 预处理）→ 无交互派发 AI 员工平台 → 产出直接返回给你。' :
            '项目内闭环：该不该做 → 排优先级 → 定承接目标与事务 → 执行 → 验收回灌。每一段都由 AI 推进。'}
              </div>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-400)', textWrap: 'pretty' }}>
              {item && item.mode === 'direct' ?
          '全程无交互：中途不会问你任何问题，产出返回后通过消息通知你。' :
          'AI 判不准时会直接来问你，一次只问一个问题；问不到人或你没回，它会自己给结论并说明理由，不会转给人工排队。'}
            </div>
          </>}
        </div>

        <div className="rf-submit-f">
          {phase === 'compose' && <>
            <span style={{ fontSize: 12, color: 'var(--text-400)', flex: 1, textWrap: 'pretty' }}>
              {title.trim() && content.trim() && !directReady ? '直通执行要落进某个项目的执行事务池 —— 请在上面选定一个母项目' :
          !canSubmit ? '需求标题与需求详情为必填' :
          mode === 'direct' ? '提交即打包派发，中途不会有任何交互' :
          filled >= 4 ? 'AI 大概率能一次判准归属' : ''}
            </span>
            <Button variant="ghost" size="sm" onClick={onClose}>取消</Button>
            <Button variant="primary" size="sm" icon="send" disabled={!canSubmit} onClick={submit}>提交需求</Button>
          </>}
          {phase === 'running' &&
          <span style={{ fontSize: 12, color: 'var(--text-500)' }}>{mode === 'direct' ? '正在打包派发，请不要关闭。' : '正在写入需求池，请不要关闭。'}</span>}
          {phase === 'done' && <>
            <span style={{ flex: 1 }} />
            <Button variant="secondary" size="sm" onClick={() => {
              setPhase('compose');setTitle('');setContent('');setScenario('');setBackground('');
              setExpected('');setAtts([]);setTarget(null);setItem(null);
            }}>再提一条</Button>
            <Button variant="primary" size="sm" onClick={onClose}>完成</Button>
          </>}
        </div>
      </div>
    </div>);

}

Object.assign(window, { RequirementSubmit, RfTargetPicker, RF_SUBMIT_STEPS, rfSize });