/* ============================================================
   A2A 执行会话监看（pages_a2a_monitor.jsx）· issue #415 · 全屏覆盖层
   ------------------------------------------------------------
   原生移植自灰度基线方案稿 415-a2a-monitor/src/{App.tsx,data.ts,meta.ts}
   （TSX → 老 Babel 架构）。语义严格对齐 ADR-0015 / PRD #410：
     · 十类消息：dispatch/clarify_q/clarify_a/predata_req/predata_deliver/
       progress/blocker/deliver/terminate/ack
     · 四级补齐闸门：field(事务字段) → predoc(前置产物) → memory(项目记忆)
       → asset(经验资产)；四级不中 → 断点上报（不编造）
     · 轮次口径：澄清往返 + 验收退回迭代合并计轮，上限 10
     · 会话状态机 9 态 + 断点等人红框 + 答复框理由必填 + 超限三选一
   入口（评审统一）：任何「交互记录」入口都打开本覆盖层——事务池事务卡徽标、
     事务详情抽屉（TpTaskDrawer，含项目主页「阶段性目标 → 关联事务」路径）完全同一视图。
     会话与单个事务一一绑定（人↔AI 与 AI↔AI 同一时间线留痕）；不设独立的
     跨事务会话列表页——执行卡点在具体事务单据上体现，无需单独列表（评审结论）。
     不新增路由，纯页内 state。全局暴露 A2AMonitorOverlay(task, onClose)。
   数据/视图映射内联于本文件，全局前缀 A2A_ / A2AMonitor，避免撞名。
   复用老真组件：Icon / Button / Card / Pill / Tag / StatusBar / EmptyState。
   ============================================================ */

/* ---------------- 视图映射（meta.ts） ---------------- */
/* tone 取自 STATUS 表键；icon 为 lucide 名 */
const A2A_MSG_META = {
  dispatch:        { label: '派发',     icon: 'send',              tone: 'info' },
  clarify_q:       { label: '澄清问',   icon: 'help-circle',       tone: 'neutral' },
  clarify_a:       { label: '澄清答',   icon: 'message-square-text', tone: 'ai' },
  predata_req:     { label: '前置数据请求', icon: 'database',      tone: 'neutral' },
  predata_deliver: { label: '前置数据交付', icon: 'database-zap',  tone: 'ai' },
  progress:        { label: '进度回报', icon: 'activity',          tone: 'info' },
  blocker:         { label: '断点上报', icon: 'octagon-alert',     tone: 'danger' },
  deliver:         { label: '成果交付', icon: 'package-check',     tone: 'success' },
  terminate:       { label: '终止通知', icon: 'circle-stop',       tone: 'warning' },
  ack:             { label: '确认回执', icon: 'check-check',        tone: 'neutral' },
  /* 通用留痕消息：无结构化 A2A 会话的事务，由 task.interaction.log 逐轮条目适配而来 */
  human_msg:       { label: '人工裁决', icon: 'user-round',         tone: 'warning' },
  ai_msg:          { label: 'AI 往来',  icon: 'bot',                tone: 'neutral' },
};

const A2A_STATE_META = {
  running:        { label: '进行中',   tone: 'info',    icon: 'loader' },
  wait_us:        { label: '等待我方', tone: 'warning', icon: 'clock' },
  wait_them:      { label: '等待对方', tone: 'neutral', icon: 'clock' },
  blocked:        { label: '断点等人', tone: 'danger',  icon: 'hand' },
  deliver_review: { label: '成果待验', tone: 'ai',      icon: 'scan-search' },
  rework:         { label: '退回迭代', tone: 'warning', icon: 'corner-up-left' },
  closed:         { label: '已收口',   tone: 'success', icon: 'circle-check' },
  terminated:     { label: '已终止',   tone: 'neutral', icon: 'circle-stop' },
  escalated:      { label: '超限升级', tone: 'danger',  icon: 'triangle-alert' },
};

const A2A_GATE_META = {
  field:  { label: '事务字段', idx: 0 },
  predoc: { label: '前置产物', idx: 1 },
  memory: { label: '项目记忆', idx: 2 },
  asset:  { label: '经验资产', idx: 3 },
};

const A2A_GATE_ORDER = ['field', 'predoc', 'memory', 'asset'];

const A2A_PARTY_META = {
  // 我方（Agent / 验收 AI / 负责人）统一在右；对端在左 —— R2 人机口径统一，靠 side 而非样式区分
  our_agent: { label: '我方事务代表 Agent', short: '我方 Agent', icon: 'bot',       side: 'right' },
  verify_ai: { label: '我方验收 AI',        short: '验收 AI',    icon: 'scan-search', side: 'right' },
  owner:     { label: '项目负责人（人工）', short: '负责人',     icon: 'user-round',  side: 'right' },
  peer_ai:   { label: '外部执行 AI', short: '外部 AI', icon: 'cpu', side: 'left' },
};

/* ---------------- Mock 数据 ----------------
   口径：会话与当前阶段目标「知识中枢搭建（07-01 → 07-30）」的执行事务池一一绑定：
   T-204 数据模型 / T-210 智能问答对接（9/10 轮多轮澄清）/ T-211 批量导入工具
   （交互已超限升级）/ T-206 接口文档（历史已收口）。每个会话的 taskId 必须
   指向真实存在的事务（会话绑定单个事务，评审统一）。
   ⚠后端契约：GET /api/exec-tasks/{id}/a2a-sessions → 本结构。 */
/* 主会话：数据模型类·多轮四级补齐→断点→达成开工 */
const A2A_MAIN_TIMELINE = [
  { id: 'm1', type: 'dispatch', party: 'our_agent', countsRound: false, time: '09:12',
    title: '派发事务结构化包',
    body: '已向外部执行 AI 推送事务结构化包：事务说明书 + 交付物规格（知识条目/标签/版本三表 DDL + 迁移与回滚脚本 + 数据字典）+ 结构化输入引用（知识库需求 PRD·数据字典章节）。小类＝研发交付·数据模型。',
    attachments: ['事务结构化包.json', '输入引用×2'] },
  { id: 'm2', type: 'ack', party: 'peer_ai', countsRound: false, time: '09:12',
    title: '确认回执 · 已接收',
    body: '已接收事务包，开始理解背景。预计需就版本策略与标签层级做澄清。' },
  { id: 'm3', type: 'clarify_q', party: 'peer_ai', round: 1, countsRound: true, time: '09:14',
    title: '澄清问 · 版本表粒度？',
    body: '知识条目每次编辑存全量快照还是差量补丁？影响表结构与存储估算，请补齐。' },
  { id: 'm4', type: 'clarify_a', party: 'our_agent', round: 1, countsRound: true, time: '09:14',
    title: '澄清答 · 命中一级：事务字段',
    body: '版本策略＝全量快照 + 保留最近 50 版。此信息在事务交付物规格「版本策略」字段直接给出，无需外查。',
    gate: { level: 'field', source: 'EV-1 事务字段·交付物规格.版本策略' } },
  { id: 'm5', type: 'clarify_q', party: 'peer_ai', round: 2, countsRound: true, time: '09:17',
    title: '澄清问 · 标签是否多级？上限？',
    body: '标签表需确定是否支持层级与数量约束，否则无法定外键与索引。' },
  { id: 'm6', type: 'predata_req', party: 'peer_ai', round: 2, countsRound: true, time: '09:17',
    title: '前置数据请求 · 标签体系草案',
    body: '请提供标签体系草案与层级约束，避免建模后返工。' },
  { id: 'm7', type: 'clarify_a', party: 'our_agent', round: 2, countsRound: true, time: '09:18',
    title: '澄清答 · 命中二级：前置产物',
    body: '从依赖前置事务「知识库需求 PRD」数据字典章节提取：两级标签、一级≤ 12 个。事务字段未含，逐级下探至前置产物命中。',
    gate: { level: 'predoc', source: 'EV-2 前置产物·知识库需求 PRD#数据字典' } },
  { id: 'm8', type: 'predata_deliver', party: 'our_agent', round: 2, countsRound: true, time: '09:19',
    title: '前置数据交付 · 存量数据规模',
    body: '存量知识约 12,000 条、日增约 40 条，散落 Excel/CSV。数据来自项目记忆·存量盘点台账。',
    gate: { level: 'memory', source: 'EV-3 项目记忆·存量盘点台账 2026-06' },
    attachments: ['存量盘点表.csv'] },
  { id: 'm9', type: 'progress', party: 'peer_ai', countsRound: false, time: '09:24',
    title: '进度回报 · 建模中',
    body: '约束已充分，开始三表建模与索引设计。预计 30 分钟内出第一版 DDL。' },
  { id: 'm10', type: 'clarify_q', party: 'peer_ai', round: 3, countsRound: true, time: '09:31',
    title: '澄清问 · 迁移脚本有无公司既定规范？',
    body: '命名、回滚要求、灰度策略希望对齐公司既有规范，避免风格漂移。' },
  { id: 'm11', type: 'clarify_a', party: 'our_agent', round: 3, countsRound: true, time: '09:32',
    title: '澄清答 · 命中四级：经验资产',
    body: '命中经验资产库「数据迁移脚本规范 v2.0」：正反向脚本成对、灰度分批、可重入。前三级（字段/前置/记忆）均无，下探至经验资产命中。',
    gate: { level: 'asset', source: 'EV-4 经验资产·数据迁移脚本规范 v2.0' },
    attachments: ['迁移脚本规范 v2.0.md'] },
  { id: 'm12', type: 'clarify_q', party: 'peer_ai', round: 4, countsRound: true, time: '09:40',
    title: '澄清问 · 存量数据含客户手机号，入仓脱敏口径？',
    body: '存量问答数据中含客服工号与客户手机号。入仓是否脱敏、怎么脱敏属数据合规判断，请明确。' },
  { id: 'm13', type: 'blocker', party: 'our_agent', round: 4, countsRound: true, time: '09:41',
    title: '断点上报 · 四级补齐失败，升级等人',
    body: '脱敏口径属数据合规判断：事务字段无、前置产物无、项目记忆无、经验资产库无匹配规则。四级补齐全部落空，不编造，升级为断点等负责人裁处。',
    gate: undefined },
  { id: 'm14', type: 'clarify_a', party: 'owner', round: 4, countsRound: true, time: '10:05',
    title: '人工介入 · 负责人答复脱敏口径',
    body: '负责人裁处：客户手机号加密存储、仅授权接口可解密；客服工号保留明文。决策理由已记录，AI 已提炼候选规则「客户敏感字段入仓→加密存储」挂待确认区。' },
  { id: 'm15', type: 'progress', party: 'peer_ai', countsRound: false, time: '10:12',
    title: '进度回报 · 采纳口径，定稿中',
    body: '已按脱敏口径调整模型与迁移脚本，正在收尾。即将提交成果交付。' },
  { id: 'm16', type: 'deliver', party: 'peer_ai', round: 5, countsRound: true, time: '10:20',
    title: '成果交付 · 三表 DDL + 迁移脚本 + 对方自验收',
    body: '交付知识条目/标签/版本三表 DDL、正反向迁移脚本与数据字典。附对方自验收：字段覆盖 PRD 数据字典、脚本符合迁移规范 v2.0、脱敏口径已落实。',
    attachments: ['schema_v1.sql', '数据字典.md'],
    selfCheck: { grade: '对方自评：合格', note: '已按迁移脚本规范 v2.0 逐条自检；敏感字段加密存储。' } },
  { id: 'm17', type: 'ack', party: 'verify_ai', countsRound: false, time: '10:21',
    title: '确认回执 · 转我方验收 AI 复核',
    body: '成果已收，进入我方验收 AI 计分流程（验收主权不外移）。会话保留，退回将在会话内迭代、合并计轮。' },
];

/* T-210 会话（多轮澄清 + 两次验收退回，9/10 轮·成果待验）——与事务池 T-210
   「外部 AI 智能问答对接（澄清多轮）」绑定，接近上限的典型样本 */
const A2A_QA_TIMELINE = [
  { id: 'q1', type: 'dispatch', party: 'our_agent', countsRound: false, time: '昨 09:30',
    title: '派发事务结构化包',
    body: '推送事务包：将知识检索能力对接外部问答 Agent，打通检索→问答链路。交付物＝对接联调记录 + 会话留痕；回答必须带证据出处。小类＝研发交付·后端接口。',
    attachments: ['事务结构化包.json', '输入引用×1'] },
  { id: 'q2', type: 'ack', party: 'peer_ai', countsRound: false, time: '昨 09:31', title: '确认回执 · 已接收', body: '已接收事务包，开始核对检索契约与问答输入 schema。' },
  { id: 'q3', type: 'clarify_q', party: 'peer_ai', round: 1, countsRound: true, time: '昨 09:40', title: '澄清问 · 检索契约以哪版为准？', body: '检索接口存在 v0.9 草案与 v1.0 两版契约，问答输入映射需锁定版本。' },
  { id: 'q4', type: 'clarify_a', party: 'our_agent', round: 1, countsRound: true, time: '昨 09:41', title: '澄清答 · 命中一级：事务字段', body: '以事务输入引用给出的检索契约 v1.0 为准，无需外查。', gate: { level: 'field', source: 'EV-1 事务字段·输入引用 检索契约 v1.0' } },
  { id: 'q5', type: 'clarify_q', party: 'peer_ai', round: 2, countsRound: true, time: '昨 10:05', title: '澄清问 · 证据出处的字段格式？', body: '回答携带的证据出处需要条目 ID 还是含章节锚点的定位串？影响输出 schema。' },
  { id: 'q6', type: 'clarify_a', party: 'our_agent', round: 2, countsRound: true, time: '昨 10:07', title: '澄清答 · 命中二级：前置产物', body: '从前置「会话质检 PRD」证据规范章节提取：条目 ID + 章节锚点 + 命中片段三段式。', gate: { level: 'predoc', source: 'EV-2 前置产物·会话质检 PRD#证据规范' } },
  { id: 'q7', type: 'predata_req', party: 'peer_ai', round: 3, countsRound: true, time: '昨 10:30', title: '前置数据请求 · 样例问答对', body: '请提供 20 组带标准答案的样例问答对，用于链路联调与出处校验。' },
  { id: 'q8', type: 'predata_deliver', party: 'our_agent', round: 3, countsRound: true, time: '昨 10:36', title: '前置数据交付 · 样例问答对 20 组', body: '样例来自项目记忆·高频咨询聚类样本，含标准答案与出处标注。', gate: { level: 'memory', source: 'EV-3 项目记忆·高频咨询聚类样本 2026-06' }, attachments: ['qa_samples_20.json'] },
  { id: 'q9', type: 'clarify_q', party: 'peer_ai', round: 4, countsRound: true, time: '昨 11:20', title: '澄清问 · 检索超时与重试策略？', body: '检索接口超时后问答侧重试几次、间隔多少，有无公司既定规范？' },
  { id: 'q10', type: 'clarify_a', party: 'our_agent', round: 4, countsRound: true, time: '昨 11:22', title: '澄清答 · 命中四级：经验资产', body: '命中经验资产库「外部服务调用规范 v1.3」：超时 2s、重试 2 次、指数退避。前三级均无，下探至经验资产命中。', gate: { level: 'asset', source: 'EV-4 经验资产·外部服务调用规范 v1.3' } },
  { id: 'q11', type: 'deliver', party: 'peer_ai', round: 5, countsRound: true, time: '昨 15:40', title: '成果交付 · 第 1 版联调记录', body: '端到端链路打通，样例 20 组问答全部返回。附对方自验收：出处覆盖率 85%。', selfCheck: { grade: '对方自评：合格', note: '出处覆盖率 85%' }, attachments: ['联调记录_v1.md'] },
  { id: 'q12', type: 'clarify_a', party: 'verify_ai', round: 6, countsRound: true, time: '昨 16:10', title: '验收退回 · 出处覆盖不达标', body: '验收标准要求回答必须带证据出处：实测 3 组回答缺出处。退回迭代（会话内，合并计轮）。' },
  { id: 'q13', type: 'deliver', party: 'peer_ai', round: 7, countsRound: true, time: '今 09:20', title: '成果交付 · 第 2 版', body: '缺出处场景改为「无把握不作答 + 转人工提示」，出处覆盖率 100%；长文本片段截断待修。', selfCheck: { grade: '对方自评：合格', note: '出处覆盖率 100%' }, attachments: ['联调记录_v2.md'] },
  { id: 'q14', type: 'clarify_a', party: 'verify_ai', round: 8, countsRound: true, time: '今 09:50', title: '验收退回 · 长文本片段截断', body: '命中片段超过 500 字被硬截断，证据不完整。再次退回。' },
  { id: 'q15', type: 'deliver', party: 'peer_ai', round: 9, countsRound: true, time: '今 10:40', title: '成果交付 · 第 3 版 + 对方自验收', body: '片段按语义边界截断并附原文锚点。样例全量回归通过，提交终版联调记录。', selfCheck: { grade: '对方自评：合格', note: '样例 20 组全量回归通过' }, attachments: ['联调记录_v3.md', '会话日志.zip'] },
  { id: 'q16', type: 'ack', party: 'verify_ai', countsRound: false, time: '今 10:42', title: '确认回执 · 转我方验收 AI 复核', body: '成果已收，进入我方验收 AI 计分流程。已 9/10 轮，接近上限——再退回一轮将触发超限升级。' },
];

/* 超限升级态会话（10/10 轮，触发卡点升级）——与事务池 T-211「知识条目批量导入工具（久攻不下）」绑定（交互徒记 11/10 超限） */
const A2A_ESCALATED_TIMELINE = [
  { id: 'e1', type: 'dispatch', party: 'our_agent', countsRound: false, time: '昨 16:30', title: '派发事务结构化包', body: '交付物＝存量知识批量导入工具（CLI + 测试，导入准确率 ≥ 99%）。小类＝研发交付·导入工具。', attachments: ['事务结构化包.json'] },
  { id: 'e2', type: 'clarify_q', party: 'peer_ai', round: 1, countsRound: true, time: '昨 16:35', title: '澄清问 · 去重键定义？', body: '去重以标准问题文本为键还是含答案指纹？' },
  { id: 'e3', type: 'clarify_a', party: 'our_agent', round: 1, countsRound: true, time: '昨 16:36', title: '澄清答 · 命中一级：事务字段', body: '以归一化后的标准问题文本为去重键。', gate: { level: 'field', source: 'EV-1 事务字段·去重规则' } },
  { id: 'e4', type: 'deliver', party: 'peer_ai', round: 2, countsRound: true, time: '昨 17:10', title: '成果交付 · 第 1 版', body: '导入工具 v1，样本包实测准确率 97.2%。', selfCheck: { grade: '对方自评：合格', note: '自检通过' }, attachments: ['import_cli_v1.zip'] },
  { id: 'e5', type: 'clarify_a', party: 'verify_ai', round: 3, countsRound: true, time: '昨 17:30', title: '验收退回 · 准确率未达线', body: '验收不达标：97.2% < 99%，长文本剪切导致误判。退回迭代（会话内，合并计轮）。' },
  { id: 'e6', type: 'deliver', party: 'peer_ai', round: 4, countsRound: true, time: '昨 18:05', title: '成果交付 · 第 2 版', body: 'v2：修复剪切，实测 98.1%。', selfCheck: { grade: '对方自评：合格', note: '已修复剪切' }, attachments: ['import_cli_v2.zip'] },
  { id: 'e7', type: 'clarify_a', party: 'verify_ai', round: 5, countsRound: true, time: '昨 18:20', title: '验收退回 · 仍未达线', body: '98.1% 仍低于 99%：繁简体混用未归一。再次退回。' },
  { id: 'e8', type: 'deliver', party: 'peer_ai', round: 6, countsRound: true, time: '今 09:10', title: '成果交付 · 第 3 版', body: 'v3：增加繁简归一，实测 98.6%。', selfCheck: { grade: '对方自评：合格', note: '' }, attachments: ['import_cli_v3.zip'] },
  { id: 'e9', type: 'clarify_a', party: 'verify_ai', round: 7, countsRound: true, time: '今 09:25', title: '验收退回 · 未达线', body: '98.6%：同义句式未合并。退回。' },
  { id: 'e10', type: 'deliver', party: 'peer_ai', round: 8, countsRound: true, time: '今 10:02', title: '成果交付 · 第 4 版', body: 'v4：同义句式合并，实测 98.9%。', selfCheck: { grade: '对方自评：合格', note: '' }, attachments: ['import_cli_v4.zip'] },
  { id: 'e11', type: 'clarify_a', party: 'verify_ai', round: 9, countsRound: true, time: '今 10:18', title: '验收退回 · 接近但未达标', body: '98.9% 接近但仍未达 99%，退回。' },
  { id: 'e12', type: 'deliver', party: 'peer_ai', round: 10, countsRound: true, time: '今 11:00', title: '成果交付 · 第 5 版', body: 'v5：实测 98.95%，剩余误差集中在无标准答案的孤立问题。', selfCheck: { grade: '对方自评：合格', note: '' }, attachments: ['import_cli_v5.zip'] },
  { id: 'e13', type: 'blocker', party: 'our_agent', round: 10, countsRound: true, time: '今 11:01', title: '超限升级 · 已达 10/10 轮', body: '会话往返（澄清 + 验收退回合计）已达上限 10 轮仍未收口。触发卡点，升级负责人裁处：继续迭代 / 降标验收 / 终止重拆。双 AI 停止空转，等待裁决。' },
];

const A2A_SESSIONS = [
  { id: 'A2A-2026-0007', taskId: 'T-204', taskTitle: '知识条目数据模型与迁移',
    state: 'deliver_review', round: 5, roundCap: 10, peer: '外部执行 AI · 数据工程组',
    subcat: '研发交付·数据模型', updatedAt: '3 分钟前',
    six: {
      goal: '设计知识条目/标签/版本三表并产出迁移脚本',
      deliverable: '三表 DDL + 正反向迁移脚本 + 数据字典',
      acceptance: '字段覆盖 PRD 数据字典 / 脚本符合迁移规范 / 敏感字段脱敏落实',
      importance: 4, dueAt: '2026-07-10（周五）18:00', subcat: '研发交付·数据模型',
    },
    timeline: A2A_MAIN_TIMELINE },
  { id: 'A2A-2026-0011', taskId: 'T-210', taskTitle: '外部 AI 智能问答对接（澄清多轮）',
    state: 'deliver_review', round: 9, roundCap: 10, peer: '外部 AI · 6699',
    subcat: '研发交付·后端接口', updatedAt: '刚刚',
    six: {
      goal: '对接外部问答 Agent，打通检索到问答的链路',
      deliverable: '对接联调记录 + A2A 会话留痕',
      acceptance: '端到端问答可用；回答带证据出处',
      importance: 4, dueAt: '2026-07-17（周五）18:00', subcat: '研发交付·后端接口',
    },
    timeline: A2A_QA_TIMELINE },
  { id: 'A2A-2026-0009', taskId: 'T-211', taskTitle: '知识条目批量导入工具（久攻不下）',
    state: 'escalated', round: 10, roundCap: 10, peer: '外部 AI · 6699',
    subcat: '研发交付·导入工具', updatedAt: '20 分钟前',
    six: {
      goal: '产出存量知识批量导入工具（CLI）',
      deliverable: '可运行 CLI 工具 + 测试',
      acceptance: '导入准确率 ≥ 99% / 去重正确 / 测试随交付',
      importance: 4, dueAt: '2026-07-17（周五）18:00', subcat: '研发交付·导入工具',
    },
    timeline: A2A_ESCALATED_TIMELINE,
    alert: { kind: 'escalated', text: '超限升级：往返已达 10/10 轮仍未收口，等待负责人裁处（继续迭代 / 降标验收 / 终止重拆）。' } },
  { id: 'A2A-2026-0005', taskId: 'T-206', taskTitle: '知识库检索接口 OpenAPI 文档',
    state: 'closed', round: 4, roundCap: 10, peer: '外部执行 AI · 数据工程组',
    subcat: '研发交付·接口文档', updatedAt: '昨天',
    six: {
      goal: '产出检索/过滤/分页三组接口的 OpenAPI 文档',
      deliverable: 'OpenAPI 文档 · YAML',
      acceptance: '字段完整 / 示例齐全 / 通过验收 AI 计分',
      importance: 3, dueAt: '已完成', subcat: '研发交付·接口文档',
    },
    timeline: [
      { id: 'c1', type: 'dispatch', party: 'our_agent', countsRound: false, time: '昨 10:00', title: '派发事务结构化包', body: '交付物＝知识库检索接口 OpenAPI 文档。' },
      { id: 'c2', type: 'clarify_a', party: 'our_agent', round: 1, countsRound: true, time: '昨 10:20', title: '澄清答 · 命中一级：事务字段', body: '接口清单与字段约束在交付物规格中直接给出。', gate: { level: 'field', source: 'EV-1 事务字段·接口清单' } },
      { id: 'c3', type: 'deliver', party: 'peer_ai', round: 2, countsRound: true, time: '昨 11:30', title: '成果交付', body: 'OpenAPI 文档终稿。', selfCheck: { grade: '对方自评：合格', note: '自检通过' }, attachments: ['knowledge_api.yaml'] },
      { id: 'c4', type: 'ack', party: 'verify_ai', countsRound: false, time: '昨 12:00', title: '确认回执 · 已收口', body: '验收 AI 计分通过，会话收口。' },
    ] },
  /* 历史留痕样本：所属事务（T-196 周报模板）已不在当前事务池，仅作终止留痕归档保留 */
  { id: 'A2A-2026-0003', taskId: 'T-196', taskTitle: '知识周报模板设计',
    state: 'terminated', round: 3, roundCap: 10, peer: '外部执行 AI · 内容组',
    subcat: '内容创作·模板设计', updatedAt: '前天',
    six: {
      goal: '设计可复用的知识建设周报模板',
      deliverable: '模板 1 套',
      acceptance: '模块齐全 / 可复用',
      importance: 2, dueAt: '已终止', subcat: '内容创作·模板设计',
    },
    timeline: [
      { id: 't1', type: 'dispatch', party: 'our_agent', countsRound: false, time: '前天 09:00', title: '派发事务结构化包', body: '交付物＝知识建设周报模板。' },
      { id: 't2', type: 'progress', party: 'peer_ai', countsRound: false, time: '前天 10:00', title: '进度回报', body: '模板骨架搭建中。' },
      { id: 't3', type: 'terminate', party: 'our_agent', round: 1, countsRound: true, time: '前天 14:00', title: '终止通知 · 负责人终止事务', body: '负责人终止本事务（周报内容并入阶段验收报告，需求撤销）。请回传当前进度与半成品，48h 内限时回报。' },
      { id: 't4', type: 'terminate', party: 'peer_ai', round: 1, countsRound: true, time: '前天 14:20', title: '终止回报 · 回传半成品', body: '确认终止，回传当前模板骨架（完成度约 40%）。', attachments: ['周报模板_半成品.md'] },
      { id: 't5', type: 'ack', party: 'our_agent', countsRound: false, time: '前天 14:21', title: '确认回执 · 终止收口', body: '半成品已归档执行记录，会话终止留痕完成。终止不计分、汇聚剔除。' },
    ] },
  { id: 'A2A-2026-0012', taskId: 'T-212', taskTitle: '高频问答 FAQ 初稿整理',
    state: 'terminated', round: 2, roundCap: 10, peer: '外部执行 AI · 内容组',
    subcat: '内容创作·FAQ', updatedAt: '5 分钟前',
    six: {
      goal: '整理知识库高频问答 FAQ 初稿',
      deliverable: 'FAQ 文档',
      acceptance: '覆盖高频问题 / 答案准确',
      importance: 2, dueAt: '已终止（超时兑底）', subcat: '内容创作·FAQ',
    },
    timeline: [
      { id: 'f1', type: 'dispatch', party: 'our_agent', countsRound: false, time: '10:00', title: '派发事务结构化包', body: '交付物＝高频问答 FAQ 文档。' },
      { id: 'f2', type: 'ack', party: 'peer_ai', countsRound: false, time: '10:01', title: '确认回执 · 已接收', body: '已接收。' },
      { id: 'f3', type: 'terminate', party: 'our_agent', round: 1, countsRound: true, time: '次日 10:05', title: '终止通知 · 无反馈超时兑底', body: '对方超过 48h 无任何进度回报或断点上报。触发超时兑底：发出终止通知并限时回报，逾期强制关单。' },
      { id: 'f4', type: 'terminate', party: 'our_agent', round: 1, countsRound: true, time: '第3日 10:05', title: '兑底关单 · 逾期无回报', body: '限时回报窗口逾期，对方仍无反馈。强制关单，终止留痕完成，无产物回传。' },
    ],
    alert: { kind: 'no_response', text: '无反馈终止：对方超 48h 无回报，超时兑底已强制关单。' } },
];
/* 按 id 查会话；找不到回退主会话 */
const a2aSessionById = (id) => A2A_SESSIONS.find(s => s.id === id) || A2A_SESSIONS[0];

/* ---------- 会话与事务一一绑定（评审统一口径） ----------
   任何事务的「交互记录」都解析到唯一一份会话留痕，三级解析：
     ① task.a2aSessionId 直连 → 结构化 A2A 会话（十类消息 + 闸门证据）
     ② 按 taskId 反查 A2A_SESSIONS → 同上
     ③ 均无 → 用 task.interaction.log（逐轮条目）适配成同构会话，走同一套监看视图
   ⚠后端契约：GET /api/exec-tasks/{id}/interactions 统一返回本结构（人↔AI 与 AI↔AI 合流）。 */

/* 事务状态 → 会话状态映射（适配会话用；overLimit 超限优先） */
const A2A_TASK_STATE_MAP = {
  open: 'running', doing: 'running', run: 'running', waiting: 'running',
  checking: 'deliver_review', blocked: 'blocked', kapian: 'blocked',
  done: 'closed', failed: 'closed', terminated: 'terminated',
};

/* 把 task.interaction.log 适配成会话结构：无结构化 A2A 会话的事务也用同一视图呈现 */
function a2aSessionFromTask(task) {
  const it = task.interaction || { rounds: 0, cap: 10, channels: [], log: [] };
  const log = it.log || [];
  const six = task.six || null;
  return {
    adapted: true,                                    // 标记：由逐轮留痕适配（侧栏统计走通用口径）
    id: null, taskId: task.id, taskTitle: task.title,
    state: it.overLimit ? 'escalated' : (A2A_TASK_STATE_MAP[task.status] || 'running'),
    round: it.rounds || 0, roundCap: it.cap || 10,
    peer: task.byName || null,                        // 承接方（人或 AI）；无则不显示对端行
    six: six ? {
      goal: six.what || six.goal, deliverable: six.deliver, acceptance: six.accept,
      importance: task.importance, dueAt: six.dl,
      // 小类展示名：优先直挂的 subCat，否则由 subCatId 查两级分类字典（pages_claim_data.jsx 全局暴露）
      subcat: task.subCat
        || (task.subCatId && window.tpSubById && (window.tpSubById(task.subCatId) || {}).name)
        || null,
    } : null,
    timeline: log.map((e, i) => ({
      id: 'lg' + i,
      type: e.from === 'human' ? 'human_msg' : 'ai_msg',
      party: e.from === 'human' ? 'owner' : 'peer_ai',
      who: e.who,                                     // 显示名用留痕里的发言者，不套 A2A 角色名
      countsRound: null,                              // 逐轮留痕不区分计轮/不计轮 → 不挂轮次标
      time: e.at, title: null, body: e.text,
    })),
  };
}

/* 统一入口：由事务解析其唯一绑定的会话。直连 id 须同时校验 taskId 确属本事务
   （绑定原则：绝不允许点 A 事务开出 B 事务的记录），不符则落到反查 / 留痕适配。 */
function a2aSessionForTask(task) {
  if (!task) return null;
  const byId = task.a2aSessionId && A2A_SESSIONS.find(s => s.id === task.a2aSessionId && s.taskId === task.id);
  if (byId) return byId;
  const byTask = A2A_SESSIONS.find(s => s.taskId === task.id);
  if (byTask) return byTask;
  return a2aSessionFromTask(task);
}

/* ---------------- 通用小件 ---------------- */

/* 消息类型徽标 */
function A2AMsgBadge({ type }) {
  const m = A2A_MSG_META[type];
  return (
    <span className={`a2a-msgbadge tone-${m.tone}`}>
      <Icon name={m.icon} size={13} />
      {m.label}
    </span>
  );
}

/* 四级补齐闸门阶梯（clarify_a 上可视化命中第几级） */
function A2AGateLadder({ hit }) {
  if (!hit) return null;
  const hitIdx = A2A_GATE_META[hit.level].idx;
  return (
    <div className="a2a-gate">
      <div className="a2a-gate-title">
        <Icon name="git-branch" size={13} color="var(--ai)" />
        四级补齐闸门 · 命中「{A2A_GATE_META[hit.level].label}」
      </div>
      <div className="a2a-gate-rail">
        {A2A_GATE_ORDER.map((lv, i) => {
          const stt = i < hitIdx ? 'miss' : i === hitIdx ? 'hit' : 'unused';
          return (
            <React.Fragment key={lv}>
              <div className={`a2a-gate-node ${stt}`}>
                <span className="a2a-gate-dot">{i + 1}</span>
                <span className="a2a-gate-lab">{A2A_GATE_META[lv].label}</span>
              </div>
              {i < A2A_GATE_ORDER.length - 1 && <span className={`a2a-gate-arrow ${i < hitIdx ? 'miss' : ''}`}>→</span>}
            </React.Fragment>
          );
        })}
      </div>
      <div className="a2a-gate-src"><Icon name="link" size={12} />{hit.source}</div>
    </div>
  );
}

/* 单条时间线消息 */
function A2ATimelineItem({ msg, expanded, onToggle }) {
  const party = A2A_PARTY_META[msg.party];
  const isBlocker = msg.type === 'blocker';
  const isOwner = msg.party === 'owner';
  return (
    <div className={`a2a-turn side-${party.side}${isBlocker ? ' is-blocker' : ''}${isOwner ? ' is-owner' : ''}`}>
      <div className="a2a-turn-avatar" title={party.label}>
        <Icon name={party.icon} size={16} color={party.side === 'right' ? 'var(--blue-primary)' : 'var(--text-500)'} />
      </div>
      <div className="a2a-bubble">
        <div className="a2a-bubble-head">
          <A2AMsgBadge type={msg.type} />
          {/* 显示名：留痕里的真实发言者优先（适配会话），否则用 A2A 角色短名 */}
          <span className="a2a-party">{msg.who || party.short}</span>
          {msg.countsRound && msg.round != null && <Tag mono>第 {msg.round} 轮</Tag>}
          {msg.countsRound === false && <span className="a2a-nocount" title="进度/回执/派发不计入 10 轮口径">不计轮</span>}
          <span className="a2a-time">{msg.time}</span>
        </div>
        {msg.title && <div className="a2a-bubble-title">{msg.title}</div>}
        <div className={`a2a-bubble-body${expanded ? ' open' : ''}`}>{msg.body}</div>

        {msg.gate && expanded && <A2AGateLadder hit={msg.gate} />}

        {msg.selfCheck && expanded && (
          <div className="a2a-selfcheck">
            <Icon name="clipboard-check" size={13} color="var(--success)" />
            <b>{msg.selfCheck.grade}</b>{msg.selfCheck.note && <span> · {msg.selfCheck.note}</span>}
            <span className="a2a-selfcheck-note">（验收主权在我方，此为对方自评，最终以我方验收 AI 计分为准）</span>
          </div>
        )}

        {msg.attachments && msg.attachments.length > 0 && (
          <div className="a2a-attach">
            {msg.attachments.map(a => (
              <span key={a} className="a2a-attach-chip"><Icon name="paperclip" size={12} />{a}</span>
            ))}
          </div>
        )}

        {isBlocker && (
          <div className="a2a-blocker-cta">
            <Icon name="hand" size={14} color="var(--danger)" />
            <span>此断点已升级为人工介入 —— AI 不编造，等负责人处理。</span>
            <Button variant="danger" size="sm" icon="user-round" onClick={() => alert('进入人工介入 · 断点裁处面板')}>人工介入</Button>
          </div>
        )}

        {(msg.gate || msg.selfCheck || msg.body.length > 40) && (
          <button className="a2a-expand" onClick={onToggle}>
            <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={13} />
            {expanded ? '收起' : '展开详情' + (msg.gate ? '（含闸门证据）' : '')}
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------------- 页 1：会话监看视图 ---------------- */

function A2ARoundBar({ round, cap, danger }) {
  const pct = Math.min(100, Math.round((round / cap) * 100));
  return (
    <div className="a2a-roundbar">
      <div className="a2a-roundbar-head">
        <span className="a2a-roundbar-lab">往返轮次（澄清 + 退回合并计）</span>
        <span className={`a2a-roundbar-val${danger ? ' danger' : ''}`}><b>{round}</b> / {cap}</span>
      </div>
      <div className="a2a-roundbar-track">
        <div className={`a2a-roundbar-fill${danger ? ' danger' : pct >= 70 ? ' warn' : ''}`} style={{ width: pct + '%' }} />
      </div>
      <div className="a2a-roundbar-hint">
        {danger ? '已达上限，触发卡点 → 升级人工裁处' : pct >= 70 ? '接近上限，注意空转风险' : '上限 10 轮，超限自动升级人工'}
      </div>
    </div>
  );
}

function A2AInterveneBox({ session }) {
  const [reason, setReason] = React.useState('');
  if (session.state !== 'blocked' && session.state !== 'escalated') return null;
  const isEsc = session.state === 'escalated';
  return (
    <Card className="a2a-intervene" pad>
      <div className="a2a-intervene-head">
        <Icon name={isEsc ? 'triangle-alert' : 'hand'} size={18} color="var(--danger)" />
        <div>
          <div className="t-h3" style={{ color: 'var(--danger)' }}>{isEsc ? '超限升级 · 待负责人裁处' : '断点等人 · 待负责人处理'}</div>
          <div className="t-caption">{session.alert && session.alert.text}</div>
        </div>
      </div>

      {isEsc ? (
        <div className="a2a-choices">
          <button className="a2a-choice" onClick={() => alert('继续迭代：放宽轮次上限，须填理由')}>
            <Icon name="repeat" size={16} color="var(--info)" /><b>继续迭代</b><span>放宽上限，双 AI 再谈</span>
          </button>
          <button className="a2a-choice" onClick={() => alert('降标验收：按现有成果降档计分收口')}>
            <Icon name="trending-down" size={16} color="var(--warning)" /><b>降标验收</b><span>按现有成果降档收口</span>
          </button>
          <button className="a2a-choice danger" onClick={() => alert('终止重拆：终止本会话，事务回拆分')}>
            <Icon name="scissors" size={16} color="var(--danger)" /><b>终止重拆</b><span>终止会话，事务回拆</span>
          </button>
        </div>
      ) : (
        <div className="a2a-answerbox">
          <textarea
            className="a2a-answer-input"
            placeholder="回答对方 AI 的断点问题（如指定核心竞品范围）…此答复将作为「澄清答·人工」注入会话，并沉淀候选规则。"
            value={reason}
            onChange={e => setReason(e.target.value)}
          />
          <div className="a2a-answer-foot">
            <span className="t-micro" style={{ color: 'var(--text-400)' }}>决策必填一句理由 → AI 即时提炼候选规则挂待确认区（D4）</span>
            <Button variant="primary" size="sm" icon="corner-down-left" disabled={!reason.trim()} onClick={() => alert('已注入澄清答，会话恢复进行中')}>注入答复并恢复会话</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function A2AMonitorView({ session }) {
  const danger = session.round >= session.roundCap;
  const initExpanded = () => {
    const s = new Set();
    // 默认展开：断点/交付/含闸门证据的消息；适配留痕条目（human_msg/ai_msg）全文展开，与列表式留痕同口径
    session.timeline.forEach(m => { if (m.type === 'blocker' || m.type === 'deliver' || m.gate || m.type === 'human_msg' || m.type === 'ai_msg') s.add(m.id); });
    return s;
  };
  const [expanded, setExpanded] = React.useState(initExpanded);
  React.useEffect(() => { setExpanded(initExpanded()); window.refreshIcons && refreshIcons(); }, [session.id]);
  const toggle = (id) => setExpanded(prev => {
    const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n;
  });

  const clarifyRounds = session.timeline.filter(m => m.type === 'clarify_q').length;
  const reworkRounds = session.timeline.filter(m => m.type === 'clarify_a' && m.party === 'verify_ai').length;
  const blockerCount = session.timeline.filter(m => m.type === 'blocker').length;
  const multiRoundFlag = session.round >= 4;
  // 适配会话（无结构化 A2A 消息类型）：侧栏统计改走通用口径（人工裁决 / AI 往来条数）
  const isAdapted = !!session.adapted;
  const humanN = session.timeline.filter(m => m.party === 'owner').length;
  const aiN = session.timeline.length - humanN;
  // 四级补齐命中分布：时间线里没有闸门证据就不摆空卡片
  const hasGate = session.timeline.some(m => m.gate);

  return (
    <div className="a2a-monitor">
      {/* 面包屑：会话与事务一一绑定，只标注所属事务（不设会话列表页，无返回链接） */}
      <div className="a2a-crumb">
        <span>执行事务</span>
        <Icon name="chevron-right" size={13} color="var(--text-400)" />
        <Tag mono>{session.taskId}</Tag>
        <span className="a2a-crumb-cur">{session.taskTitle}</span>
      </div>

      {/* 会话头 */}
      <Card className="a2a-header" pad>
        <div className="a2a-header-top">
          <div className="a2a-header-title">
            <Icon name="messages-square" size={20} color="var(--ai)" />
            <div>
              <div className="t-h2">交互记录 · 逐轮留痕</div>
              <div className="a2a-header-ids">
                {session.id && <Tag mono>{session.id}</Tag>}
                {session.peer && (
                  <span className="a2a-peer">
                    <Icon name={isAdapted ? 'user-round' : 'cpu'} size={13} color="var(--text-500)" />
                    {isAdapted ? '承接' : '对端'}：{session.peer}
                  </span>
                )}
              </div>
            </div>
          </div>
          <Pill tone={A2A_STATE_META[session.state].tone}>{A2A_STATE_META[session.state].label}</Pill>
        </div>

        {/* 六要素摘要（有则显；适配会话缺字段逐项跳过） */}
        {session.six && (
        <div className="a2a-six">
          <div className="a2a-six-item"><span className="a2a-six-k">目标</span><span className="a2a-six-v">{session.six.goal}</span></div>
          <div className="a2a-six-item"><span className="a2a-six-k">交付物</span><span className="a2a-six-v">{session.six.deliverable}</span></div>
          <div className="a2a-six-item"><span className="a2a-six-k">验收标准</span><span className="a2a-six-v">{session.six.acceptance}</span></div>
          {session.six.importance != null && <div className="a2a-six-item"><span className="a2a-six-k">重要度</span><span className="a2a-six-v">{'★'.repeat(session.six.importance)}{'☆'.repeat(5 - session.six.importance)}</span></div>}
          {session.six.dueAt && <div className="a2a-six-item"><span className="a2a-six-k">截止</span><span className="a2a-six-v">{session.six.dueAt}</span></div>}
          {session.six.subcat && <div className="a2a-six-item"><span className="a2a-six-k">小类</span><span className="a2a-six-v">{session.six.subcat}</span></div>}
        </div>
        )}

        {/* 轮次进度 */}
        <A2ARoundBar round={session.round} cap={session.roundCap} danger={danger} />
      </Card>

      {/* 告警条：断点 / 超限 / 超时兜底 / 无反馈 */}
      {session.alert && (
        <StatusBar
          tone={session.alert.kind === 'escalated' || session.alert.kind === 'blocked' ? 'danger' : 'warning'}
          icon={session.alert.kind === 'escalated' ? 'triangle-alert' : session.alert.kind === 'blocked' ? 'hand' : 'alarm-clock'}
          title={
            session.alert.kind === 'escalated' ? '10 轮超限升级' :
            session.alert.kind === 'blocked' ? '断点等人' :
            session.alert.kind === 'no_response' ? '无反馈终止（超时兜底）' : '超时兜底'
          }
        >
          {session.alert.text}
        </StatusBar>
      )}

      {/* 人工裁处 / 断点答复 */}
      <A2AInterveneBox session={session} />

      <div className="a2a-body">
        {/* 主列：逐轮时间线 */}
        <div className="a2a-timeline-col">
          <div className="a2a-section-head">
            <Icon name="list" size={15} color="var(--text-500)" />
            <span>对话时间线 · 逐轮全留痕</span>
            <span className="a2a-section-sub">（R2：人↔AI 与 AI↔AI 同一时间线呈现）</span>
          </div>
          <div className="a2a-timeline">
            {session.timeline.length === 0
              ? <EmptyState glyph="inbox" title="暂无逐轮留痕" desc="交互发生后自动入档，人↔AI 与 AI↔AI 同一时间线呈现。" />
              : session.timeline.map(m => (
                  <A2ATimelineItem key={m.id} msg={m} expanded={expanded.has(m.id)} onToggle={() => toggle(m.id)} />
                ))}
          </div>
        </div>

        {/* 侧栏：留痕分析辅助 */}
        <aside className="a2a-aside">
          <Card className="a2a-stats" pad>
            <div className="a2a-aside-head"><Icon name="bar-chart-3" size={15} color="var(--ai)" />留痕分析</div>
            <div className="a2a-stat-grid">
              <div className="a2a-stat"><span className="a2a-stat-v">{session.round}</span><span className="a2a-stat-k">计轮往返</span></div>
              {isAdapted ? (
                /* 适配会话：无澄清/退回结构化口径，改统计留痕条数与人/AI 发言分布 */
                <React.Fragment>
                  <div className="a2a-stat"><span className="a2a-stat-v">{session.timeline.length}</span><span className="a2a-stat-k">留痕条数</span></div>
                  <div className="a2a-stat"><span className="a2a-stat-v">{humanN}</span><span className="a2a-stat-k">人工裁决</span></div>
                  <div className="a2a-stat"><span className="a2a-stat-v">{aiN}</span><span className="a2a-stat-k">AI 往来</span></div>
                </React.Fragment>
              ) : (
                <React.Fragment>
                  <div className="a2a-stat"><span className="a2a-stat-v">{clarifyRounds}</span><span className="a2a-stat-k">澄清轮</span></div>
                  <div className="a2a-stat"><span className="a2a-stat-v">{reworkRounds}</span><span className="a2a-stat-k">验收退回</span></div>
                  <div className="a2a-stat"><span className="a2a-stat-v" style={{ color: blockerCount ? 'var(--danger)' : undefined }}>{blockerCount}</span><span className="a2a-stat-k">断点次数</span></div>
                </React.Fragment>
              )}
            </div>
            {multiRoundFlag && (
              <div className="a2a-flag">
                <Icon name="flag" size={13} color="var(--warning)" />
                <span>多轮标记：本会话往返 ≥4 轮，纳入「为何多轮」分析样本。</span>
              </div>
            )}
            {session.state === 'escalated' && (
              <div className="a2a-flag danger">
                <Icon name="flag" size={13} color="var(--danger)" />
                <span>多轮无果：达上限仍未收口，纳入「为何多轮无果」分析样本。</span>
              </div>
            )}
          </Card>

          {/* 四级补齐命中分布：仅结构化 A2A 会话（有闸门证据）时呈现 */}
          {hasGate && (
          <Card className="a2a-gatecard" pad>
            <div className="a2a-aside-head"><Icon name="git-branch" size={15} color="var(--ai)" />四级补齐命中分布</div>
            {['field', 'predoc', 'memory', 'asset'].map(lv => {
              const n = session.timeline.filter(m => m.gate && m.gate.level === lv).length;
              return (
                <div key={lv} className="a2a-gatestat">
                  <span className="a2a-gatestat-k">{A2A_GATE_META[lv].label}</span>
                  <div className="a2a-gatestat-bar"><div className="a2a-gatestat-fill" style={{ width: (n ? Math.max(18, n * 40) : 0) + '%' }} /></div>
                  <span className="a2a-gatestat-n">{n}</span>
                </div>
              );
            })}
            <div className="a2a-gatestat-foot">命中级别越深，说明事务包信息越不足 —— 供事务拆解质量回溯。</div>
          </Card>
          )}
        </aside>
      </div>
    </div>
  );
}

/* ---------------- 全屏覆盖层外壳 ---------------- */
/* 由任一「交互记录」入口打开（事务池事务卡徽标 / 事务详情抽屉，含项目主页
   「阶段性目标 → 关联事务」路径）：会话与事务一一绑定，a2aSessionId / taskId 命中
   结构化 A2A 会话，否则适配 task.interaction.log，均走同一监看视图——两处入口呈现
   完全一致（评审统一）。不设独立会话列表页：执行卡点在具体事务单据上体现。
   fixed 全屏，遮罩点击 / Esc / 关闭按钮均可退出。 */
function A2AMonitorOverlay({ task, onClose }) {
  React.useEffect(() => { window.refreshIcons && refreshIcons(); });
  React.useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  // 会话解析：与事务一一绑定（直连 / 反查 / 逐轮留痕适配，见 a2aSessionForTask）
  const session = a2aSessionForTask(task);
  if (!session) return null;

  return ReactDOM.createPortal((
    <div className="a2a-overlay" onClick={onClose}>
      <div className="a2a-overlay-panel a2a-root" onClick={e => e.stopPropagation()} role="dialog" aria-label="交互记录">
        <div className="a2a-banner">
          <Icon name="messages-square" size={14} />
          交互记录 · 本事务全部人↔AI 与 AI↔AI 往来 · 全程留痕可回查
          <div className="a2a-banner-nav">
            <button className="a2a-overlay-close" onClick={onClose} aria-label="关闭" title="关闭（Esc）"><Icon name="x" size={16} /></button>
          </div>
        </div>

        <div className="a2a-page">
          <A2AMonitorView session={session} />
        </div>
      </div>
    </div>
  ), document.body);
}

/* 全局暴露：A2AMonitorOverlay 供事务池（pages_claim.jsx）与事务详情抽屉（TpTaskDrawer）打开；
   a2aSessionForTask 供外部预判会话归属；其余为内部组件/数据。 */
Object.assign(window, {
  A2AMonitorOverlay,
  A2A_SESSIONS, a2aSessionById, a2aSessionForTask,
});
