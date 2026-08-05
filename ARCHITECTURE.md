# AI 原生项目管理平台 · 架构总览（开发交接文档）

> ⚠️ **仓库定位声明（2026-08-05 导入时添加）**：本文档是 Claude Design 工作台侧的原型工程说明**快照**，只描述 `prototype/` 目录内高保真原型的技术形态与文件约定；**不是**产品逻辑、API、数据模型或权限规则的真相源（真相源见 `prototype/CLAUDE.md` 的口径：实际 React/FastAPI 实现与有效 ADR 优先）。已知与当前实现的出入：第 3 节目标链路中的「周计划(week)」层已在实现中移除（`HOME_WEEK`/`WEEKS_OF` 不存在）；8.3 的「规则治理」独立页已下线并入经验资产库（`rules` 路由是别名，`pages_b8_rules.jsx` 仅存档不加载）；第 8 节部分文件名与实际不符（如 `pages_b8_staff.jsx`→`pages_ai_staff*.jsx`、`pages_b9_costboard.jsx`→`pages_b10_costboard.tsx`、`pages_b9_perm.jsx`→`pages_perm.tsx`）；本次导入新增的个人工作台（`pages_me.jsx`）与需求漏斗（`pages_funnel*.jsx`）尚未收录进本文档。

> 本文档面向接手该高保真原型的开发同学。先读这份总览理解整体架构与约定，再看各 `.jsx` 文件里的中文注释了解具体功能与实现逻辑。

---

## 1. 技术形态与运行方式

- **单页 React 原型**，无构建步骤：浏览器内用 Babel Standalone 即时编译 `<script type="text/babel">`。
- React / ReactDOM / Babel 均为**固定版本 + 完整性校验**的 CDN 引入（见 `AI 原生项目管理平台.html` 顶部）。
- 图标使用 **lucide**（UMD 全局 `window.lucide`）。
- **没有真正的 URL 路由**：所有「页面跳转」= 修改 React 状态。整个应用是一棵从 `App`（`assets/app.jsx`）向下渲染的组件树。
- **没有打包器 / 模块系统**：各 `.jsx` 文件在各自的 Babel 作用域内编译，**靠 `window` 共享**组件与数据 —— 每个文件末尾用 `Object.assign(window, {...})` 导出，其它文件直接按名字引用。

> ⚠️ 因为靠 `window` 共享，**全局命名不能冲突**；新增组件请遵循现有命名前缀（见第 6 节）。HTML 里的 `<script>` 顺序即加载顺序，被依赖的文件必须排在前面（数据层先于使用它的页面）。

---

## 2. 三个层级（mode）与导航

应用分三个互相独立的「整体」，由 `App` 的 `mode` 状态切换（见 `assets/app.jsx`）：

| mode | 含义 | 外壳 | 入口 |
|---|---|---|---|
| `portal` | 总入口官网（落地页） | 无侧边栏，全屏 | `Portal`（`pages_portal.jsx`） |
| `workbench` | 管理工作台（组合级全局视图） | 顶栏 + 侧边导航 `NAV_PORTFOLIO` | 从 portal 点「管理工作台」 |
| `project` | 项目专属工作区（进入单个项目后） | 顶栏 + 侧边导航 `NAV_PROJECT` | 搜索/列表/看板里点某个项目 |

- 路由前缀 **`p-`** 开头 = 项目内页面（见 `app.jsx` 的 `PROJECT_ROUTES`）。
- 三层切换方法：`goPortal()` / `goWorkbench()` / `enterProject(p)`（均在 `App` 内）。
- **全局跳转钩子**：`App` 把 `crumbNavigate` 挂到 `window.__crumbNav`，让不持有 `onNavigate` props 的深层组件（如面包屑、顶栏算力按钮）也能发起跳转。

### 路由分发表
`app.jsx` 里一长串 `if/else` 把 `route` 状态映射到页面组件，并传入 props。**想知道某个 route id 对应哪个组件、传了什么，直接看这里。**

---

## 3. 文件分层

### 3.1 基础层（被全站复用）
| 文件 | 职责 |
|---|---|
| `assets/components.jsx` | UI 原语库：`Icon` `Button` `Tag` `Pill` `Card` `CountUp` `Ring` `Sparkline` `StatusBar` `EmptyState` `Skel` `Drawer` `Toast`。改这里影响全站。 |
| `assets/doc_kit.jsx` | 「详情大表 / 文档」拼装套件：`DocDoc` `DocSec` `DocMeta` `DocChain` `DocVerdict` `DocStats` 等。立项书、验收报告、留痕详情都用它拼。纯展示、无状态。 |
| `assets/shell.jsx` | 外壳：`TopBar` 顶栏 / `Sidebar` 两级导航 / `Breadcrumb` 面包屑 / `CommandPalette`（⌘K）/ `AIWorkflow`（AI 弹层）。含导航数据 `NAV_PORTFOLIO` `NAV_PROJECT`。 |
| `assets/app.jsx` | 根组件 + 路由总控 + 全局状态（mode/route/AI 状态/⌘K）。 |

### 3.2 数据层（纯 mock 数据，无 UI）
> ⚠️ 这些都是写死的演示数据，**真实开发需替换为后端接口**。

| 文件 | 提供的数据 |
|---|---|
| `pages_home_board_data.jsx` | 项目集→母→子项目树（`OB_PROJECTS`）+ 派生工具 |
| `pages_home_data.jsx` | 项目主页五层目标体系（`HOME_IDEAL/MID/PHASE/WEEK`）+ 版本工具 |
| `pages_b8_staff_data.jsx` | AI 员工花名册 `STAFF` + 技能库 + `enrichSkill` 兜底 |
| `pages_rules_data.jsx` | 规则治理数据：`RULES` + 三种作用方式 `RULE_MODE`（必须人来批/不合规就拦/AI 须遵照）+ `RULE_SCOPE`/`RULE_SOURCE` + 选择器（`pendingRules`/`ratifiedCount`/`rulesByMode`/`rulesForSkill` 反查） |
| `pages_trace_data.jsx` | 留痕账本数据：`TRACE_EVENTS`（append-only）+ `TRACE_TYPES`/`TRACE_RISK`/`TRACE_FILTERS`/`TRACE_EXTRA` + `filterTrace`/`traceStats` |
| `pages_funnel_data.jsx` | **需求漏斗池（项目内）**：需求台账 `RF_REQS`（每条带 `projectId`）+ 阶段状态机 `RF_STAGES`/`RF_TRANSITIONS`（`qualifying` 定性中 → `inbox` → … ｜ `closed` 未受理）+ **定性四步** `RF_QUALIFY_STEPS`（听懂/查重/找归属/出结论）+ 定性对话 `RfQaTurn`/`rfTurns`/`rfAnswerClarify`（多轮，AI ⇄ 提出人）+ AI 自己收口 `rfCloseOut`/`rfReopen` + 四条边界判据 `RF_BOUNDARY` + 承接影响单 `RF_GOAL_OP`/`RF_TASK_OP` + 选择器 `rfForProject`/`rfMine`/`rfQualifying`。**没有任何跨项目待办队列** |
| `pages_funnel_mine.jsx` | **我的需求**（提出人视角抽屉，挂顶栏头像）：分组 `MY_GROUPS`（AI 在等你 / AI 正在定性 / 已进入项目 / 未受理）+ `myGroupOf` + 两级视图（列表 ⇄ 定性对话）。定性期的需求只活在这里 —— 它归提出人，不归任何管理者 |
| `pages_projects.jsx` | 全平台项目 `PROJECTS` / `PORTFOLIOS` / `HEALTH`（也被 portal 复用） |

### 3.3 页面层
按业务「批次」组织（文件名 `pages_bN_*`）。每个页面文件末尾导出页面组件到 `window`，供 `app.jsx` 路由引用。详见第 5 节业务地图。

---

## 4. 目标体系 + 两类项目（贯穿全站的核心模型）

这是整个产品的主线，多处复用、务必理解。**先分清两类项目，再看目标体系如何在两类项目上各取所需：**

### 4.1 两类项目（项目分解树 = 母 → 子，两层封顶）

| | 规划型 · 母项目（`parent_planning`） | 执行型 · 子项目（`child_execution`） |
|---|---|---|
| 目标结构 | **只有四件**：理想化状态 / 目标用户 / 核心价值 / **中短期目标**（截断于此） | **完整五层**（见 4.2） |
| 版本概念 | **无版本**。规划周期 6–12 个月，期间不做版本更替，**只复盘 + 进度推进**，在推进中趋近理想化状态 | **有版本**（季度→月→周三级） |
| 工作台 | `ProjectHome` 带 `isMother`：三根基 + 中短期（`MotherMidModule`，无版本选择器）+ 子项目承载（`MotherChildrenModule`） | `ProjectHome` 子版面：完整五层模块 + `UpAlignmentPanel` 向上对齐母项目五问 |
| 进度 | 自身不直接执行，进度由子项目逐级**上卷**（`ds10RollupProg`） | 自身执行进度 |

> ⚠ **取消二级子项目**：中短期目标拆得再细也只产生「执行型子项目」，不再有第三层项目；阶段/周/事务下沉子项目**内部**的目标树，不再升为独立项目。`OB_KIND_LABEL` 只输出「母 / 子」。

### 4.2 五层目标体系（仅执行型子项目走全程）

```
理想化状态(ideal) → 中短期目标(mid) → 阶段结项目标(phase) → 周计划(week) → 执行事务(task)
```

- 上下层通过 `up`（承接上级）/ `down`（拆解下级）字段互相引用 id。
- **版本维度（仅执行型）**：中短期按季度大版本（v1.0/2.0/3.0）→ 按月拆阶段小版本（1.1/1.2）→ 阶段下按周拆。三级版本联动查询见 `pages_home_data.jsx` 的 `MONTHS_OF / MONTH_OF / WEEKS_OF`。**母项目的中短期目标不参与版本维度。**
- 状态五态全站统一：`编写中 / 执行中 / 卡点 / 已验收`（外加目标树的「已展示」），色彩映射在 `HOME_STATUS` / `NODE_STATUS`。

### 4.3 中短期目标 → 子项目 的规划链路 + 联动复盘（DS-11）

数据层 `pages_ds11_planning_data.jsx`，UI 在母工作台 `MotherMidModule` 的行内动作（`pages_home_modules.jsx`），抽屉组件 `PlanningDrawer` / `ReviewDrawer`（`pages_ds09.jsx`，挂 window）：

- **规划链路**（中短期目标 → 子项目，待分派目标走此路）：一条中短期目标 → 备选池（5–10 候选）→ **前置分析**（五维：战略契合/方向明确/可达成/项目可行/资源就绪）→ **阈值门槛**（综合分 ≥ 80）→ **组织驱动闸**（达标也未必立刻触发：驱动力弱/资源不就绪则先呈现规划供战略会议判断）→ 立项。
- **联动复盘**（已承载子项目的中短期目标）：子项目进度反馈 → 回灌中短期目标复盘/进度更新 → **同步触发**对理想化状态 / 目标用户 / 核心价值三根基的复盘。

---

## 5. 业务地图（批次 → 文件 → 做什么）

| 批次 | 路由 | 文件 | 功能 |
|---|---|---|---|
| 总入口 | `portal` | `pages_portal.jsx` | 模糊搜索进项目 / 进工作台。键盘上下选 + Enter。 |
| 首页 | `home` | `pages.jsx` + `pages_home_board(_data).jsx` | 项目总览看板 + 项目集思维导图（递归 `MMNode`）。 |
| 1.1 介入 | `awaiting` | `pages_bx_awaiting.jsx` | **介入工作台（组合级 · awaiting 待人处理队列）**：「介入工作台」与「待人处理队列」的融合体——跨三类 interrupt 闸门 / 三张图汇聚后端 SSE `awaiting-human` 暂停信号。每条事项同载运行层（run/thread/graph/gate_kind/prompt_payload + 暂停→恢复状态机）与决策层（边界原因 / AI 已做 / 影响面 / AI 建议 / 规则沉淀）。点选 → 抽屉处置档案 + 裁定 + 经 `POST /resume` 回灌图（`awaiting→resuming→running`）。三类闸门：`project_lt80`→`charter` / `review_kapian`→`p-kapian` / `board_decide`→`opinion`。**已覆盖删除旧组合级 `intervene`（pages_intervene.jsx）。** |
| 需求 | `p-funnel` | `pages_funnel.jsx` + `pages_funnel_data.jsx` + `pages_funnel_submit.jsx` | **需求漏斗池（只属于母项目）**。承接需求是**规划动作**：判该不该做 → 排优先级 → 定承接哪条目标 → 拆成事务 → **派发给哪个子项目执行**（`RfPlan.execChild`）。子项目是执行型的，它接的是事务不是需求，因此**子工作台侧栏没有这一项**，旧链接进来也落到所属母项目的池。两种视图：列表（按优先级）/ 泳道（按阶段）。定性中的意图**不在本页**，只在提出人的「我的需求」里。 |
| 我的需求 | 抽屉（`window.__openMyReqs`，非路由） | `pages_funnel_mine.jsx` | **提出人视角**。入口只有顶栏头像菜单与消息「去回答」。AI 判不动时**直接反问提出人**（一次一个问题，最多 `RF_QUALIFY_MAX_ROUNDS` 轮）；问不到人 / 问了没人回，AI 自己收口判「未受理」并写清理由，提出人补一句即可重开。**没有「待落点需求」这类等人来看的队列，也没有「人工指定落点」按钮。** |
| 1.2 | `projects` | `pages_projects.jsx` | 全部项目列表（表格/卡片 + 多维筛选排序）。 |
| 2.1 | `strategy` | `pages_b2_strategy.jsx` | 战略意图识别 + 备选池。**含全站复用的「异步反馈对话」状态机**（意图识别→方案→执行）。 |
| 2.1b | `mgr-intent` | `pages_b2_intent.jsx` | 管理者意图录入（compose→analyzing→result 状态机 + 新领域冷启动）。 |
| 2.3 | `charter` | `pages_b2_charter.jsx` | 自动立项（立项书 `CHARTER_DOCS`）。**大额成本审批：本期不设**（付款在外部财务系统执行），无对应页面/路由；全系统人审 interrupt 恒为 3 处（立项<80 / 审核第3轮卡点 / 意见池拍板）。 |
| 3.1 | `p-home` | `pages_b3_home.jsx` + `pages_home_modules.jsx` | 项目主页：六大模块 + 实时目标看板 + 统一详情抽屉 `GoalDetail`。 |
| 3.2 | `p-tree` | `pages_b3_tree.jsx` | 目标树思维导图（DOM 实测连线 + 拖拽平移）。导出 `GOAL_TREE/NODE_*`。 |
| 3 项目级 | `p-intervene` | `pages_b3_intervene.jsx` | 项目级介入工作台（与组合级同构，四类边界 `PIV_BK`）。 |
| 4.1/4.2 | `p-review` / `p-kapian` | `pages_b4.jsx` / `pages_b4_kapian.jsx` | **逐环审核往返（DS-04 canon）**：三段步进（编写→审核→展示，显 display_state）+ 左侧被审稿件（带行号、issue location 锚定高亮）+ 中部往返时间线（≤3 轮，两态判决 pass/fail，issue 三件套 = 三色严重度 + location 锚链 + fix_direction + 起草方修订回应）+ 右侧 6 维判决面板（只判决不改稿，通过 passNote 放行 / 驳回）。状态机 `rvReduce`：drafting→reviewing→(pass)shown ｜ (fail&round<3)回 drafting ｜ (fail&round=3)kapian 升级（仅信号，处置跳 p-kapian）。入口=目标树节点 `GoalDetail` 抽屉「进入逐环审核」（事务不审）。`pages_b4.jsx` 同时为 p-kapian 提供其复用的 `buildRecord/RoundItem/SEV`。 |
| 5.1/5.2/5.3 | `p-task` | `pages_b5_board/detail/dispatch.jsx` | 事务看板（拖拽改状态）+ 事务详情（六要素）+ 6699.com 派发。 |
| 6 | `p-accept` | `pages_b6_accept/progress/review.jsx` | 验收与闭环：逐级验收报告 + 进度推进度 + 验收复盘（三视图）。 |
| 风险 | `p-risk` | `pages_b_risk.jsx` | 项目风险登记册。 |
| 7 | `closure` | `pages_b7_review.jsx` + `pages_b7_force.jsx` | 结项审批（正常 / 强制结项双重确认）。 |
| 7.3 | `knowledge` | `pages_b7_knowledge.jsx` | 知识库：结项经验 + 管理决策经验（隐性→显性 + RAG 赋能）。 |
| 8.1 | `ai-staff` | `pages_b8_staff.jsx` + `pages_b8_skill.jsx` | AI 员工管理：花名册→档案→技能详情（含版本/回滚/进化日志）。 |
| 8.2 | `align` | `pages_b8_align.jsx` | 价值观对齐（人给方向→AI 内化）。 |
| 8.3 | `rules` | `pages_b8_rules.jsx` + `pages_rules_data.jsx` | **规则治理**（拆页后）：规则 = AI 自治的硬约束、是技能的**上位**（技能可自进化、但须踩在规则之上）。管理层在此**只确认/驳回规则变更**（待确认收件箱）+ 逐条溯源规则库。每条规则显式三维：**作用方式**（`gate_human` 必须人来批→interrupt 人审闸门／`block_auto` 不合规就拦→条件边校验／`soft` AI 须遵照→prompt 注入）· **作用对象**（闸门 + 受约束技能，技能侧只引用不复制正文，靠 `rulesForSkill` 反查）· **作用范围**（global/portfolio/project）。`gate_human` 类与「介入工作台/结项审批」打通。 |
| 8.3b | `trace` | `pages_trace.jsx` + `pages_trace_data.jsx` | **留痕**（从规则与留痕拆出）：全站 append-only 账本、唯一事实来源。无触发、无决策，纯主动追溯——筛选/检索/决策链回溯/跳关联实体。 |
| 9.1/9.2 | `cost-board` / `p-cost` | `pages_b9_costboard/projcost.jsx` | 算力总看板 / 项目费用看板。 |
| 9 观测 | （内嵌 cost-board tab） | `pages_b9_observ.jsx` | 全链路追踪 + 调用明细。 |
| 9.3 | `perm` | `pages_b9_perm.jsx` | RBAC 权限（角色=模板，成员继承）。 |
| 规范 | `design-system` | `designsystem.jsx` | 设计系统样板页。 |

---

## 6. 反复出现的交互范式（看懂一个，看懂一片）

1. **异步反馈对话**（最核心）：`FeedbackEntry` / `ActionReviewDialog`（`pages_b2_strategy.jsx`）。
   状态机：打开抽屉 → AI 引导语 → 用户输入 → `detectIntent` 识别意图 → `buildPlan` 生成方案 → 确认执行 / 往复迭代。多个页面通过 `context` 复用。
2. **列表 → 抽屉详情**：列表项点击设 `active` 状态，`<Drawer open={!!active}>` 弹出。详情体常用 `doc_kit` 拼装。
3. **二步确认动作**：需要理由的处置（驳回/确认）先点一次进入 `pending`/`armed` 态、填理由后再点确认才 commit。见各 `*DisposalActions`。
4. **加载态**：组件挂载后 `setTimeout` 模拟请求延迟，期间渲染 `<Skel>` 骨架。**真实开发替换为请求 loading。**
5. **`onNavigate(routeId, payload?)`**：页面间跳转的统一入口，由 `app.jsx` 的 `navigate` 注入；`payload.nodeId` 用于跨页定位具体节点。
6. **实时事件脉冲**：部分页面加载几秒后从顶部「滑入」一条新事项（演示实时性），如介入工作台的 `AW_NEW`、项目级介入的 `PIV_NEW`。
7. **项目内闭环 + 定性前置态**：`rfForProject(list, pid)`（`pages_funnel_data.jsx`）是项目内视图的唯一入口。需求属于**具体项目**，不存在跨项目总池。唯一的项目外阶段是 `qualifying`（定性中）—— 它**归提出人**，不属于任何项目、也不进任何管理队列，只出现在提出人的「我的需求」抽屉与消息里。AI 判不动就直接反问提出人；问不到人或提出人不回，AI 自己收口判 `closed`（未受理）并写清理由。**系统里没有任何「等人来处理」的需求队列。**
8. **人机协作 = AI 先跑，人事后可改判**（`RF_OVERRIDE_TARGETS` / `rfOverride` / `rfUndoOverride`，`pages_funnel_data.jsx`）：默认路径是 AI 自己推进到底，系统里**没有任何等人审批的闸门**；但 AI 的每一个结论都可被**异步改判**（含「不做 / 已并入 / 未受理」等终态）。四条约束：不阻塞、可回溯（原判留档、可撤回）、有依据（理由必填且回灌给 AI）、不接管（改完仍由 AI 从新起点推进）。这是**全局模式**，其他 AI 决策点应复用同一形状。
9. **awaiting 暂停 / resume 恢复底座 = 介入工作台**（`pages_bx_awaiting.jsx`，路由 `awaiting`）：组合级「介入」与「待人处理队列」已融合为一页（旧 `intervene` 删除）。三类闸门（`project_lt80` / `review_kapian` / `board_decide`）共享同一暂停/恢复状态机——显式 `RUN_TRANSITIONS`（`awaiting → resuming → running`，纯函数 `runReduce`）。后端 SSE `awaiting-human` 入队，人裁定后 `POST /api/pipeline-runs/{run_id}/resume` 回灌图。每条事项同载运行层 + 决策层（边界原因/AI 已做/影响面/规则沉淀，复用 `doc_kit` 与 `ivx-*`）。项目级 `p-intervene` 为同概念的项目作用域版本，保留。ANSITIONS`（`awaiting → resuming → running`，纯函数 `runReduce`）。后端 SSE `awaiting-human` 下发暂停信号入队，人提交处置后 `POST /api/pipeline-runs/{run_id}/resume` 回灌图。DS-01（卡点）/ DS-05（意见池）复用此底座，本页只做总队列 + 进入入口。

---

## 7. 给开发的关键提醒

- **mock 数据集中在数据层文件 + 各页面顶部的 `const` 数组**，注释里凡标 `⚠️` 的都是需对接后端的点。
- **AI 任务进度、自愈、分步动画**目前都是 `setTimeout` 演示，真实应由后端任务状态轮询 / WebSocket 驱动。
- **算力/费用数据**预留了「经公司网关（6699.com）逐次采集」的接口语义（见 `pages_b9_*`）。
- 改 UI 原语（`components.jsx`）或文档套件（`doc_kit.jsx`）会**全站生效**，改前先确认影响面。
- **需求漏斗池的后端现状**：当前后端只有「项目需求池」平铺列表（9 个字段：`source_unique_id`/`project_pid`/`title`/`content`/`proposer_id`/`proposer_name`/`proposed_at`/`source_type`/`source_link`）+ 三个接口（分页列表、单条 upsert、BCS 全量刷新），**仅够支撑 `inbox` 一段**。漏斗所需字段（`funnel_stage` / `qualify_result` / `req_type` / `confidence` / `hint_portfolio_id` / `portfolio_id` / `parent_project_id` / `linked_goal_id` / `child_project_id` / `merged_into` / `stage_history`）与两个接口（定性、推进一跳）**均为待补**，`pages_funnel_data.jsx` 里逐处以 `⚠后端契约` 标注，前端不假装已有。另外后端**没有**搜索/筛选/排序参数，页面筛选一律是「仅筛选已加载数据」并在界面显式标注；刷新是分钟级长任务、需防重复点击、浏览器取消不代表服务端事务取消。
- JSX 注释只能写在 JS 区域或作为子节点 `{/* */}`，**不能写在标签的属性之间**。
