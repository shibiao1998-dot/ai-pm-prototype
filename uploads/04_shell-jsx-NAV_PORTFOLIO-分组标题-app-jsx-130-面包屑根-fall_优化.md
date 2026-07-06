# 优化提示词 #4 · DS-01 意见分析池(pages_opinion.jsx:550) · DS-03 awaiting队列(pages_bx_awaiting.jsx:599) · DS-08 三层调度(pages_ds08_schedule.jsx:519) · DS-10 母子路由外壳(shell.jsx + app.jsx:130 + pages_ds10_scope.jsx:141) · DS-11 发布履历(pages_releases.jsx:727/742) · DS-12 项目集管理(pages_portfolios.jsx:727)；canon: CONTEXT.md §工作台（两层结构）L27-37 + pm04_adjudication.md §3 裁决项1 + consensus_design.md L102
目标文件: shell.jsx (NAV_PORTFOLIO 分组标题) + app.jsx:130 (面包屑根 fallback) + 多个 DS 页 Breadcrumb 首级（外壳级全局术语收敛）

## 审查发现的问题
- 【红线冲突·主】canon 否决的第三形术语「项目管理工作台」充斥活的导航外壳与新 DS 页：实测 44 处 / 22 个文件。外壳级关键点 4 个：① shell.jsx:15 侧栏 NAV_PORTFOLIO 第一分组标题 group:'项目管理工作台'；② app.jsx:130 项目模式面包屑根 portfolio 名 fallback 字面量 '项目管理工作台'；③ shell.jsx:234 面包屑反查表 CRUMB_ROUTE 的 key '项目管理工作台':'home'；④ shell.jsx:290-291 命令面板 SEARCH_DATA 两条 sub 文案 '… · 项目管理工作台 › 项目'。canon（CONTEXT.md L29/L33）：工作台仅两规范形=管理工作台（系统级·登录默认落点）/ 项目工作台（单项目），明确把『项目管理工作台』列入管理工作台的 _Avoid_。
- 【红线冲突·主】新生成的 6 个 DS 页面在面包屑首级继续沿用否决形：pages_opinion.jsx:550(意见分析池)、pages_bx_awaiting.jsx:599(介入工作台)、pages_ds08_schedule.jsx:519(三层调度)、pages_releases.jsx:727+742(发布履历两处)、pages_portfolios.jsx:727(项目集管理) 的 Breadcrumb items 第 0 项 label 均为 '项目管理工作台'，未收敛到 canon 的「管理工作台」。
- 【存量蔓延·随附】同一否决形还出现在既有页面的面包屑首级与数据源：pages.jsx:77 与 pages.jsx:226-241 的 CRUMB 配置数组（strategy/pool/charter/intervene/cost-board/closure 六条的第 3 元素）、pages_projects.jsx:126、pages_b2_strategy.jsx:658/1108、pages_b2_intent.jsx:716、pages_b2_charter.jsx:431/561、pages_b7_review.jsx:316/346/356、pages_b7_knowledge.jsx:501、pages_b8_align.jsx:170、pages_b8_rules.jsx:334、pages_b9_costboard.jsx:129、pages_b9_perm.jsx:25/176/241/310、pages_portal.jsx:6/73/75。这些是同一根因（术语未一次性收敛），属一次全局外壳级替换即可清掉的随附面。
- 【第四形 + Avoid 词同时泄漏】pages_b9_perm.jsx:241 文案 '不可进入工作台 · 仅项目「专属工作台」' 出现 canon _Avoid_ 词「项目专属工作区」的近义变体「专属工作台」（既非两规范形，也不是 canon 词）；pages_b9_perm.jsx:25 分组标题 '组合级 · 项目管理工作台' 叠加了另一条 _Avoid_ 词「组合级（工作区）」。替换术语时需顺带按 canon 修正为「项目工作台」/「管理工作台」，不要引入新的第三/四形。
- 【契约缺口】shell.jsx 顶部注释虽标注 NAV_*/SEARCH_DATA 为 mock 待接后端，但全文件无术语 SSOT（单一可信源）约束：导航分组名、面包屑根、命令面板副文案三处各自硬编码工作台术语字面量，缺少集中常量/枚举与 @typedef，导致同一术语在 3+ 处独立漂移、再次出现第三形的结构性风险未被堵住。

## 直接粘贴给 Claude Design 的优化提示词

```
在现有原型上就地修改下列文件，不要新开页面、不要改其它无关页、不要新增路由或组件，保持现有明亮蓝白配色（非暗色），复用现有外壳（shell.jsx 的 Sidebar / Breadcrumb / CommandPalette）与既有组件与 className，不动布局与视觉。本次只做一件事：把 canon 否决的第三形术语「项目管理工作台」一次性收敛为 canon 规范形「管理工作台」，并堵住未来再次漂移的结构性缺口。

== canon 约束（必须照抄，不得自创）==
工作台只有两个规范形：
- 「管理工作台」= 系统级、登录默认落点、承载战略对接/项目备选池/立项审批/跨项目治理。这是侧栏顶层分组、工作台级面包屑根、命令面板里"工作台层"的唯一正确叫法。
- 「项目工作台」= 单项目正式立项后的工作台（规划/执行/验收/风险）。
被否决/降级、严禁出现的词：「项目管理工作台」（第三形，本次主要清除目标）、「组合级工作区/组合级」、「项目专属工作区/专属工作台/项目详情页/单项目视图」、「全局工作台」、「portfolio 视图」。

== 逐条改动指令（对照 canon，按文件落到字面）==

【A. 外壳级 4 个根因点 — 这是本次重点】
1) shell.jsx:15 — 侧栏 NAV_PORTFOLIO 第一分组：`{ group: '项目管理工作台', items: [...] }` 把 group 改为 `'管理工作台'`。组内 items（home/projects/strategy/.../cost-board）保持不变。
2) app.jsx:130 — 项目模式面包屑根 portfolio 名的 fallback 字面量：`... ? window.DS10_PF.name : '项目管理工作台'` 改为 `... : '管理工作台'`。这是 scope 无 portfolio 名时面包屑第 0 级兜底文案，必须与侧栏分组同名。
3) shell.jsx:234 — 面包屑反查表 CRUMB_ROUTE 的 key：`'项目管理工作台': 'home'` 改为 `'管理工作台': 'home'`，并**额外保留**旧 key 作为别名（即同时存在 `'管理工作台': 'home', '项目管理工作台': 'home'`），保证任何尚未改到的历史 label 仍能点回 home，不破坏现有跳转。
4) shell.jsx:290-291 — 命令面板 SEARCH_DATA 两条项目记录的 sub：`'PRJ-2026-0137 · 项目管理工作台 › 项目'` / `'…0129 · 项目管理工作台 › 项目'` 把其中 `项目管理工作台` 改为 `管理工作台`（保留前后的编号与 ' › 项目' 结构）。

【B. 6 个新 DS 页面面包屑首级 — 把第 0 项 label 改成「管理工作台」】
5) pages_opinion.jsx:550 — Breadcrumb items 第 0 项 `{ label: '项目管理工作台' }` → `{ label: '管理工作台' }`（保留第二级 '意见分析池'）。
6) pages_bx_awaiting.jsx:599 — 同样把第 0 项改为 `'管理工作台'`（保留 '介入工作台'）。
7) pages_ds08_schedule.jsx:519 — 第 0 项改为 `'管理工作台'`（保留 '三层调度' 与 `cur.label`）。
8) pages_releases.jsx:727 与 742 — 两处 Breadcrumb 第 0 项都改为 `'管理工作台'`（保留 '发布履历'）。两处都要改。
9) pages_portfolios.jsx:727 — 第 0 项改为 `'管理工作台'`（保留 '治理' / '项目集管理'）。

【C. 存量页面同根因随附面 — 一并清，避免半收敛】
10) pages.jsx:77 Breadcrumb 第 0 项 → '管理工作台'；并改 pages.jsx:226-241 的 CRUMB 配置数组：strategy/pool/charter/intervene/cost-board/closure 六条里作为第 3 个元素的 `'项目管理工作台'` 全部 → `'管理工作台'`（这是这些页面包屑根的数据源，必须同步，否则 UI 仍渲染旧词）。
11) 以下页面 Breadcrumb 第 0 项字面量 `'项目管理工作台'` 全部 → `'管理工作台'`：pages_projects.jsx:126、pages_b2_strategy.jsx:658 与 1108、pages_b2_intent.jsx:716、pages_b2_charter.jsx:431 与 561、pages_b7_review.jsx:316（注意保留其 `route:'closure'`）与 346、pages_b7_knowledge.jsx:501、pages_b8_align.jsx:170、pages_b8_rules.jsx:334、pages_b9_costboard.jsx:129、pages_b9_perm.jsx:310。
12) pages_b7_review.jsx:356 的 context.scene `'项目管理工作台 · 结项审批'` → `'管理工作台 · 结项审批'`。
13) pages_portal.jsx — 入口按钮文案与 title：:75 的 `<span>项目管理工作台</span>` → `<span>管理工作台</span>`，:73 的 `title="进入项目管理工作台"` → `title="进入管理工作台"`（:6 注释可同步改，非必须）。

【D. 顺带修正混入的第四形 / 其它 Avoid 词（不要引入新词）】
14) pages_b9_perm.jsx:25 分组标题 `'组合级 · 项目管理工作台'` → `'管理工作台'`（删掉 _Avoid_ 词「组合级」，不要替换成「组合级工作区」之类）。
15) pages_b9_perm.jsx:176 `可进入「项目管理工作台」` → `可进入「管理工作台」`；:241 `{wb ? '可进入「项目管理工作台」' : '不可进入工作台 · 仅项目「专属工作台」'}` → `{wb ? '可进入「管理工作台」' : '不可进入管理工作台 · 仅「项目工作台」'}`（把第四形「专属工作台」按 canon 改成规范形「项目工作台」）。
16) CSS/注释里的同词（pages_perm.css:13、pages_portal.css:2、shell.jsx:147、app.jsx:9 与 86、pages_ds10_scope.jsx:141）属代码注释，不影响渲染；可一并改为「管理工作台」以保持一致，但不得改动任何 CSS 选择器名/类名/逻辑。
17) pages_releases.jsx 发布履历维护台/公开履历的 mock 文案里，把 canon Avoid 词「项目专属工作区」（如某条记录的 impact 影响范围标签「目标树拖拽体验优化与连线重绘」对应的「项目专属工作区」标签）替换为 canon 规范形「项目工作台」。发布履历是对外可读字段，旧术语会外泄到公开页与领导视图，务必清理；全文搜索 pages_releases.jsx 内的「项目专属工作区/组合级工作区/portfolio 视图」一并替换为「项目工作台/管理工作台」。

【替换纪律】只改文案字符串与上述 CRUMB_ROUTE/CRUMB 数据键值，不改任何路由 id（home/opinion/awaiting/releases/portfolios 等）、不改 onClick/route 行为、不改组件结构与 className，不调整面包屑层级数量。

== 契约缺口补全（堵住再次漂移）==
在 shell.jsx 文件顶部已有注释块内，新增一处术语 SSOT 约束，确保术语只有一个来源：
- 新增 `/* 页面契约 · 工作台术语 SSOT */` 注释，写明：工作台规范形仅两种——管理工作台（系统级·登录默认落点）/ 项目工作台（单项目）；否决第三形「项目管理工作台」与 Avoid 词（组合级工作区/项目专属工作区/全局工作台/portfolio 视图）。并标注 `⚠后端契约点`：菜单分组名、命令面板搜索结果、面包屑根均应来自后端返回的同一术语枚举，前端不得各自硬编码工作台字面量。
- 在 shell.jsx 顶部新增 `@typedef`（JSDoc 注释形式，照 canon 枚举）：`/** @typedef {'管理工作台'|'项目工作台'} WorkbenchTier 工作台两规范形（canon 红线，禁第三形） */`，并把 NAV_PORTFOLIO 第一分组 group、CRUMB_ROUTE 根 key、SEARCH_DATA sub 里出现的工作台层名统一引用「管理工作台」这一个常量来源（可定义 `const WB_ROOT_LABEL = '管理工作台';` 并在上述 3 处复用，使 UI 从该常量渲染，而非各处独立字面量）。
- 若 app.jsx 的面包屑根 fallback 也能引用同一常量则引用之；否则保留字面量但与 WB_ROOT_LABEL 取值一致。
- Breadcrumb 拼接逻辑（shell.jsx 的 Breadcrumb / crumbRoute / window.__scopeCrumbs 拼接）属纯函数/状态映射，保持现状不动，只确保其消费的 label 来自上面的规范形。

== 完成后自检（逐条回答，不通过则修到通过）==
1) 入口唯一无重复：全仓搜索 `项目管理工作台`（含 jsx 与 css/注释）应为 0 处渲染态出现；侧栏顶层分组、命令面板搜索副文案、所有页面包屑第 0 级、CRUMB_ROUTE/CRUMB 数据源里均已是「管理工作台」，且没有同时存在两种叫法的活动入口（CRUMB_ROUTE 允许保留旧 key 仅作兼容别名）。
2) 真接进外壳：改的是现有 shell.jsx/app.jsx/各 pages_*.jsx 文件本身，没有新建文件、没有平行外壳、没有新增路由；侧栏点该分组、面包屑点根级、命令面板搜到项目时显示的都是同一术语，跳转目标 route 未变（仍 → home/对应页）。
3) 逻辑覆盖非叠加：术语来自单一常量/枚举来源（WB_ROOT_LABEL + WorkbenchTier typedef），不是在每个页面各写一遍字面量；新增的是约束与单一数据源，替换的是旧字面量，没有在旧词之外再叠一层新词或新组件。
4) 未引入新违规：检查没有把「项目管理工作台」误替成「组合级工作台/全局工作台/项目专属工作台」等其它非 canon 形；项目层语境用「项目工作台」、系统层语境用「管理工作台」，二者未混用。
```
