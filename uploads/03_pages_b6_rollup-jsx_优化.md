# 优化提示词 #3 · DS-07
目标文件: pages_b6_rollup.jsx

## 审查发现的问题
- 闭环工作流还原度·major：TriggerZone 根基复盘按钮 onClick 调 onNavigate('retro', {midId})（pages_b6_rollup.jsx:511），但 app.jsx 路由分发表无 'retro' route、PROJECT_ROUTES 也不含 'retro'，落到 else 分支渲染 PlaceholderPage 空态 —— 根基复盘入口断链。
- 真正的「验收复盘 / retro」视图其实已存在于 pages_b6_accept.jsx 的 AcceptanceLoop（ACC_VIEWS 含 retro，view==='retro' 渲染 AcceptRetro），但它是 p-accept 页内部的 view 状态，不是顶层 route；顶层 navigate 与页内 view 不互通，外部跳不进去。
- 页内文件契约注释（第 14、19 行）把下游写成 onNavigate('retro', {midId})，与实际可达路由 p-accept + 页内 view=retro 不一致，注释与代码一并需要订正。

## 直接粘贴给 Claude Design 的优化提示词

```
在现有原型上就地修改该页 prototype/assets/pages_b6_rollup.jsx，不要新开页面、不要改其它页（除 app.jsx / pages_b6_accept.jsx 的最小接线外，详见下方第 4 点）、保持明亮蓝白·非暗色、复用现有外壳与既有组件（Button/Icon/Grade8Badge/TriggerZone 等），不另起平行外壳或第二套路由。

【背景·问题确认】
本页 TriggerZone 的「进入根基复盘」按钮当前是 onClick={() => onNavigate('retro', { midId: rec.node_id })}（约 511 行）。但 app.jsx 路由分发表里没有 'retro' 这个 route，PROJECT_ROUTES 数组也不含 'retro'，于是点击后落到 else 分支被 PlaceholderPage 接住，显示空态——根基复盘入口断链。而真正的「验收复盘」视图早已存在：它是 pages_b6_accept.jsx 里 AcceptanceLoop 的一个内部 view（ACC_VIEWS 含 {id:'retro'}，view==='retro' 时渲染 AcceptRetro），但那是 p-accept 页内部的 React state，不是顶层 route，外部 navigate 跳不进去。canon 依据：DS-07.md §4「根基复盘入口卡（非末版中短期验收触发，按钮『进入根基复盘』）」；consensus_design.md 闭环 S15 根基复盘入口。

【逐条改动指令】
1. 修正本页根基复盘按钮的跳转目标：把 TriggerZone 中 root_retro 分支的按钮 onClick 从 onNavigate('retro', { midId: rec.node_id }) 改为「先写一个 window 深链标志、再 navigate 到真实存在的 p-accept 路由」，复用本仓库既有的跨页深链模式（参考 pages_b9_costboard.jsx 的 window.__cbTab、pages_releases.jsx 的 window.__openLatestRelease）：
   onClick={() => { window.__acceptView = 'retro'; window.__retroMidId = rec.node_id; onNavigate && onNavigate('p-accept', { midId: rec.node_id }); }}
   —— 即落点改为 p-accept（外壳真实路由，已在 app.jsx 与 PROJECT_ROUTES 中），并通过 window.__acceptView='retro' 请求 p-accept 打开「验收复盘」子视图。midId 仍随 window.__retroMidId 透传，供复盘页定位是哪个中短期目标触发。

2. 结项按钮（closure 分支）保持现状不改：onNavigate('closure', { midId: rec.node_id })，因为 'closure' 是 app.jsx 里真实存在的路由（route==='closure' → ClosurePage），它不在本次问题范围内，遵循「精确修改，只改断链的那一处」。

3. 订正本页文件头契约注释与数据流注释，使其与真实可达路径一致（注释与代码必须同步，否则下一个人又会照错注释接线）：
   - 文件头「页面契约」区第 14 行「· 非末版中短期验收 → triggers[root_retro] → 根基复盘入口（onNavigate('retro', {midId})）」改成实际跳转：onNavigate('p-accept') + window.__acceptView='retro'（落到 p-accept 页的「验收复盘」视图）。
   - 第 19 行数据流末端「root_retro | closure」一行下，补一句说明：root_retro → p-accept#retro 视图；closure → closure 路由，两条都指向外壳真实路由，无 PlaceholderPage 死链。

4. 接线到位（最小改动，只为让上面这个真实路由生效，不扩散）：
   a. 在 pages_b6_accept.jsx 的 AcceptanceLoop 里，把 view 的初始值从写死的 useState('report') 改为读一次 window 深链标志再清除（与既有 __cbTab 的「读后即删」写法一致）：
      const [view, setView] = React.useState(() => { const v = window.__acceptView; if (v) { delete window.__acceptView; return v; } return 'report'; });
      这样从本页跳过来时，p-accept 直接停在「验收复盘」视图，而正常进入仍默认「逐级验收报告」。不要新增 props、不要改 ACC_VIEWS 结构、不要动 AcceptRetro 本身。
   b. 确认 app.jsx 无需新增 route：'p-accept' 已在路由分发与 PROJECT_ROUTES 中，不要去加 'retro' 顶层路由（那会造出与页内 view 重复的第二个入口，违反去重硬规则）。仅当 PROJECT_ROUTES 不含 'p-accept' 时才补——实际已含，正常情况下 app.jsx 不改。
   c. 不要改 shell.jsx 导航：根基复盘不是独立导航项，它只是验收闭环页的一个子视图，侧边栏不新增条目。

【若该页缺数据模型/契约注释则补全（本页已较完整，仅做一致性校准，不要为补而补、不要新增冗余抽象）】
- 文件顶部已有 @typedef（RollupAcceptanceRecord / Trigger / Grade8 等，canon 枚举照用）——保持枚举字面值不变（'S'|'A+'|'A'|'A-'|'B+'|'B'|'B-'|'C'、'root_retro'|'closure'、'stage'|'mid'），只把 Trigger.kind='root_retro' 的去向注释从「onNavigate('retro')」校正为「p-accept#retro 视图」。
- UI 一律继续从数据渲染：触发信号仍由 pickTrigger(level, is_final_version) 纯函数派生、由 rec.trigger 驱动 TriggerZone 渲染，按钮可达性不得改成硬编码分支。
- 文件头 /* 页面契约 */ 的「④ 后端契约点清单」保留 ⚠ BE-18 / BE-17 不动；本次只补一行前端跳转契约说明（root_retro 入口落 p-accept#retro），不新增后端契约点。

【完成后自检（务必逐项核对后再交付）】
- 入口唯一无重复：全仓库 grep 'retro'，确认根基复盘只有「p-accept 页内 retro 视图」这一个真实落点；没有新增的顶层 'retro' route，没有第二个根基复盘入口或第二套外壳。
- 真接进外壳：从本页点「进入根基复盘」后，落在带顶栏+侧边导航+面包屑的 p-accept 页，且自动停在「验收复盘」子视图，绝不再出现 PlaceholderPage 空态；点「前往结项审批」仍正确落 closure 页。
- 逻辑覆盖非叠加：AcceptanceLoop 的 view 初值改为「读 window.__acceptView 后即删、默认 report」，是覆盖原 useState('report') 而非并存两套初始化；正常进入 p-accept 仍默认「逐级验收报告」，不留旧死分支。
```
