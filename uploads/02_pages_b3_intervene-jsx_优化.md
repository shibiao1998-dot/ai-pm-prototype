# 优化提示词 #2 · DS-09 / DS-10（母子工作台 · 母图截断）；canon: consensus_design.md L30 + L96（redlines 母图截断）
目标文件: pages_b3_intervene.jsx

## 审查发现的问题
- 闭环工作流还原度 / major：ProjectIntervene 渲染静态 PIV_ITEMS（含 iv-1 phase / iv-2 task / iv-3 week / iv-4 phase）+ PIV_NEW(mid)，对 project_type 不做任何过滤；当本页作为母项目 NAV 的 p-intervene 渲染时，task/week/phase 级执行项泄漏进母工作台，违反 canon『母项目下不应有 phase/week/task 级 GoalNode』『母图截断』红线（consensus_design.md L30、L96）。
- 数据契约缺失：页面仅有 project prop（与 window.PROJECT_META 合并），无 project_type / domain；PIV_ITEMS 各项有 level 但无层级合法性约束；整页缺文件头页面契约注释、@typedef 数据模型、显式按 scope 截断的纯函数、以及 ⚠后端契约点标注。

## 直接粘贴给 Claude Design 的优化提示词

```
在现有原型上就地修改该页（prototype/assets/pages_b3_intervene.jsx），不要新开页面、不要改其它页（app.jsx / shell.jsx / pages_home_data.jsx / 各 DS 页一律不动）、保持明亮蓝白·非暗色、复用现有外壳与组件（Drawer / Toast / Button / Icon / Breadcrumb / doc_kit 原语 / ivx-* 样式），只改这一页内部逻辑与数据契约。本次唯一目标：让本页遵守 canon「母图截断」红线——当本页在母项目（parent_planning）作用域下渲染时，绝不展示 phase / week / task 级介入事项；并补齐缺失的数据模型与契约注释。

【背景 canon（务必照此实现，勿自行发挥）】
- consensus_design.md L30：「母项目下不应有 phase/week/task 级 GoalNode」。
- consensus_design.md L96：母/子工作台按 ScopeContext{portfolioId, motherPid, subPid?} 区分，母项目只保留 p-home / p-tree / p-intervene 三页，其余（阶段/周/事务/审核/验收）截断。
- 推论：本页（p-intervene）在母项目下仍然存在，但它承载的介入事项必须被截断到母项目允许的目标层级——只允许 ideal（理想化状态）与 mid（中短期目标）级；phase / week / task 级一律不属于母项目。

【要修的点（逐条照做）】
1. 数据来源截断（核心修复）：
   - ProjectIntervene 当前 `const [items, setItems] = React.useState(PIV_ITEMS)`，未按 project_type 过滤。改为：从 props 读取作用域类型 `const projectType = (project && project.project_type) || (window.PROJECT_META && window.PROJECT_META.project_type) || 'parent_planning';`（默认按母项目最严格处理，避免泄漏）。
   - 新增一个纯函数 `const MOTHER_LEVELS = new Set(['ideal', 'mid']);`，并实现 `function visibleByScope(allItems, projectType) { return projectType === 'parent_planning' ? allItems.filter(i => MOTHER_LEVELS.has(i.level)) : allItems; }`。子项目（child_execution）作用域不截断、全展示。
   - 初始 state 用截断后的数据：`React.useState(() => visibleByScope(PIV_ITEMS, projectType))`。
2. 实时脉冲事件同样截断：PIV_NEW 的 level 为 'mid'，母项目下允许；但插入逻辑必须复用同一截断函数，不能旁路。把 `setItems(prev => [PIV_NEW, ...prev])` 改成：仅当 `visibleByScope([PIV_NEW], projectType).length` 非空时才插入（即对 PIV_NEW 同样做层级判定），保证未来即便有人把 PIV_NEW 改成 phase/week/task 也不会泄漏进母工作台。
3. 计数与筛选一致性：`bkCounts`、边界筛选 `filterList`、`view`、空态、顶部「触达边界·待你拍板」统计（items.length）全部基于截断后的 items 计算，不得回到原始 PIV_ITEMS，避免计数与列表不一致。
4. 不删除 PIV_ITEMS 里的 phase/week/task mock 数据本身（它们对子项目作用域仍有效、且本页与子项目共用同一套数据），只是在母作用域下过滤掉。逻辑是「按 scope 覆盖渲染」，不是「物理删除数据」。

【补数据模型 / 契约注释（该页当前缺失，必须补）】
5. 文件顶部新增 `/* 页面契约 */` 注释块，写明：本页是母/子共用的项目级介入工作台；母项目作用域（project_type==='parent_planning'）下按 canon 母图截断，仅渲染 ideal/mid 级介入事项；子项目作用域（child_execution）全层级展示。并标注 ⚠后端契约点：
   - ⚠ project.project_type 来自后端 Project 表 `project_type`(parent_planning|child_execution)，母为 parent_planning。
   - ⚠ 介入事项列表真实来源 = 后端按当前 ScopeContext 已过滤的「越界待人工拍板」队列；前端的 visibleByScope 只是兜底防泄漏，后端必须同样截断，不可仅靠前端。
   - ⚠ PIV_ITEMS / PIV_NEW 为 mock，替换为接口数据时层级枚举须沿用 canon。
6. 文件顶部补 @typedef 数据模型（用 JSDoc 注释，枚举照用 canon，勿改名）：
   - `@typedef ProjectType` = `'parent_planning' | 'child_execution'`。
   - `@typedef GoalLevel` = `'ideal' | 'mid' | 'phase' | 'week' | 'task'`（与 window.HOME_LEVEL 五层一致）。
   - `@typedef BoundaryKind` = `'threshold' | 'gap' | 'exhausted' | 'mandate'`（与现有 PIV_BK 键一致）。
   - `@typedef PivItem`，至少含 `{ id:string, type:string, level:GoalLevel, boundary:{kind:BoundaryKind,...}, ... }`，标明 level 决定该事项是否被母图截断。
7. UI 从数据渲染、状态机/纯函数显式化：截断逻辑必须是上面那个独立纯函数 visibleByScope（输入 items+projectType，输出过滤后数组），不要把过滤散落进 JSX 三元表达式；列表、计数、筛选都消费它的输出。

【自检（做完后逐项确认再交付）】
- 入口唯一无重复：仍只有一个 ProjectIntervene 组件、一个 Object.assign(window, {...}) 导出，没有新增重复页面或重复路由；app.jsx 仍以 `<ProjectIntervene project={project} onNavigate={navigate} />` 单点接入，未被改动。
- 真接进外壳：本页仍走原有 content-inner / Breadcrumb / Drawer / Toast，未脱离现有外壳另起容器；明亮蓝白配色未变。
- 逻辑覆盖非叠加：母作用域下 phase/week/task 级事项（iv-1/iv-2/iv-3/iv-4）在列表、计数、筛选、实时脉冲四处全部不出现；切到 child_execution 作用域时全层级照常展示；过滤是单一纯函数统一控制，没有在某一处过滤、另一处遗漏导致计数与列表对不上。
```
