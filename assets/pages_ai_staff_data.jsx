/* ============================================================
   417 · Skill 维护工作台 — mock 数据层（pages_ai_staff_data.jsx）
   ------------------------------------------------------------
   原生移植自方案稿 417-skill-workbench/src/data.ts（剥 TS 类型）。
   语料沿用本仓真实 docs/skills/* 的 Skill 名与环节归类；
   版本/diff/进化日志为原型示意数据。方案稿，非现状、非运行时。

   本文件替换旧「AI 员工 · 能力库」数据层（同名文件）。
   全局名统一 SKW_* 前缀，避免与其它页面（b8 staff / 旧 AI 员工）撞名。
   由 pages_ai_staff.jsx / pages_ai_staff_detail.jsx 经 window 消费。
   ============================================================ */

/* 环节元数据：规划 / 战略 / 执行 / 验收 / 治理。 */
const SKW_STAGE_META = {
  plan:     { label: '规划', icon: 'compass',       color: 'var(--blue-primary)', bg: 'var(--blue-soft, rgba(37,99,235,.10))',  desc: '立项分析、目标链拆解、事务拆解等规划期方法论' },
  strategy: { label: '战略', icon: 'radar',         color: '#7c3aed',             bg: 'rgba(124,58,237,.10)',                    desc: '战略蒸馏、方向图、纪要提炼、每日传导等战略工作台方法论' },
  exec:     { label: '执行', icon: 'list-checks',   color: '#0891b2',             bg: 'rgba(8,145,178,.10)',                     desc: '事务拆解、意图影响识别等执行期方法论' },
  accept:   { label: '验收', icon: 'badge-check',   color: 'var(--success)',      bg: 'var(--success-bg)',                       desc: '周/阶段/中期验收、评级、完成回写等验收链方法论' },
  govern:   { label: '治理', icon: 'shield-check',  color: '#d97706',             bg: 'rgba(217,119,6,.10)',                     desc: '对抗性审核、遗漏补齐、发布校验等治理与审核方法论' },
};

const SKW_STAGE_ORDER = ['plan', 'strategy', 'exec', 'accept', 'govern'];

const SKW_STATUS_META = {
  published: { label: '已发布', tone: 'success' },
  draft:     { label: '草稿',   tone: 'warning' },
  retired:   { label: '停用',   tone: 'neutral' },
};

const SKW_SOURCE_META = {
  seed:         { label: '种子导入',   icon: 'download',   cls: 'seed' },
  ai_confirmed: { label: '人确认发布', icon: 'sparkles',   cls: 'ai' },
  rollback:     { label: '回滚',       icon: 'rotate-ccw', cls: 'rollback' },
};

/* —— 真实 SKILL.md 语料片段（截取），用于「文件内容查看」的渲染样式 —— */
const SKW_WAR_BODY = `---
name: weekly-acceptance-report
description: 周度验收进度报告方法论。把本周已收口事务的完成证据，换算为各阶段结项目标本周新增推进多少，形成客观进度数据报告。本技能只计算原始进度、回写阶段目标完成度、透传证据；不评级、不扣分、不写达标结论。
---

# 周度验收进度报告方法论

## 平台上线规则

本节点只产出本周事务执行对阶段目标的原始进度数据，是周度评级的数据输入，不是评级节点。

- 只输出 raw_progress、证据、缺口、来源链和阶段目标新累计完成度；评级、扣分、红线全部交给 acceptance-grading。
- 与 task-completion-writeback 联调：证据链断裂时不得虚算进度，只写证据缺口。
- 一条事务只能计入一个阶段目标；重复贡献透传给评级节点统一扣一次。

周度验收进度报告回答一个问题：

> 本周已完成的事务，客观上让哪些阶段结项目标推进了多少？`;

const SKW_WAR_BODY_V3 = SKW_WAR_BODY.replace(
  '一条事务只能计入一个阶段目标；重复贡献透传给评级节点统一扣一次。',
  '一条事务只能计入一个阶段目标；重复贡献透传给评级节点统一扣一次。\n- 证据不足或来源链断裂的事务，进度记 0 并显式标注「证据缺口」，不得按经验估算。',
);

const SKW_WAR_OUTPUT = `# 输出字段约定

字段显式命名，防止被误认为最终裁决：

- raw_project_weekly_increment_pct：本周项目原始新增进度
- raw_stage_goal_progress：阶段目标新累计完成度
- raw_task_fact_table：事务事实表（逐条证据）

评级、奖惩结论一律不在本节点产出。`;

const SKW_SKILLS = [
  {
    id: 'sk-war', name: '周度验收进度报告', slug: 'weekly-acceptance-report',
    stage: 'accept', status: 'published', curVer: 'v3',
    desc: '把本周收口事务完成证据换算为阶段目标本周新增进度，只算原始进度、不评级。',
    evolvedAt: '2026-07-01', calls30: 1284,
    versions: [
      {
        ver: 'v3', at: '2026-07-01 14:22', by: '林浩（管理层）', source: 'ai_confirmed', current: true,
        note: '补齐「证据不足即记 0 并标注缺口」的硬约束，堵住 AI 按经验估算虚报进度的口子。',
        files: [
          { path: 'SKILL.md', body: SKW_WAR_BODY_V3 },
          { path: 'output-fields.md', body: SKW_WAR_OUTPUT },
        ],
      },
      {
        ver: 'v2', at: '2026-06-20 09:10', by: '林浩（管理层）', source: 'ai_confirmed',
        note: '拆出 output-fields.md，明确三个输出字段的显式命名，避免下游误读为最终进度裁决。',
        files: [
          { path: 'SKILL.md', body: SKW_WAR_BODY },
          { path: 'output-fields.md', body: SKW_WAR_OUTPUT },
        ],
      },
      {
        ver: 'v1', at: '2026-06-08 00:00', by: '系统（种子导入）', source: 'seed',
        note: '从 docs/skills/weekly-acceptance-report/SKILL.md 首次导入为 v1。',
        files: [{ path: 'SKILL.md', body: SKW_WAR_BODY }],
      },
    ],
  },
  {
    id: 'sk-grade', name: '验收评级', slug: 'acceptance-grading',
    stage: 'accept', status: 'published', curVer: 'v2',
    desc: '基于原始进度与红线，产出六档 S~C 评级与奖惩结论；周期固定一自然月。',
    evolvedAt: '2026-06-28', calls30: 942,
    versions: [
      { ver: 'v2', at: '2026-06-28 16:40', by: '林浩（管理层）', source: 'ai_confirmed', current: true,
        note: '红线命中一律封顶 B，删除激进/勇气整套加分项，评分口径与前端 acceptance.ts 逐字对齐。',
        files: [{ path: 'SKILL.md', body: '# 验收评级方法论\n\n本节点消费 raw_progress，产出六档 S~C 评级。\n\n- 红线命中一律封顶 B。\n- Base = 天数 / 7，单公式。\n- 不引入激进/勇气加分。' }] },
      { ver: 'v1', at: '2026-06-08 00:00', by: '系统（种子导入）', source: 'seed',
        note: '从 docs/skills/acceptance-grading/SKILL.md 首次导入为 v1。',
        files: [{ path: 'SKILL.md', body: '# 验收评级方法论\n\n本节点消费 raw_progress，产出六档 S~C 评级。' }] },
    ],
  },
  {
    id: 'sk-intent', name: '意图影响识别', slug: 'intent-impact-analysis',
    stage: 'exec', status: 'published', curVer: 'v4',
    desc: '识别一条录入意图对项目集/项目/目标链的六类影响，取 RAG 证据挂钩后驱动子图。',
    evolvedAt: '2026-06-29', calls30: 2117,
    versions: [
      { ver: 'v4', at: '2026-06-29 11:05', by: '徐工（授权成员）', source: 'ai_confirmed', current: true,
        note: '把「证据不可用」明确转人审而非静默降级，避免六类影响在无证据时被误判。',
        files: [{ path: 'SKILL.md', body: '# 意图影响识别方法论\n\n识别六类影响：新建项目 / 更新计划 / 无影响 / 需人审 …\n\n- 证据不可用 → 转人审，不静默降级。\n- 每类影响须挂 RAG 证据 EV-N。' }] },
      { ver: 'v3', at: '2026-06-15 10:00', by: '徐工（授权成员）', source: 'ai_confirmed',
        note: '补五维度并行检索的证据引用格式 EV-N。',
        files: [{ path: 'SKILL.md', body: '# 意图影响识别方法论\n\n识别六类影响。\n\n- 每类影响须挂 RAG 证据 EV-N。' }] },
      { ver: 'v2', at: '2026-06-10 10:00', by: '徐工（授权成员）', source: 'ai_confirmed',
        note: '扩充影响分类为六类。',
        files: [{ path: 'SKILL.md', body: '# 意图影响识别方法论\n\n识别六类影响。' }] },
      { ver: 'v1', at: '2026-06-08 00:00', by: '系统（种子导入）', source: 'seed',
        note: '从 docs/skills/intent-impact-analysis/SKILL.md 首次导入为 v1。',
        files: [{ path: 'SKILL.md', body: '# 意图影响识别方法论\n\n识别一条录入意图的影响。' }] },
    ],
  },
  {
    id: 'sk-charter', name: '立项申请表编写', slug: 'project-initiation-charter',
    stage: 'plan', status: 'published', curVer: 'v2',
    desc: '将立项分析结论落成结构化申请表：目标用户、核心价值、理想化状态、中短期目标。',
    evolvedAt: '2026-06-22', calls30: 356,
    versions: [
      { ver: 'v2', at: '2026-06-22 15:30', by: '林浩（管理层）', source: 'ai_confirmed', current: true,
        note: '申请表字段与立项分析产物一一对齐，去掉冗余的「月度计划」字段。',
        files: [{ path: 'SKILL.md', body: '# 立项申请表编写方法论\n\n字段：目标用户 / 核心价值 / 理想化状态 / 中短期目标。' }] },
      { ver: 'v1', at: '2026-06-08 00:00', by: '系统（种子导入）', source: 'seed',
        note: '从 docs/skills/project-initiation-charter/SKILL.md 首次导入为 v1。',
        files: [{ path: 'SKILL.md', body: '# 立项申请表编写方法论\n\n字段：目标用户 / 核心价值 / 理想化状态 / 中短期目标 / 月度计划。' }] },
    ],
  },
  {
    id: 'sk-breakdown', name: '目标事务拆解', slug: 'weekly-task-breakdown',
    stage: 'plan', status: 'published', curVer: 'v1',
    desc: '把阶段目标拆成可认领、可验收的事务，每条带事务说明书与验收标准。',
    evolvedAt: '2026-06-08', calls30: 803,
    versions: [
      { ver: 'v1', at: '2026-06-08 00:00', by: '系统（种子导入）', source: 'seed', current: true,
        note: '从 docs/skills/weekly-task-breakdown/SKILL.md 首次导入为 v1。',
        files: [{ path: 'SKILL.md', body: '# 目标事务拆解方法论\n\n每条事务带说明书：背景 / 目标 / 交付物 / 验收标准 / 截止 / 依赖。' }] },
    ],
  },
  {
    id: 'sk-distill', name: '会议纪要提炼', slug: 'strategy-minute-distill',
    stage: 'strategy', status: 'published', curVer: 'v2',
    desc: '从会议纪要提炼战略事实、决策与待办，喂入战略工作台的方向图。',
    evolvedAt: '2026-06-26', calls30: 421,
    versions: [
      { ver: 'v2', at: '2026-06-26 18:00', by: '徐工（授权成员）', source: 'rollback', current: true,
        note: '回滚到 v1（v2 试验版把决策与事实混提，下游方向图去重失效，秒级切回）。',
        files: [{ path: 'SKILL.md', body: '# 会议纪要提炼方法论\n\n分层提炼：战略事实 / 决策 / 待办，三类严格分开。' }] },
      { ver: 'v1', at: '2026-06-08 00:00', by: '系统（种子导入）', source: 'seed',
        note: '从 docs/skills/strategy-minute-distill/SKILL.md 首次导入为 v1。',
        files: [{ path: 'SKILL.md', body: '# 会议纪要提炼方法论\n\n分层提炼：战略事实 / 决策 / 待办，三类严格分开。' }] },
    ],
  },
  {
    id: 'sk-dirmap', name: '战略方向图', slug: 'strategy-direction-map',
    stage: 'strategy', status: 'draft', curVer: 'v1',
    desc: '把战略事实聚合成方向图节点与关系，供每日传导比对。',
    evolvedAt: '2026-07-02', calls30: 0,
    versions: [
      { ver: 'v1', at: '2026-07-02 09:30', by: '徐工（授权成员）', source: 'ai_confirmed', current: true,
        note: '草稿：新增方向图节点的置信度字段（尚未发布，处草稿态，运行时未启用）。',
        files: [{ path: 'SKILL.md', body: '# 战略方向图方法论（草稿）\n\n节点：方向 / 举措 / 指标，含置信度字段（草稿）。' }] },
    ],
  },
  {
    id: 'sk-adv-review', name: '对抗性审核', slug: 'stage-goal-review',
    stage: 'govern', status: 'published', curVer: 'v2',
    desc: '对阶段目标拆解做默认严格的对抗式审核，往返≤3 轮，第 3 轮卡点。',
    evolvedAt: '2026-06-18', calls30: 289,
    versions: [
      { ver: 'v2', at: '2026-06-18 20:15', by: '林浩（管理层）', source: 'ai_confirmed', current: true,
        note: '审核轮次上限从 5 收紧到 3，第 3 轮未过即卡点，防止无限往返。',
        files: [{ path: 'SKILL.md', body: '# 阶段目标对抗性审核方法论\n\n默认严格对抗，往返≤3 轮，第 3 轮卡点。' }] },
      { ver: 'v1', at: '2026-06-08 00:00', by: '系统（种子导入）', source: 'seed',
        note: '从 docs/skills/stage-goal-review/SKILL.md 首次导入为 v1。',
        files: [{ path: 'SKILL.md', body: '# 阶段目标对抗性审核方法论\n\n默认严格对抗，往返≤5 轮。' }] },
    ],
  },
  {
    id: 'sk-omit', name: '战略遗漏补齐', slug: 'strategy-omission-supplement',
    stage: 'govern', status: 'retired', curVer: 'v1',
    desc: '（已停用）曾用于补齐战略文档缺口，能力已并入方向图校验，运行时不再调用。',
    evolvedAt: '2026-06-24', calls30: 0,
    versions: [
      { ver: 'v1', at: '2026-06-08 00:00', by: '系统（种子导入）', source: 'seed', current: true,
        note: '从 docs/skills/strategy-omission-supplement/SKILL.md 首次导入为 v1；2026-06-24 停用。',
        files: [{ path: 'SKILL.md', body: '# 战略遗漏补齐方法论（已停用）\n\n能力已并入方向图校验节点。' }] },
    ],
  },
];

/* —— AI 生成新版的预置示意（用于 diff 预览流）：对「周度验收进度报告」加一条约束 —— */
const SKW_AI_DRAFT_DEMO = {
  skillId: 'sk-war',
  ver: 'v4',
  note: 'AI 依据修改意图，在「输出字段约定」中新增一条：raw_task_fact_table 必须逐条附证据链接，无链接的事务不得计入进度。',
  targetFile: 'output-fields.md',
  before: SKW_WAR_OUTPUT,
  after: SKW_WAR_OUTPUT + '\n\n## 证据链接强约束（新增）\n\nraw_task_fact_table 每一行必须附可点击的证据链接；无证据链接的事务一律不计入 raw_progress，并在缺口清单中列明。',
};

/* 深拷贝一份可变 mock，供发布/回滚原型改动当前版指针（不污染源数据）。 */
function skwCloneSkills() {
  return JSON.parse(JSON.stringify(SKW_SKILLS));
}

Object.assign(window, {
  SKW_STAGE_META, SKW_STAGE_ORDER, SKW_STATUS_META, SKW_SOURCE_META,
  SKW_SKILLS, SKW_AI_DRAFT_DEMO, skwCloneSkills,
});
