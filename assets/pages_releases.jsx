/* ============================================================
   平台级 · 发布更新履历（releases）
   ------------------------------------------------------------
   页面契约：
   · 上游：生产环境部署成功事件 → 系统自动入库一条履历 → AI 生成可读摘要；
           首页右上角「最新更新」点入（window.__openLatestRelease 标志自动展开最近一条）。
   · 下游：详情「技术追溯」区的关联 PR / Issue / commit 外链占位（url）。
   · 数据流：部署成功事件入库(generating) → AI 摘要生成 → success | failed（可重试，失败不阻塞、不丢记录）。
   · 后端契约点：⚠ BE-22 —— 发布成功事件入库 + AI 摘要生成 + 列表 GET / 详情 / 编辑 API。

   canon 不变量（PM-06 口径）：
     · 自动生成，无草稿 / 待发布 / 人工确认；仅记录「生产部署成功」。
     · 不出现失败部署 / 测试 / 预发 / 回滚 / 审批 / 手工增删入口。
     · 摘要标注可追溯来源；技术追溯为辅，默认折叠。
     · 全部登录用户可读；仅管理者可编辑文案（技术字段始终只读）。

   风格 / 组件复用：套用知识库页（pages_b7_knowledge）的「条目卡片 + 来源链 + 折叠详情」
     视觉语汇（.kb-item 基座 + doc_kit 拼装详情），不另造一套卡片组件。
   ============================================================ */

/* ---------- 数据模型（JSDoc）----------
   @typedef {Object} ReleaseHistory
   @property {string}  id                发布履历编号（如 REL-2026-0042）
   @property {string}  title             发布标题（AI 生成 · 管理者可编辑）
   @property {string}  summary           可读摘要，2-4 句（AI 生成 · 可编辑）
   @property {Highlight[]} highlights     关键更新点，3-6 条（可编辑）
   @property {string[]} impact_areas      影响范围标签（可编辑）
   @property {string}  value_note        「对用户 / 领导的可感知价值」段（可编辑 · 补充说明）
   @property {'production'} environment   部署环境，恒为 production（只读）
   @property {string}  deployed_at        生产发布时间（只读）
   @property {string}  deploy_event_id    部署事件 ID（只读 · 技术追溯）
   @property {string}  head_sha           本次发布 head SHA（只读）
   @property {string}  base_sha           上次发布 base SHA（只读）
   @property {string}  api_image          API 镜像 tag（只读）
   @property {string}  web_image          Web 镜像 tag（只读）
   @property {string}  generated_by       摘要生成方（如「发布摘要 Agent」）
   @property {GenStatus} generation_status 摘要生成态 ∈ {generating, success, failed}
   @property {SourceRef[]} source_refs     可追溯来源（PR / Issue / commit）
   @property {?string} edited_by          最后编辑人（管理者）
   @property {?string} edited_at          最后编辑时间
   @property {boolean} is_first           是否为「首次记录」

   @typedef {Object} Highlight
   @property {'功能变化'|'体验优化'|'规则调整'|'后台能力'} kind 关键更新点四类
   @property {string} text  更新点文案

   @typedef {Object} SourceRef
   @property {'pr'|'issue'|'commit'} type  来源类型
   @property {string} id     编号（如 #1284 / a1c3f9e）
   @property {string} title  标题
   @property {string} url    外链占位

   @typedef {'generating'|'success'|'failed'} GenStatus
*/

/* ---------- canon 固定枚举（逐字照用，勿改）---------- */

/* 四类「关键更新点」chip —— 仅作分类区分，取轻量底色（非状态语义色滥用）。 */
const REL_CHIP = {
  '功能变化': { c: 'var(--blue-primary)', bg: 'var(--blue-tint)',   icon: 'plus-circle' },
  '体验优化': { c: 'var(--ai)',           bg: 'var(--ai-soft)',     icon: 'wand-2' },
  '规则调整': { c: 'var(--warning)',      bg: 'var(--warning-bg)',  icon: 'scale' },
  '后台能力': { c: 'var(--text-500)',     bg: 'var(--neutral-bg)',  icon: 'server-cog' },
};
const REL_CHIP_KINDS = ['功能变化', '体验优化', '规则调整', '后台能力'];

/* 摘要生成态机映射（generating / success / failed）。 */
const REL_GEN = {
  generating: { label: 'AI 摘要生成中', c: 'var(--ai)',      bg: 'var(--ai-soft)',    icon: 'loader-2' },
  success:    { label: '已生成',         c: 'var(--success)', bg: 'var(--success-bg)', icon: 'circle-check' },
  failed:     { label: '摘要生成失败',   c: 'var(--warning)', bg: 'var(--warning-bg)', icon: 'alert-triangle' },
};

/* 来源类型徽章（pr / issue / commit）。 */
const REL_SRC = {
  pr:     { label: 'PR',     c: 'var(--blue-primary)', bg: 'var(--blue-tint)',  icon: 'git-pull-request' },
  issue:  { label: 'Issue',  c: 'var(--warning)',      bg: 'var(--warning-bg)', icon: 'circle-dot' },
  commit: { label: 'commit', c: 'var(--text-500)',     bg: 'var(--neutral-bg)', icon: 'git-commit-horizontal' },
};

/* 生成态机 · 纯函数：先入库 → generating →（成功）success ｜（失败可重试）failed → 重试回 generating。 */
const REL_TRANSITIONS = {
  ingested:   ['generating'],
  generating: ['success', 'failed'],
  failed:     ['generating'],   // 重试
  success:    [],
};
function relGenReduce(status, event) {
  // event: 'generate'(开始生成) | 'succeed' | 'fail' | 'retry'
  const map = { generate: 'generating', succeed: 'success', fail: 'failed', retry: 'generating' };
  const next = map[event];
  if (!next) return status;
  const allow = REL_TRANSITIONS[status] || [];
  return allow.includes(next) ? next : status;
}

/* 权限态 · 纯函数：管理者可编辑（仅 title/summary/highlights/impact_areas/补充说明）；
   全部登录用户只读（无编辑按钮）。技术追溯字段对任何人都只读。 */
function relCanEdit(role) { return role === 'manager'; }

/* ============================================================
   发布履历 · 人工创建 + AI 自然语言整合（新流程 · 取代仓库自动抓取）
   ------------------------------------------------------------
   背景：项目部署在公司自有服务器，平台无法像 CodeX / Claude Code 那样稳定访问代码仓库、
         自动拉取 PR / commit / 部署事件 —— 自动抓取不可靠。因此发布履历改为「人工创建 + AI 整合」：
         由系统管理者 / 管理团队 / 研发 / 工程师在一次发布动作之后主动新建一条履历。
   交互三步（见 ReleaseComposer）：
     ① 用户用自然语言描述本次发布带来的变化；
     ② 调用 AI 大模型（window.claude.complete）把自然语言整合为预设结构化字段
        （title / summary / highlights[kind+text] / impact_areas / value_note）；
     ③ 用户校对后确认发布，直接成 success 态（无草稿 / 审批；可在维护台事后再编辑）。
   技术追溯字段（部署 ID / SHA / 镜像 / PR）改为「可选手填」，缺省即标注「人工创建 · 无自动追溯」，
   不再依赖仓库抓取。
   ============================================================ */

/* relAIStructure(nlText) — 调 AI 把自然语言整合为结构化发布履历。
   优先用 window.claude.complete（真实大模型）；不可用 / 解析失败时回退本地启发式 relMockStructure，
   保证演示在离线环境也能跑通整条交互。返回 {title, summary, highlights[], impact_areas[], value_note}。 */
async function relAIStructure(nlText) {
  const prompt = {
    messages: [{ role: 'user', content:
`你是「发布履历整合助手」。把下面这段对一次产品发布的自然语言描述，整合为面向管理者与业务的结构化发布履历。
严格只输出 JSON（不要任何解释文字、不要 markdown 代码块），结构如下：
{
  "title": "一句话发布标题，不超过 22 个汉字",
  "summary": "2-4 句可读摘要，讲清楚这次发布带来的变化与意义，少堆术语",
  "highlights": [{"kind":"功能变化","text":"一条关键更新点"}],
  "impact_areas": ["影响范围标签"],
  "value_note": "对用户 / 领导的可感知价值，一段话"
}
其中 highlights 给 3-6 条，每条的 kind 必须从 ["功能变化","体验优化","规则调整","后台能力"] 里选；impact_areas 给 2-4 个短标签。
自然语言描述：
${nlText}` }]
  };
  try {
    const raw = await window.claude.complete(prompt);
    const m = raw.match(/\{[\s\S]*\}/);
    const j = JSON.parse(m ? m[0] : raw);
    return relNormalizeStructured(j, nlText);
  } catch (e) {
    return relMockStructure(nlText);
  }
}

/* relNormalizeStructured — 把模型/兜底产出规整为干净 schema（容错：补默认、过滤非法 kind、限制条数）。 */
function relNormalizeStructured(j, nlText) {
  const validKind = (k) => REL_CHIP_KINDS.includes(k) ? k : '功能变化';
  let highlights = Array.isArray(j.highlights) ? j.highlights : [];
  highlights = highlights
    .map(h => typeof h === 'string' ? { kind: '功能变化', text: h } : { kind: validKind(h.kind), text: (h.text || '').trim() })
    .filter(h => h.text).slice(0, 6);
  if (highlights.length === 0) highlights = [{ kind: '功能变化', text: (nlText || '').trim().slice(0, 40) || '本次发布更新' }];
  let areas = Array.isArray(j.impact_areas) ? j.impact_areas.map(s => String(s).trim()).filter(Boolean) : [];
  if (areas.length === 0) areas = ['平台'];
  return {
    title: (j.title || '').trim() || '产品发布更新',
    summary: (j.summary || '').trim() || (nlText || '').trim(),
    highlights,
    impact_areas: areas.slice(0, 5),
    value_note: (j.value_note || '').trim() || '本次发布提升了相关能力的可用性与体验。',
  };
}

/* relMockStructure — 离线启发式兜底：按句切分 + 关键词猜分类，组装一份合理的结构化草稿。
   仅在 window.claude 不可用时使用；真实环境以模型输出为准。 */
function relMockStructure(nlText) {
  const text = (nlText || '').trim();
  const sentences = text.split(/[。；;\n]+/).map(s => s.trim()).filter(Boolean);
  const kindOf = (s) => /优化|体验|流畅|跟手|加载|交互|易用/.test(s) ? '体验优化'
    : /规则|策略|分摊|口径|权限|阈值|审批/.test(s) ? '规则调整'
    : /接口|性能|索引|后台|管线|物化|预计算|数据库|缓存|部署/.test(s) ? '后台能力'
    : '功能变化';
  const highlights = (sentences.length ? sentences : [text]).slice(0, 5).map(s => ({ kind: kindOf(s), text: s.replace(/^[，,、]/, '') }));
  const AREA_HINTS = [['看板', '看板'], ['目标', '目标树'], ['风险', '风险治理'], ['算力|费用|计费', '算力费用'], ['知识库|RAG', '知识库'], ['结项', '结项闭环'], ['履约|调度|运力', '履约调度域'], ['客服|客户', '客户服务']];
  const areas = AREA_HINTS.filter(([re]) => new RegExp(re).test(text)).map(([, a]) => a);
  return relNormalizeStructured({
    title: (sentences[0] || text).slice(0, 22),
    summary: sentences.slice(0, 3).join('。') + (sentences.length ? '。' : ''),
    highlights,
    impact_areas: areas.length ? areas : ['平台'],
    value_note: sentences[sentences.length - 1] || text,
  }, nlText);
}

/* relNextId — 生成下一个 REL 编号（按现有最大值 +1）。 */
function relNextId() {
  const year = new Date().getFullYear();
  const nums = ReleaseStore.get().map(e => parseInt((e.id.split('-')[2] || '0'), 10)).filter(n => !isNaN(n));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `REL-${year}-${String(next).padStart(4, '0')}`;
}

/* relNewEntry — 由结构化草稿 + 元信息组装一条「已发布」履历（人工创建 · success 态）。
   技术追溯字段缺省留空，详情页据此显示「人工创建 · 无自动追溯」。 */
function relNewEntry(structured, meta) {
  meta = meta || {};
  return {
    id: relNextId(),
    title: structured.title,
    deployed_at: meta.deployed_at || nowStamp(),
    environment: 'production', is_first: false,
    generation_status: 'success',
    generated_by: '发布履历整合助手（AI）',
    created_via: 'manual', author: meta.author || '管理员',
    summary: structured.summary,
    highlights: structured.highlights,
    impact_areas: structured.impact_areas,
    value_note: structured.value_note,
    deploy_event_id: meta.deploy_event_id || '', head_sha: meta.head_sha || '', base_sha: meta.base_sha || '',
    api_image: meta.api_image || '', web_image: meta.web_image || '',
    source_refs: meta.source_refs || [],
    edited_by: null, edited_at: null,
  };
}

/* ---------- 结构化 mock（6-8 条 · UI 从数据渲染）----------
   ⚠后端契约 BE-22：以下为演示数据，真实由「生产部署成功事件 + AI 摘要」入库后经列表 API 下发。
   覆盖：同天多条(0042/0041) / 不同影响范围 / 已编辑(0042,0038)·未编辑 / 生成中(0041)·失败(0040) / 首次记录(0001)。 */
const RELEASES = [
  {
    id: 'REL-2026-0042', title: '履约调度看板支持多区域对比与异常下钻',
    deployed_at: '2026-06-07 16:40', environment: 'production', is_first: false,
    generation_status: 'success', generated_by: '发布摘要 Agent',
    summary: '本次发布让履约调度看板支持多区域横向对比，并可从任一异常指标直接下钻到对应订单与运力明细。管理者无需在多个视图间来回切换，即可定位区域间的时效与成本差异。',
    highlights: [
      { kind: '功能变化', text: '调度看板新增「多区域对比」模式，可同屏对比至多 6 个区域的时效、成本与异常率。' },
      { kind: '体验优化', text: '任一指标卡可一键下钻到对应订单 / 运力明细，省去跨页查找。' },
      { kind: '后台能力', text: '区域聚合指标改为预计算物化，看板首屏加载由约 3.2s 降至 0.9s。' },
    ],
    impact_areas: ['履约调度域', '项目总览看板', '区域运营'],
    value_note: '领导可在一个看板内直接看出哪个区域拖了后腿，并立刻下钻到具体订单，把「发现异常 → 定位原因」的链路从分钟级压缩到秒级。',
    deploy_event_id: 'dep_evt_8f42a1', head_sha: 'a1c3f9e', base_sha: '7d20b4c',
    api_image: 'api:2026.06.07-1640', web_image: 'web:2026.06.07-1640',
    source_refs: [
      { type: 'pr', id: '#1284', title: 'feat(board): 多区域对比模式与指标下钻', url: '#' },
      { type: 'pr', id: '#1287', title: 'perf(board): 区域聚合指标物化预计算', url: '#' },
      { type: 'issue', id: '#1190', title: '区域对比诉求：希望一屏看清各区差异', url: '#' },
      { type: 'commit', id: '3b9d77e', title: 'chore: 看板首屏埋点与加载耗时上报', url: '#' },
    ],
    edited_by: '张明', edited_at: '2026-06-07 18:05',
  },
  {
    id: 'REL-2026-0041', title: '结项报告导出与归档能力上线',
    deployed_at: '2026-06-07 09:15', environment: 'production', is_first: false,
    generation_status: 'generating', generated_by: '发布摘要 Agent',
    summary: '', highlights: [], impact_areas: ['结项闭环', '知识库'],
    value_note: '',
    deploy_event_id: 'dep_evt_8f4119', head_sha: '7d20b4c', base_sha: 'c4e8a02',
    api_image: 'api:2026.06.07-0915', web_image: 'web:2026.06.07-0915',
    source_refs: [
      { type: 'pr', id: '#1279', title: 'feat(closure): 结项报告一键导出 PDF 与归档', url: '#' },
      { type: 'commit', id: '5a1b2c8', title: 'feat: 归档目录结构与命名规范', url: '#' },
    ],
    edited_by: null, edited_at: null,
  },
  {
    id: 'REL-2026-0040', title: '算力计费明细按项目维度拆分',
    deployed_at: '2026-06-05 21:30', environment: 'production', is_first: false,
    generation_status: 'failed', generated_by: '发布摘要 Agent',
    summary: '', highlights: [], impact_areas: ['算力费用', '项目费用看板'],
    value_note: '',
    deploy_event_id: 'dep_evt_8e90f3', head_sha: 'c4e8a02', base_sha: 'b1f7d55',
    api_image: 'api:2026.06.05-2130', web_image: 'web:2026.06.05-2130',
    source_refs: [
      { type: 'pr', id: '#1268', title: 'feat(cost): 算力计费按项目维度归集与拆分', url: '#' },
      { type: 'issue', id: '#1142', title: '财务希望按项目核算算力成本', url: '#' },
    ],
    edited_by: null, edited_at: null,
    // 失败重试后用于回填的兜底内容（演示）：
    _retry: {
      summary: '算力计费明细现可按项目维度拆分归集，每个项目的 AI 调用成本独立成账。财务与项目负责人可在项目费用看板直接看到本项目的算力开支构成。',
      highlights: [
        { kind: '功能变化', text: '算力费用按项目维度归集，支持导出逐项目计费明细。' },
        { kind: '后台能力', text: '计费流水接入项目归属标签，历史数据按项目回填重算。' },
        { kind: '规则调整', text: '共享底座成本按各项目调用量加权分摊，规则在费用看板内公开可查。' },
      ],
      value_note: '管理者第一次能清楚回答「这个项目到底花了多少算力钱」，为项目级预算与止损提供可核算依据。',
    },
  },
  {
    id: 'REL-2026-0039', title: '目标树拖拽体验优化与连线重绘',
    deployed_at: '2026-06-03 14:20', environment: 'production', is_first: false,
    generation_status: 'success', generated_by: '发布摘要 Agent',
    summary: '目标树的节点拖拽与画布平移更跟手，连线在拖动时实时重绘不再错位。大型目标树的滚动与缩放也更流畅。',
    highlights: [
      { kind: '体验优化', text: '节点拖拽吸附与画布平移惯性优化，连线随拖动实时重绘。' },
      { kind: '体验优化', text: '大型目标树（>200 节点）的缩放与滚动帧率显著提升。' },
      { kind: '功能变化', text: '新增「按层级折叠 / 展开」快捷操作。' },
    ],
    impact_areas: ['目标树', '项目工作台'],
    value_note: '负责人梳理五层目标体系时不再被卡顿和错位的连线打断思路，结构调整所见即所得。',
    deploy_event_id: 'dep_evt_8d11ab', head_sha: 'b1f7d55', base_sha: 'e9a3c10',
    api_image: 'api:2026.06.03-1420', web_image: 'web:2026.06.03-1420',
    source_refs: [
      { type: 'pr', id: '#1251', title: 'perf(tree): 连线实时重绘与拖拽吸附', url: '#' },
      { type: 'commit', id: '9c4f6a1', title: 'feat(tree): 按层级折叠/展开', url: '#' },
    ],
    edited_by: null, edited_at: null,
  },
  {
    id: 'REL-2026-0038', title: '风险分级引入趋势预测，降低噪声预警',
    deployed_at: '2026-05-29 11:05', environment: 'production', is_first: false,
    generation_status: 'success', generated_by: '发布摘要 Agent',
    summary: 'AI 风控官的风险分级不再只看单点瞬时值，而是结合同类风险的历史趋势：短时波动降权，仅持续恶化的风险才升级并越级上报。关注级预警数量明显下降，真实风险更易被看见。',
    highlights: [
      { kind: '规则调整', text: '风险分级纳入趋势预测，短时波动降权、持续恶化才升级。' },
      { kind: '后台能力', text: 'AI 风控官技能 v2.3 上线，分级前置检索「趋势降噪」规则。' },
      { kind: '体验优化', text: '风险登记册按「持续恶化 / 短时波动」分组展示，减少干扰。' },
    ],
    impact_areas: ['风险治理', 'AI 风控官', '全局留痕'],
    value_note: '管理者的注意力被留给真正持续恶化的信号，避免被频繁的关注级预警淹没，预警的可信度回升。',
    deploy_event_id: 'dep_evt_8b77c2', head_sha: 'e9a3c10', base_sha: 'd2c1908',
    api_image: 'api:2026.05.29-1105', web_image: 'web:2026.05.29-1105',
    source_refs: [
      { type: 'pr', id: '#1233', title: 'feat(risk): 趋势预测降噪分级 v2.3', url: '#' },
      { type: 'issue', id: '#1098', title: '关注级预警过多、淹没真实风险', url: '#' },
      { type: 'commit', id: '6e2a8b0', title: 'chore: 风险分组视图与留痕字段', url: '#' },
    ],
    edited_by: '王彬', edited_at: '2026-05-29 15:42',
  },
  {
    id: 'REL-2026-0037', title: '知识库 RAG 检索增强全面接入 AI 执行',
    deployed_at: '2026-05-22 18:50', environment: 'production', is_first: false,
    generation_status: 'success', generated_by: '发布摘要 Agent',
    summary: '结项经验与管理决策经验现可通过 RAG 在 AI 执行任务时自动检索注入，让 AI 的判断与公司既定理解一致。多个核心 AI 技能已接入本能力。',
    highlights: [
      { kind: '功能变化', text: '知识库两类经验接入 RAG，AI 执行时按适用范围自动检索增强。' },
      { kind: '后台能力', text: '检索索引与向量化管线上线，支持规则版本与命中次数回流统计。' },
    ],
    impact_areas: ['知识库', 'AI 执行', '治理'],
    value_note: '过去靠人盯、靠经验把关的隐性管理规则，开始稳定地作为上下文影响 AI 的每一次执行判断。',
    deploy_event_id: 'dep_evt_8932aa', head_sha: 'd2c1908', base_sha: 'f0b4e71',
    api_image: 'api:2026.05.22-1850', web_image: 'web:2026.05.22-1850',
    source_refs: [
      { type: 'pr', id: '#1209', title: 'feat(rag): 知识库检索增强接入执行管线', url: '#' },
      { type: 'commit', id: '1f8c3d2', title: 'feat: 规则命中回流与版本统计', url: '#' },
    ],
    edited_by: null, edited_at: null,
  },
  {
    id: 'REL-2026-0001', title: 'AI 原生项目管理平台 v1.0 正式上线',
    deployed_at: '2026-04-15 10:00', environment: 'production', is_first: true,
    generation_status: 'success', generated_by: '发布摘要 Agent',
    summary: '平台首个生产版本正式上线：覆盖战略意图识别、自动立项、五层目标体系、逐环审核、执行事务、验收闭环与算力治理的端到端能力。这是发布履历记录的第一条生产部署。',
    highlights: [
      { kind: '功能变化', text: '端到端打通：意图识别 → 立项 → 目标拆解 → 执行 → 验收 → 结项。' },
      { kind: '功能变化', text: '五层目标体系（理想化状态 → 中短期 → 阶段 → 周 → 事务）全站贯通。' },
      { kind: '后台能力', text: 'AI 员工三层调度、算力计费与全链路留痕基础设施就绪。' },
    ],
    impact_areas: ['全平台'],
    value_note: '管理者第一次拥有一个 AI 原生、自上而下可拆解、自下而上可验收、全程可追溯的项目管理底座。',
    deploy_event_id: 'dep_evt_700001', head_sha: 'f0b4e71', base_sha: '—',
    api_image: 'api:2026.04.15-1000', web_image: 'web:2026.04.15-1000',
    source_refs: [
      { type: 'pr', id: '#0001', title: 'release: v1.0 生产首发', url: '#' },
      { type: 'commit', id: '0a0b0c0', title: 'chore: 生产环境基线与发布流水线', url: '#' },
    ],
    edited_by: null, edited_at: null,
  },
];

/* ============================================================
   发布履历共享数据仓（ReleaseStore）
   ------------------------------------------------------------
   公开展示页（releases）与维护台（releases-admin）共享同一份数据：
   维护台编辑文案后，展示页与首页「最新更新」即时回读最新内容。
   ⚠后端契约 BE-22：真实由列表 / 详情 / 编辑 API 承载，此处以内存仓模拟跨页同步。
   ============================================================ */
const ReleaseStore = (() => {
  let data = RELEASES.map(r => ({ ...r }));
  const subs = new Set();
  const emit = () => subs.forEach(f => f());
  return {
    get: () => data,
    update: (updated) => { data = data.map(e => e.id === updated.id ? { ...updated } : e); emit(); },
    set: (next) => { data = next; emit(); },
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
  };
})();
function useReleaseList() {
  const [, force] = React.useReducer(x => x + 1, 0);
  React.useEffect(() => ReleaseStore.subscribe(force), []);
  return ReleaseStore.get();
}

/* ============================================================
   首页右上角「最新更新」轻量入口（LatestReleaseEntry）
   ------------------------------------------------------------
   有最新发布 → 显最近一条标题 / 时间，点击进 releases 详情（置 __openLatestRelease）。
   无履历 → 显空态轻提示，不影响首页其他内容。
   ============================================================ */
function LatestReleaseEntry({ onNavigate }) {
  React.useEffect(() => { refreshIcons(); });
  const list = useReleaseList();
  const latest = list[0];
  const goDetail = () => { window.__openLatestRelease = true; onNavigate && onNavigate('releases'); };
  const goList = () => { window.__openLatestRelease = false; onNavigate && onNavigate('releases'); };

  if (!latest) {
    return (
      <button className="rl-latest is-empty" onClick={goList} title="发布履历">
        <span className="rl-latest-ico"><Icon name="rocket" size={15} color="var(--text-400)" /></span>
        <span className="rl-latest-main">
          <span className="rl-latest-k">最新更新</span>
          <span className="rl-latest-t">暂无发布记录</span>
        </span>
      </button>
    );
  }
  const gen = latest.generation_status;
  return (
    <button className="rl-latest" onClick={goDetail} title="查看最新发布详情">
      <span className="rl-latest-ico"><Icon name="rocket" size={15} color="var(--blue-primary)" /></span>
      <span className="rl-latest-main">
        <span className="rl-latest-k">最新更新 · <span className="mono">{latest.deployed_at.slice(5, 16)}</span></span>
        <span className="rl-latest-t">{gen === 'generating' ? 'AI 摘要生成中…' : gen === 'failed' ? '摘要生成失败 · 可重试' : latest.title}</span>
      </span>
      <Icon name="arrow-right" size={14} color="var(--blue-primary)" />
    </button>
  );
}

/* ============================================================
   列表卡片（ReleaseCard）—— 复用 .kb-item 基座
   ------------------------------------------------------------
   生成态机分流：generating → 骨架 +「AI 摘要生成中」；failed → 橙提示 + 重试；success → 完整卡。
   ============================================================ */
function ReleaseCard({ entry, onOpen, onRetry }) {
  const gen = entry.generation_status;

  // 生成中：骨架占位卡（同一天多条各占一条，绝不合并）
  if (gen === 'generating') {
    return (
      <div className="kb-item rl-card is-skel">
        <div className="rl-card-head">
          <span className="rl-card-ico"><Icon name="rocket" size={18} color="var(--text-400)" /></span>
          <div className="rl-card-titles">
            <Skel w="58%" h={17} r={5} />
            <div className="rl-card-time mono">{entry.deployed_at} · production</div>
          </div>
          <span className="rl-gen-pill" style={{ color: REL_GEN.generating.c, background: REL_GEN.generating.bg }}>
            <Icon name="loader-2" size={12} color={REL_GEN.generating.c} className="spin" />{REL_GEN.generating.label}
          </span>
        </div>
        <Skel w="100%" h={12} r={4} style={{ marginTop: 4 }} />
        <Skel w="82%" h={12} r={4} style={{ marginTop: 8 }} />
        <div className="rl-skel-note"><Icon name="info" size={12} color="var(--text-400)" />本次发布已成功记录，AI 摘要生成中，稍后自动补全。</div>
      </div>
    );
  }

  // 生成失败：橙色提示 + 重试（失败不阻塞、不丢记录）
  if (gen === 'failed') {
    return (
      <div className="kb-item rl-card is-failed">
        <div className="rl-card-head">
          <span className="rl-card-ico" style={{ background: 'var(--warning-bg)' }}><Icon name="rocket" size={18} color="var(--warning)" /></span>
          <div className="rl-card-titles">
            <div className="rl-card-name">{entry.title}</div>
            <div className="rl-card-time mono">{entry.deployed_at} · production</div>
          </div>
          <span className="rl-gen-pill" style={{ color: REL_GEN.failed.c, background: REL_GEN.failed.bg }}>
            <Icon name="alert-triangle" size={12} color={REL_GEN.failed.c} />{REL_GEN.failed.label}
          </span>
        </div>
        <div className="rl-fail-row">
          <span className="rl-fail-msg"><Icon name="circle-alert" size={13} color="var(--warning)" />AI 摘要生成失败 —— 摘要失败不影响本次发布已成功记录。</span>
          <Button variant="secondary" size="sm" icon="rotate-ccw" onClick={() => onRetry(entry.id)}>重试生成</Button>
        </div>
        <div className="rl-card-foot">
          <span className="rl-srccount mono">{srcLabel(entry.source_refs)}</span>
          <button className="rl-card-detail" onClick={() => onOpen(entry)}>仅看技术追溯<Icon name="arrow-right" size={13} color="var(--text-500)" /></button>
        </div>
      </div>
    );
  }

  // 成功：完整卡片
  const hi = entry.highlights.slice(0, 6);
  return (
    <button className="kb-item rl-card" onClick={() => onOpen(entry)}>
      <div className="rl-card-head">
        <span className="rl-card-ico"><Icon name="rocket" size={18} color="var(--blue-primary)" /></span>
        <div className="rl-card-titles">
          <div className="rl-card-name">{entry.title}{entry.is_first && <span className="rl-first-badge"><Icon name="flag" size={11} color="var(--blue-primary)" />首次记录</span>}</div>
          <div className="rl-card-time mono">{entry.deployed_at} · production</div>
        </div>
        <span className="rl-gen-pill is-quiet"><Icon name="sparkles" size={11} color="var(--text-400)" />AI 生成</span>
      </div>

      <p className="rl-card-summary">{entry.summary}</p>

      <div className="rl-chips">
        {hi.map((h, i) => {
          const c = REL_CHIP[h.kind];
          return <span className="rl-chip" key={i} style={{ color: c.c, background: c.bg }}><Icon name={c.icon} size={11} color={c.c} />{h.kind}</span>;
        })}
      </div>

      <div className="rl-areas">
        {entry.impact_areas.map((a, i) => <span className="rl-area" key={i}>{a}</span>)}
      </div>

      <div className="rl-card-foot">
        <span className="rl-srccount mono">{srcLabel(entry.source_refs)}</span>
        {entry.edited_by
          ? <span className="rl-edited"><Icon name="pencil" size={11} color="var(--text-400)" />最后由 {entry.edited_by} 编辑于 {entry.edited_at}</span>
          : <span className="rl-edited rl-auto"><Icon name="bot" size={11} color="var(--text-400)" />AI 自动生成 · 未编辑</span>}
      </div>
    </button>
  );
}

/* 来源数量弱化文案：PR N / Issue N / commit N */
function srcLabel(refs) {
  const n = { pr: 0, issue: 0, commit: 0 };
  (refs || []).forEach(r => { n[r.type] = (n[r.type] || 0) + 1; });
  const parts = [];
  if (n.pr) parts.push(`PR ${n.pr}`);
  if (n.issue) parts.push(`Issue ${n.issue}`);
  if (n.commit) parts.push(`commit ${n.commit}`);
  return parts.length ? '来源 · ' + parts.join(' / ') : '无关联来源';
}

/* ============================================================
   详情 / 编辑抽屉（ReleaseDrawer）
   ------------------------------------------------------------
   读态：完整摘要 → 关键更新点 + 影响范围 → 可感知价值 → 技术追溯（默认折叠）。
   编辑态（仅管理者）：title/summary/highlights/impact_areas/补充说明可编辑；技术字段置灰只读。
   ============================================================ */
function makeReleaseDraft(entry) {
  return {
    title: entry.title,
    summary: entry.summary,
    highlights: entry.highlights.map(h => ({ ...h })),
    impact_areas: [...entry.impact_areas],
    value_note: entry.value_note,
  };
}

function ReleaseDrawer({ entry, role, autoEdit, onClose, onSave, onToast }) {
  const canEdit = relCanEdit(role);
  const [editing, setEditing] = React.useState(false);
  const [techOpen, setTechOpen] = React.useState(false);
  const [draft, setDraft] = React.useState(null);
  React.useEffect(() => { refreshIcons(); });
  // 切换条目时：维护台 autoEdit → 直接进编辑态；否则复位为只读
  React.useEffect(() => {
    setTechOpen(false);
    if (autoEdit && entry && relCanEdit(role) && entry.generation_status !== 'generating') {
      setDraft(makeReleaseDraft(entry)); setEditing(true);
    } else { setEditing(false); setDraft(null); }
  }, [entry && entry.id]);

  if (!entry) return null;
  const failed = entry.generation_status === 'failed';
  const generating = entry.generation_status === 'generating';

  const startEdit = () => { setDraft(makeReleaseDraft(entry)); setEditing(true); };
  const saveEdit = () => {
    const cleaned = {
      ...entry,
      title: draft.title.trim() || entry.title,
      summary: draft.summary,
      highlights: draft.highlights.filter(h => h.text.trim()),
      impact_areas: draft.impact_areas.filter(a => a.trim()),
      value_note: draft.value_note,
      edited_by: '张明',   // ⚠后端契约：当前登录管理者账号
      edited_at: nowStamp(),
    };
    onSave(cleaned);
    setEditing(false);
    onToast && onToast('已保存编辑 · 列表已回读最新文案');
  };

  const sub = `${entry.id} · 生产发布履历`;

  return (
    <Drawer open={!!entry} onClose={onClose} width={660}
      title={editing ? '编辑发布履历' : entry.title} sub={sub}
      icon={{ name: 'rocket', color: failed ? 'var(--warning)' : 'var(--blue-primary)' }}
      headRight={!editing && canEdit && !generating && (
        <Button variant="secondary" size="sm" icon="pencil" onClick={startEdit}>编辑</Button>
      )}
      footer={editing ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="t-micro" style={{ color: 'var(--text-400)', flex: 1 }}>技术追溯字段不可编辑 · 保存后将记录「最后由 张明 编辑于…」。</span>
          <Button variant="ghost" onClick={() => setEditing(false)}>取消</Button>
          <Button variant="primary" icon="check" onClick={saveEdit}>保存</Button>
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="t-micro" style={{ color: 'var(--text-400)', flex: 1 }}>
            {canEdit ? '管理者可编辑标题 / 摘要 / 关键更新点 / 影响范围 / 补充说明。' : '当前为只读视角 —— 仅管理者可编辑文案。'}
          </span>
          {entry.edited_by && <span className="rl-edited"><Icon name="pencil" size={11} color="var(--text-400)" />最后由 {entry.edited_by} 编辑于 {entry.edited_at}</span>}
        </div>
      )}>

      {editing ? (
        <ReleaseEditForm draft={draft} setDraft={setDraft} entry={entry} />
      ) : (
        <DocDoc>
          <DocBanner tone={failed ? 'warning' : 'success'} icon={failed ? 'alert-triangle' : 'rocket'}>
            {failed
              ? '本次生产部署已成功并记录在册；AI 摘要生成失败，可在列表点「重试生成」。摘要失败不影响发布记录本身。'
              : entry.created_via === 'manual'
                ? <>本条履历由 <b>{entry.author || '管理员'}</b> 在发布后手动创建：用自然语言描述变更，再经 <b>{entry.generated_by}</b> 整合为结构化字段后发布。管理者可随时再编辑文案。</>
                : <>本条履历的摘要由 <b>{entry.generated_by}</b> 整合生成，管理者可事后编辑文案。</>}
          </DocBanner>

          {!failed && (
            <>
              <DocSec no="01" title="发布摘要" icon="file-text">
                <DocPara>{entry.summary}</DocPara>
              </DocSec>

              <DocSec no="02" title="关键更新点" icon="list-checks">
                <div className="rl-hl-list">
                  {entry.highlights.map((h, i) => {
                    const c = REL_CHIP[h.kind];
                    return (
                      <div className="rl-hl" key={i}>
                        <span className="rl-hl-chip" style={{ color: c.c, background: c.bg }}><Icon name={c.icon} size={11} color={c.c} />{h.kind}</span>
                        <span className="rl-hl-txt">{h.text}</span>
                      </div>
                    );
                  })}
                </div>
              </DocSec>

              <DocSec no="03" title="影响范围" icon="scan-line">
                <DocTags tags={entry.impact_areas} />
              </DocSec>

              <DocSec no="04" title="对用户 / 领导的可感知价值" icon="sparkles">
                <div className="rl-value"><Icon name="quote" size={14} color="var(--blue-primary)" /><p>{entry.value_note}</p></div>
              </DocSec>
            </>
          )}

          {/* 技术追溯 —— 为辅，默认折叠 */}
          <section className="rl-tech">
            <button className="rl-tech-toggle" onClick={() => setTechOpen(o => !o)} aria-expanded={techOpen}>
              <Icon name="terminal" size={14} color="var(--text-500)" />
              <span>技术追溯</span>
              <span className="rl-tech-hint t-micro">部署 ID / SHA / 镜像 / 关联来源</span>
              <Icon name={techOpen ? 'chevron-up' : 'chevron-down'} size={16} color="var(--text-400)" />
            </button>
            {techOpen && (
              <div className="rl-tech-body">
                <DocMeta items={[
                  { k: '环境', v: <span className="rl-env"><span className="dot" />production</span> },
                  { k: '创建方式', v: entry.created_via === 'manual' ? '人工创建 · AI 整合' : '系统记录' },
                  ...(entry.deploy_event_id ? [{ k: '部署事件 ID', v: <span className="mono">{entry.deploy_event_id}</span> }] : []),
                  ...(entry.head_sha ? [{ k: 'head SHA', v: <span className="mono">{entry.head_sha}</span> }] : []),
                  ...(entry.base_sha ? [{ k: 'base SHA', v: <span className="mono">{entry.base_sha}</span> }] : []),
                  ...(entry.api_image ? [{ k: 'API 镜像', v: <span className="mono">{entry.api_image}</span> }] : []),
                  ...(entry.web_image ? [{ k: 'Web 镜像', v: <span className="mono">{entry.web_image}</span> }] : []),
                  { k: '整合方', v: entry.generated_by },
                  { k: '发布时间', v: <span className="mono">{entry.deployed_at}</span> },
                ]} />
                {entry.source_refs && entry.source_refs.length > 0 ? (
                  <>
                    <div className="rl-src-title t-label-caps">关联来源（PR / Issue / commit · 可选手填）</div>
                    <div className="rl-src-list">
                      {entry.source_refs.map((s, i) => {
                        const m = REL_SRC[s.type];
                        return (
                          <a className="rl-src-row" key={i} href={s.url} target="_blank" rel="noreferrer" onClick={(e) => { if (s.url === '#') e.preventDefault(); }}>
                            <span className="rl-src-badge" style={{ color: m.c, background: m.bg }}><Icon name={m.icon} size={11} color={m.c} />{m.label}</span>
                            <span className="rl-src-id mono">{s.id}</span>
                            <span className="rl-src-text">{s.title}</span>
                            <Icon name="external-link" size={13} color="var(--text-400)" />
                          </a>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <p className="rl-tech-note t-micro"><Icon name="info" size={11} color="var(--text-400)" />本条为人工创建，未关联代码仓库来源（平台不依赖自动抓取 PR / commit）。</p>
                )}
              </div>
            )}
          </section>
        </DocDoc>
      )}
    </Drawer>
  );
}

/* 编辑表单（管理者）—— 技术字段置灰只读区另显于读态技术追溯，本表单只放可编辑文案。 */
function ReleaseEditForm({ draft, setDraft, entry }) {
  React.useEffect(() => { refreshIcons(); });
  const setHl = (i, patch) => setDraft(d => ({ ...d, highlights: d.highlights.map((h, j) => j === i ? { ...h, ...patch } : h) }));
  const addHl = () => setDraft(d => ({ ...d, highlights: [...d.highlights, { kind: '功能变化', text: '' }] }));
  const delHl = (i) => setDraft(d => ({ ...d, highlights: d.highlights.filter((_, j) => j !== i) }));

  return (
    <div className="rl-edit">
      <div className="rl-edit-banner"><Icon name="pencil" size={14} color="var(--blue-primary)" /><span>你正在以管理者身份编辑文案。技术追溯字段（部署 ID / SHA / 镜像 / 来源）不可修改。</span></div>

      <label className="rl-field">
        <span className="rl-field-k">发布标题</span>
        <input className="rl-input" value={draft.title} onChange={e => setDraft(d => ({ ...d, title: e.target.value }))} />
      </label>

      <label className="rl-field">
        <span className="rl-field-k">发布摘要 <small>（建议 2–4 句）</small></span>
        <textarea className="rl-textarea" rows={4} value={draft.summary} onChange={e => setDraft(d => ({ ...d, summary: e.target.value }))} />
      </label>

      <div className="rl-field">
        <span className="rl-field-k">关键更新点 <small>（3–6 条 · 四类）</small></span>
        <div className="rl-hl-edit">
          {draft.highlights.map((h, i) => (
            <div className="rl-hl-erow" key={i}>
              <select className="rl-select" value={h.kind} onChange={e => setHl(i, { kind: e.target.value })}>
                {REL_CHIP_KINDS.map(k => <option key={k} value={k}>{k}</option>)}
              </select>
              <input className="rl-input" value={h.text} onChange={e => setHl(i, { text: e.target.value })} placeholder="更新点文案" />
              <button className="icon-btn" onClick={() => delHl(i)} title="删除" style={{ width: 30, height: 30, flex: 'none' }}><Icon name="x" size={15} color="var(--text-400)" /></button>
            </div>
          ))}
          {draft.highlights.length < 6 && <button className="rl-add" onClick={addHl}><Icon name="plus" size={14} color="var(--blue-primary)" />添加更新点</button>}
        </div>
      </div>

      <label className="rl-field">
        <span className="rl-field-k">影响范围 <small>（逗号分隔）</small></span>
        <input className="rl-input" value={draft.impact_areas.join('，')} onChange={e => setDraft(d => ({ ...d, impact_areas: e.target.value.split(/[，,]/).map(s => s.trim()) }))} />
      </label>

      <label className="rl-field">
        <span className="rl-field-k">可感知价值 / 补充说明</span>
        <textarea className="rl-textarea" rows={3} value={draft.value_note} onChange={e => setDraft(d => ({ ...d, value_note: e.target.value }))} />
      </label>

      {(entry.deploy_event_id || entry.head_sha || entry.api_image || entry.web_image) && (
        <div className="rl-field is-locked">
          <span className="rl-field-k"><Icon name="lock" size={11} color="var(--text-400)" />技术追溯（只读）</span>
          <div className="rl-locked-grid">
            <span>部署 ID <b className="mono">{entry.deploy_event_id}</b></span>
            <span>head SHA <b className="mono">{entry.head_sha}</b></span>
            <span>API 镜像 <b className="mono">{entry.api_image}</b></span>
            <span>Web 镜像 <b className="mono">{entry.web_image}</b></span>
          </div>
        </div>
      )}
    </div>
  );
}

function nowStamp() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* ============================================================
   公开展示页 · 时间线 changelog（ReleaseTimelineItem）
   ------------------------------------------------------------
   面向全部登录用户的「官网式」更新日志：左侧时间轴 + 版本节点。
   success → 完整可读卡（可点开详情 / 技术追溯）；generating·failed → 「整理中」轻节点（不外露失败）。
   ============================================================ */
function ReleaseTimelineItem({ entry, onOpen, last }) {
  React.useEffect(() => { refreshIcons(); });
  const gen = entry.generation_status;
  const done = gen === 'success';
  const [date, time] = (entry.deployed_at || ' ').split(' ');
  const [Y, M, D] = (date || '').split('-');

  return (
    <article className={`rl-tl-item${done ? '' : ' is-pending'}${last ? ' is-last' : ''}`}>
      <div className="rl-tl-when">
        <span className="rl-tl-md">{M}.{D}</span>
        <span className="rl-tl-yr mono">{Y}</span>
      </div>
      <div className="rl-tl-axis"><span className="rl-tl-dot" data-first={!!entry.is_first} /></div>

      {done ? (
        <button className="rl-tl-card" onClick={() => onOpen(entry)}>
          <div className="rl-tl-meta">
            <span className="rl-tl-ver mono">{entry.id}</span>
            {entry.is_first && <span className="rl-first-badge"><Icon name="flag" size={11} color="var(--blue-primary)" />首次记录</span>}
            <span className="rl-tl-ai"><Icon name="sparkles" size={11} color="var(--text-400)" />AI 生成</span>
            <span className="rl-tl-time mono">{time}</span>
          </div>
          <h3 className="rl-tl-title">{entry.title}</h3>
          <p className="rl-tl-summary">{entry.summary}</p>
          {entry.highlights.length > 0 && (
            <div className="rl-tl-hls">
              {entry.highlights.slice(0, 4).map((h, i) => {
                const c = REL_CHIP[h.kind];
                return (
                  <div className="rl-tl-hl" key={i}>
                    <span className="rl-hl-chip" style={{ color: c.c, background: c.bg }}><Icon name={c.icon} size={11} color={c.c} />{h.kind}</span>
                    <span className="rl-hl-txt">{h.text}</span>
                  </div>
                );
              })}
            </div>
          )}
          <div className="rl-tl-foot">
            <div className="rl-areas">{entry.impact_areas.map((a, i) => <span className="rl-area" key={i}>{a}</span>)}</div>
            <span className="rl-tl-more">查看详情<Icon name="arrow-right" size={14} color="var(--blue-primary)" /></span>
          </div>
        </button>
      ) : (
        <div className="rl-tl-card is-pending-card">
          <div className="rl-tl-meta">
            <span className="rl-tl-ver mono">{entry.id}</span>
            <span className="rl-tl-pending"><Icon name="loader-2" size={11} className="spin" color="var(--ai)" />更新说明整理中</span>
            <span className="rl-tl-time mono">{time}</span>
          </div>
          <h3 className="rl-tl-title">{entry.title}</h3>
          <p className="rl-tl-summary rl-muted">本次发布已成功记录，可读更新说明正在整理，稍后自动补全。</p>
        </div>
      )}
    </article>
  );
}

/* ============================================================
   发布更新履历 · 公开展示页（ReleasesPage）—— 平台级路由 releases
   ------------------------------------------------------------
   全部登录用户可读，只读「官网式」时间线。编辑收敛到维护台（releases-admin）。
   管理者视角下显「维护台」入口；首页「最新更新」点入仍自动展开最近一条。
   入口来源：左侧持久入口由 shell.jsx 的 NAV_PORTFOLIO 中 id=releases 提供（全登录可见）；
            首页「最新更新」入口由 LatestReleaseEntry 提供；二者均落本页只读时间线。
   ============================================================ */
function ReleasesPage({ onNavigate }) {
  const allList = useReleaseList();
  const [loading, setLoading] = React.useState(true);
  const [role, setRole] = React.useState('manager');   // manager 管理者（见维护台入口） | user 普通用户
  const [active, setActive] = React.useState(null);
  const [visible, setVisible] = React.useState(6);

  React.useEffect(() => { const t = setTimeout(() => setLoading(false), 600); return () => clearTimeout(t); }, []);
  React.useEffect(() => { refreshIcons(); });

  // 首页「最新更新」点入 → 自动展开最近一条已生成详情
  React.useEffect(() => {
    if (!loading && window.__openLatestRelease) {
      window.__openLatestRelease = false;
      const latest = allList.find(e => e.generation_status === 'success');
      if (latest) setActive(latest);
    }
  }, [loading]);

  if (loading) {
    return (
      <div className="content-inner page-fade">
        <Breadcrumb items={[{ label: '管理工作台' }, { label: '发布履历' }]} />
        <div className="page-head"><Skel w={240} h={28} r={6} /></div>
        <Skel w="100%" h={84} r={12} style={{ marginBottom: 18 }} />
        <div className="rl-list">{[0, 1, 2].map(i => <Card key={i} style={{ padding: 20 }}><Skel w="50%" h={18} /><Skel w="100%" h={44} style={{ marginTop: 12 }} /></Card>)}</div>
      </div>
    );
  }

  const list = allList;
  const shown = list.slice(0, visible);
  const empty = list.length === 0;
  const pending = list.filter(e => e.generation_status !== 'success').length;

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: '管理工作台' }, { label: '发布履历' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico" style={{ background: 'var(--blue-tint)' }}><Icon name="rocket" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">产品更新</h1>
          </div>
        </div>
        <div className="page-head-right">
          {/* 视角切换（演示权限态）：管理者可见维护台入口 / 普通用户仅可读 */}
          <div className="rl-role-seg" title="切换查看视角（演示权限态）">
            <button className="rl-role-btn" data-on={role === 'manager'} onClick={() => setRole('manager')}><Icon name="shield-check" size={13} color={role === 'manager' ? 'var(--blue-primary)' : 'var(--text-400)'} />管理者</button>
            <button className="rl-role-btn" data-on={role === 'user'} onClick={() => setRole('user')}><Icon name="user" size={13} color={role === 'user' ? 'var(--blue-primary)' : 'var(--text-400)'} />普通用户</button>
          </div>
          {role === 'manager' && (
            <Button variant="secondary" size="sm" icon="square-pen" onClick={() => onNavigate && onNavigate('releases-admin')}>维护台</Button>
          )}
        </div>
      </div>

      <div className="rl-hero">
        <div className="rl-hero-main">
          <div className="rl-hero-t">每一次发布，都在这里留下可读的痕迹</div>
          <div className="rl-hero-s">面向领导与业务的发布记录 —— 以可读摘要呈现每次更新带来的变化。履历由<b>管理者 / 研发 / 工程师发布后手动创建</b>，用自然语言描述变更、由 <b>AI 整合为结构化内容</b>；{role === 'manager' ? <>管理者在<b>维护台</b>新建与编辑</> : <>全部登录用户均可查看</>}。</div>
        </div>
        <span className="rl-intro-count mono">{list.length} 次发布</span>
      </div>

      {pending > 0 && (
        <div className="rl-pending-note"><Icon name="loader-2" size={14} className="spin" color="var(--ai)" />{pending} 条履历的更新说明正在整理中，稍后补全。</div>
      )}

      {empty ? (
        <Card style={{ marginTop: 4 }}>
          <EmptyState glyph="rocket" title="暂无发布记录" desc="完成一次发布后，由管理者 / 研发 / 工程师在维护台新建一条发布履历。" />
        </Card>
      ) : (
        <>
          <div className="rl-tl">
            {shown.map((e, i) => <ReleaseTimelineItem key={e.id} entry={e} onOpen={setActive} last={i === shown.length - 1 && visible >= list.length} />)}
          </div>
          {visible < list.length && (
            <button className="rl-loadmore" onClick={() => setVisible(v => v + 6)}>
              <Icon name="chevron-down" size={15} color="var(--text-500)" />更早的发布（剩余 {list.length - visible} 次）
            </button>
          )}
        </>
      )}

      {/* 公开页详情恒为只读（role=user）：编辑动作收敛到维护台 */}
      <ReleaseDrawer entry={active} role="user" onClose={() => setActive(null)} onSave={() => {}} />
    </div>
  );
}

/* ============================================================
   发布履历维护台 · 管理控制台（ReleasesAdminPage）—— 路由 releases-admin
   ------------------------------------------------------------
   治理分组下的统一维护入口：管理者在一张表里看全部履历，并对 AI 生成的文案
   （标题 / 摘要 / 更新点 / 影响范围 / 价值）逐条编辑。编辑即写入共享仓 →
   公开展示页与首页「最新更新」即时回读。技术追溯字段始终只读。
   canon：自动生成、无草稿 / 审批 / 手工增删；维护台只「编辑文案」，不创建 / 删除记录。
   ============================================================ */
function ReleaseAdminRow({ entry, onEdit }) {
  const gen = entry.generation_status;
  const g = REL_GEN[gen];
  const editable = gen !== 'generating';
  const statusLabel = gen === 'generating' ? '摘要生成中' : gen === 'failed' ? '待补摘要' : '已生成';
  return (
    <div className="rl-tr">
      <div className="rl-td rl-td-time mono">{entry.deployed_at}</div>
      <div className="rl-td rl-td-title">
        <div className="rl-row-name">{entry.title}{entry.is_first && <span className="rl-first-badge"><Icon name="flag" size={11} color="var(--blue-primary)" />首次</span>}</div>
        <div className="rl-row-areas">
          <span className="rl-row-id mono">{entry.id}</span>
          {entry.impact_areas.slice(0, 3).map((a, i) => <span className="rl-area" key={i}>{a}</span>)}
        </div>
      </div>
      <div className="rl-td">
        <span className="rl-gen-pill" style={{ color: g.c, background: g.bg }}>
          <Icon name={g.icon} size={11} color={g.c} className={gen === 'generating' ? 'spin' : undefined} />{statusLabel}
        </span>
      </div>
      <div className="rl-td rl-td-edit">
        {entry.edited_by
          ? <span className="rl-edited"><Icon name="pencil" size={11} color="var(--text-400)" />{entry.edited_by} · {entry.edited_at}</span>
          : <span className="rl-edited rl-auto"><Icon name="bot" size={11} color="var(--text-400)" />AI 自动 · 未编辑</span>}
      </div>
      <div className="rl-td rl-td-act">
        <button className="rl-edit-btn" disabled={!editable} onClick={() => editable && onEdit(entry)} title={editable ? '' : '摘要生成中，暂不可编辑'}>
          <Icon name="pencil" size={13} color="currentColor" />{gen === 'failed' ? '补写' : '编辑'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================
   新建发布履历 · Composer（自然语言 → AI 整合 → 校对 → 发布）
   ------------------------------------------------------------
   三段式 state：input（自然语言输入）→ working（AI 整合中）→ review（校对结构化草稿并发布）。
   复用 ReleaseEditForm 做 review 阶段的字段编辑；发布即 onPublish(entry) 写入 ReleaseStore。
   ============================================================ */
function relNowLocal() {
  const d = new Date(); const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
/* 标准「发布说明模板」—— 给管理者一个规范填写结构，便于 AI 整合时准确分类与提炼。
   REL_TEMPLATE_FIELDS 用于展开面板的逐项说明；REL_TEMPLATE_TEXT 是「套用模板」一键填入输入框的骨架。 */
const REL_TEMPLATE_FIELDS = [
  { label: '一句话概述', hint: '本次发布最核心的变化是什么' },
  { label: '具体改了什么', hint: '逐条列出：功能 / 体验 / 规则 / 后台能力' },
  { label: '解决的问题 · 背景', hint: '为什么做这次发布' },
  { label: '影响范围', hint: '涉及哪些模块 / 看板 / 角色' },
  { label: '可感知价值', hint: '让谁、在哪个环节、变好了什么' },
];
const REL_TEMPLATE_TEXT =
`【一句话概述】

【具体改了什么】
- 功能变化：
- 体验优化：
- 规则调整（如有）：
- 后台能力（如有）：

【解决的问题 / 背景】

【影响范围】

【可感知价值】
`;

function ReleaseComposer({ open, onClose, onPublish }) {
  const [stage, setStage] = React.useState('input');   // input | working | review
  const [nl, setNl] = React.useState('');
  const [when, setWhen] = React.useState(relNowLocal());
  const [draft, setDraft] = React.useState(null);
  const [usedAI, setUsedAI] = React.useState(true);
  const [tplOpen, setTplOpen] = React.useState(false);   // 发布说明模板展开/收起
  React.useEffect(() => { if (open) { setStage('input'); setNl(''); setDraft(null); setWhen(relNowLocal()); setTplOpen(false); } }, [open]);
  React.useEffect(() => { refreshIcons(); });

  const run = async () => {
    if (!nl.trim()) return;
    setStage('working');
    const hasAI = !!(window.claude && window.claude.complete);
    setUsedAI(hasAI);
    const s = await relAIStructure(nl);
    setDraft({ title: s.title, summary: s.summary, highlights: s.highlights, impact_areas: s.impact_areas, value_note: s.value_note });
    setStage('review');
  };
  // 手动填写：跳过 AI 整合，直接把原始描述带入校对草稿（对齐仓库 ReleaseComposer.manualFill）。
  const manualFill = () => {
    if (!nl.trim()) return;
    setUsedAI(false);
    const firstLine = nl.trim().split('\n')[0].slice(0, 40);
    setDraft({ title: firstLine || '本次发布', summary: nl.trim(), highlights: [], impact_areas: [], value_note: '' });
    setStage('review');
  };
  const publish = () => {
    const clean = {
      title: (draft.title || '').trim(),
      summary: (draft.summary || '').trim(),
      highlights: draft.highlights.filter(h => h.text.trim()),
      impact_areas: draft.impact_areas.map(s => s.trim()).filter(Boolean),
      value_note: (draft.value_note || '').trim(),
    };
    onPublish(relNewEntry(clean, { deployed_at: when.replace('T', ' ') }));
  };

  const footer =
    stage === 'input' ? (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="t-micro" style={{ color: 'var(--text-400)', flex: 1 }}>用一段自然语言描述本次发布，AI 会整合为结构化履历，你可在下一步校对。</span>
        <Button variant="ghost" onClick={onClose}>取消</Button>
        <Button variant="secondary" icon="square-pen" disabled={!nl.trim()} onClick={manualFill}>手动填写</Button>
        <Button variant="primary" icon="sparkles" disabled={!nl.trim()} onClick={run}>AI 整合生成</Button>
      </div>
    ) : stage === 'review' ? (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="t-micro" style={{ color: 'var(--text-400)', flex: 1 }}>校对无误后发布；发布后展示页与首页「最新更新」即时可见。</span>
        <Button variant="ghost" icon="arrow-left" onClick={() => setStage('input')}>重新整合</Button>
        <Button variant="primary" icon="rocket" disabled={!draft || !draft.title.trim()} onClick={publish}>确认并发布</Button>
      </div>
    ) : null;

  return (
    <Drawer open={open} onClose={onClose} width={660}
      title="新建发布履历" sub="自然语言描述 · AI 整合为结构化履历后发布"
      icon={{ name: 'rocket', color: 'var(--blue-primary)' }}
      footer={footer}>

      {stage === 'input' && (
        <div className="rl-cmp">
          <label className="rl-field">
            <span className="rl-field-k">这次发布改了什么？ <small>（自然语言，尽量说清变化与影响）</small></span>
            <textarea className="rl-textarea" rows={6} autoFocus value={nl} placeholder="例如：把履约调度看板做成支持多区域对比，异常能一键下钻到订单明细，首屏加载也变快了…"
              onChange={e => setNl(e.target.value)} />
          </label>

          {/* 发布说明模板：点 icon 展开标准模板，可一键套用到上方输入框。
              给管理者一个规范填写结构，让 AI 整合时能更准确地分类与提炼。 */}
          <div className="rl-tpl">
            <button className="rl-tpl-toggle" data-on={tplOpen} onClick={() => setTplOpen(o => !o)}>
              <Icon name="layout-template" size={15} color="var(--blue-primary)" />
              <span className="rl-tpl-toggle-t">发布说明模板</span>
              <span className="rl-tpl-toggle-s">按模板填写，AI 整合效果更好</span>
              <Icon name={tplOpen ? 'chevron-up' : 'chevron-down'} size={16} color="var(--text-400)" />
            </button>
            {tplOpen && (
              <div className="rl-tpl-body">
                <div className="rl-tpl-card">
                  {REL_TEMPLATE_FIELDS.map((f, i) => (
                    <div className="rl-tpl-row" key={i}>
                      <span className="rl-tpl-label">{f.label}</span>
                      <span className="rl-tpl-hint">{f.hint}</span>
                    </div>
                  ))}
                </div>
                <div className="rl-tpl-acts">
                  <Button variant="secondary" size="sm" icon="clipboard-list" onClick={() => setNl(REL_TEMPLATE_TEXT)}>套用模板到输入框</Button>
                </div>
              </div>
            )}
          </div>

          <label className="rl-field">
            <span className="rl-field-k">发布时间</span>
            <input className="rl-input" type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} style={{ maxWidth: 240 }} />
          </label>
        </div>
      )}

      {stage === 'working' && (
        <div className="rl-cmp-working">
          <Icon name="loader-2" size={26} color="var(--ai)" className="spin" />
          <div className="rl-cmp-working-t">AI 正在整合为结构化发布履历…</div>
          <div className="rl-cmp-working-s">解析自然语言 → 提炼标题 / 摘要 / 关键更新点 / 影响范围 / 价值</div>
        </div>
      )}

      {stage === 'review' && draft && (
        <div className="rl-cmp">
          <div className="rl-edit-banner" style={{ background: 'var(--ai-soft)', borderColor: 'color-mix(in oklch, var(--ai) 30%, white)' }}>
            <Icon name="sparkles" size={14} color="var(--ai)" />
            <span>{usedAI ? 'AI 已整合为结构化草稿' : 'AI 暂不可用，已用本地规则生成草稿'}，请校对后发布。任意字段都可继续修改。</span>
          </div>
          <ReleaseEditForm draft={draft} setDraft={setDraft} entry={{}} />
        </div>
      )}
    </Drawer>
  );
}

function ReleasesAdminPage({ onNavigate }) {
  const list = useReleaseList();
  const [active, setActive] = React.useState(null);
  const [toast, setToast] = React.useState(null);
  const [q, setQ] = React.useState('');
  const [previewOpen, setPreviewOpen] = React.useState(false);   // 「查看公开展示页」= 预览弹窗（与总入口右上角发布履历弹窗同一组件）
  const [composerOpen, setComposerOpen] = React.useState(false); // 新建发布履历（自然语言 → AI 整合 → 发布）
  React.useEffect(() => { refreshIcons(); });

  const handleSave = (updated) => {
    ReleaseStore.update(updated);
    setActive(updated);
    setToast({ msg: '已保存 · 公开展示页与首页「最新更新」已回读最新文案' });
  };

  // 新建发布：把 AI 整合后的结构化履历叙入仓顶部（最新在前），公开页即时可见。
  const handleCreate = (entry) => {
    ReleaseStore.set([entry, ...ReleaseStore.get()]);
    setComposerOpen(false);
    setToast({ msg: `已发布「${entry.title}」· ${entry.id} · 公开展示页已更新` });
  };

  const editedCount = list.filter(e => e.edited_by).length;
  const autoCount = list.filter(e => !e.edited_by && e.generation_status === 'success').length;
  const pendingCount = list.filter(e => e.generation_status !== 'success').length;

  const kw = q.trim().toLowerCase();
  const filtered = kw
    ? list.filter(e => (e.title + e.id + e.impact_areas.join('')).toLowerCase().includes(kw))
    : list;

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: '治理' }, { label: '发布履历维护' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico" style={{ background: 'var(--blue-tint)' }}><Icon name="square-pen" size={22} color="var(--blue-primary)" /></span>
          <div>
            <h1 className="t-h1">发布履历维护</h1>
          </div>
        </div>
        <div className="page-head-right">
          <Button variant="secondary" size="sm" icon="eye" onClick={() => setPreviewOpen(true)}>预览公开展示页</Button>
          <Button variant="primary" size="sm" icon="plus" onClick={() => setComposerOpen(true)}>新建发布履历</Button>
        </div>
      </div>

      <div className="rl-admin-stats">
        <div className="rl-stat"><div className="rl-stat-k">全部履历</div><div className="rl-stat-v">{list.length}<small>条</small></div></div>
        <div className="rl-stat"><div className="rl-stat-k">已人工校订</div><div className="rl-stat-v">{editedCount}<small>条</small></div></div>
        <div className="rl-stat"><div className="rl-stat-k">AI 整合生成</div><div className="rl-stat-v">{autoCount}<small>条</small></div></div>
        <div className="rl-stat"><div className="rl-stat-k">待补摘要</div><div className="rl-stat-v">{pendingCount}<small>条</small></div></div>
      </div>

      <div className="rl-admin-toolbar">
        <div className="rl-search">
          <Icon name="search" size={15} color="var(--text-400)" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="搜索标题 / 编号 / 影响范围" />
        </div>
        <span className="t-micro" style={{ color: 'var(--text-400)', marginLeft: 'auto' }}>共 {filtered.length} 条</span>
      </div>

      <div className="rl-table">
        <div className="rl-tr rl-th">
          <div className="rl-td">发布时间</div>
          <div className="rl-td">标题 / 影响范围</div>
          <div className="rl-td">状态</div>
          <div className="rl-td">最后编辑</div>
          <div className="rl-td rl-td-act">操作</div>
        </div>
        {filtered.length === 0
          ? <div style={{ padding: 28 }}><EmptyState glyph="search" title="无匹配记录" desc="换个关键词试试。" /></div>
          : filtered.map(e => <ReleaseAdminRow key={e.id} entry={e} onEdit={setActive} />)}
      </div>

      {/* 维护台抽屉：autoEdit 直接进编辑态（管理者视角） */}
      <ReleaseDrawer entry={active} role="manager" autoEdit onClose={() => setActive(null)} onSave={handleSave} onToast={(msg) => setToast({ msg })} />
      {/* 预览弹窗：与总入口右上角「发布履历」同一只读组件，管理者可在此查看发布后的实际效果，关闭即返回继续编辑。 */}
      <ReleaseChangelogModal open={previewOpen} onClose={() => setPreviewOpen(false)} />
      <ReleaseComposer open={composerOpen} onClose={() => setComposerOpen(false)} onPublish={handleCreate} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

/* ============================================================
   公开弹窗 · 发布履历浏览器（ReleaseChangelogModal）
   ------------------------------------------------------------
   总入口官网点「发布履历」→ 弹出只读窗口：仅承载发布履历展示页，可查看、可关闭、
   不可编辑（无视角切换 / 无维护入口 / 无技术追溯编辑）。窗体内无限懒加载：滚动到底
   自动续读下一批，直到平台全部发布历史浏览到底。
   ============================================================ */
function ReleaseModalEntry({ entry, last }) {
  React.useEffect(() => { refreshIcons(); });
  const gen = entry.generation_status;
  const done = gen === 'success';
  const [date, time] = (entry.deployed_at || ' ').split(' ');
  const [Y, M, D] = (date || '').split('-');

  return (
    <article className={`rl-tl-item${done ? '' : ' is-pending'}${last ? ' is-last' : ''}`}>
      <div className="rl-tl-when">
        <span className="rl-tl-md">{M}.{D}</span>
        <span className="rl-tl-yr mono">{Y}</span>
      </div>
      <div className="rl-tl-axis"><span className="rl-tl-dot" data-first={!!entry.is_first} /></div>
      <div className={`rl-tl-card${done ? '' : ' is-pending-card'}`}>
        <div className="rl-tl-meta">
          <span className="rl-tl-ver mono">{entry.id}</span>
          {done && entry.is_first && <span className="rl-first-badge"><Icon name="flag" size={11} color="var(--blue-primary)" />首次记录</span>}
          {done
            ? <span className="rl-tl-ai"><Icon name="sparkles" size={11} color="var(--text-400)" />AI 生成</span>
            : <span className="rl-tl-pending"><Icon name="loader-2" size={11} className="spin" color="var(--ai)" />更新说明整理中</span>}
          <span className="rl-tl-time mono">{time}</span>
        </div>
        <h3 className="rl-tl-title">{entry.title}</h3>
        {done ? (
          <>
            <p className="rl-tl-summary">{entry.summary}</p>
            {entry.highlights.length > 0 && (
              <div className="rl-tl-hls">
                {entry.highlights.map((h, i) => {
                  const c = REL_CHIP[h.kind];
                  return (
                    <div className="rl-tl-hl" key={i}>
                      <span className="rl-hl-chip" style={{ color: c.c, background: c.bg }}><Icon name={c.icon} size={11} color={c.c} />{h.kind}</span>
                      <span className="rl-hl-txt">{h.text}</span>
                    </div>
                  );
                })}
              </div>
            )}
            {entry.impact_areas.length > 0 && (
              <div className="rl-areas" style={{ marginTop: 13 }}>{entry.impact_areas.map((a, i) => <span className="rl-area" key={i}>{a}</span>)}</div>
            )}
            {entry.value_note && (
              <div className="rl-value" style={{ marginTop: 13 }}><Icon name="quote" size={14} color="var(--blue-primary)" /><p>{entry.value_note}</p></div>
            )}
          </>
        ) : (
          <p className="rl-tl-summary rl-muted">本次发布已成功记录，可读更新说明正在整理，稍后自动补全。</p>
        )}
      </div>
    </article>
  );
}

function ReleaseChangelogModal({ open, onClose }) {
  const all = useReleaseList();
  const [visible, setVisible] = React.useState(4);
  const scrollRef = React.useRef(null);
  const sentinelRef = React.useRef(null);
  const busy = React.useRef(false);

  React.useEffect(() => { if (open) { setVisible(4); busy.current = false; } }, [open]);
  React.useEffect(() => { refreshIcons(); });

  // ESC 关闭
  React.useEffect(() => {
    if (!open) return;
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open]);

  const hasMore = visible < all.length;

  // 无限懒加载：滚动接近底部 → 续读下一批（scroll 监听，跨环境稳定）
  React.useEffect(() => {
    if (!open) return;
    const root = scrollRef.current;
    if (!root) return;
    const maybeLoad = () => {
      if (busy.current) return;
      if (visible >= all.length) return;
      if (root.scrollTop + root.clientHeight >= root.scrollHeight - 180) {
        busy.current = true;
        setTimeout(() => { setVisible(v => Math.min(v + 3, all.length)); busy.current = false; }, 520);
      }
    };
    root.addEventListener('scroll', maybeLoad, { passive: true });
    // 内容不足一屏时（仍有更多）自动补一批，保证可一直读到底
    if (root.scrollHeight <= root.clientHeight + 12 && visible < all.length && !busy.current) {
      busy.current = true;
      setTimeout(() => { setVisible(v => Math.min(v + 3, all.length)); busy.current = false; }, 520);
    }
    return () => root.removeEventListener('scroll', maybeLoad);
  }, [open, visible, all.length]);

  if (!open) return null;
  const shown = all.slice(0, visible);

  return (
    <div className="rl-modal-overlay" onClick={onClose}>
      <div className="rl-modal" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="发布履历">
        <header className="rl-modal-head">
          <div className="rl-modal-head-l">
            <span className="rl-modal-ico"><Icon name="rocket" size={18} color="var(--blue-primary)" /></span>
            <div>
              <div className="rl-modal-title">产品更新 · 发布履历</div>
              <div className="rl-modal-sub">每一次生产部署带来的变化 · 共 {all.length} 次发布</div>
            </div>
          </div>
          <button className="rl-modal-close" onClick={onClose} title="关闭"><Icon name="x" size={18} color="var(--text-500)" /></button>
        </header>
        <div className="rl-modal-body" ref={scrollRef}>
          <div className="rl-tl rl-modal-tl">
            {shown.map((e, i) => <ReleaseModalEntry key={e.id} entry={e} last={!hasMore && i === shown.length - 1} />)}
          </div>
          {hasMore ? (
            <div className="rl-modal-sentinel" ref={sentinelRef}>
              <span className="rl-modal-loading"><Icon name="loader-2" size={15} className="spin" color="var(--text-400)" />加载更早的发布…</span>
            </div>
          ) : (
            <div className="rl-modal-end"><span className="rl-modal-end-line" />已浏览全部 {all.length} 次发布<span className="rl-modal-end-line" /></div>
          )}
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { ReleasesPage, ReleasesAdminPage, ReleaseChangelogModal, ReleaseComposer, LatestReleaseEntry, RELEASES, ReleaseStore, useReleaseList, relGenReduce, relCanEdit, relAIStructure });
