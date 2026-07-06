# 优化提示词 #5 · DS-11
目标文件: pages_releases.jsx (releases 公开页) + shell.jsx (NAV_PORTFOLIO)

## 审查发现的问题
- NAV_PORTFOLIO 缺 releases 公开页持久入口：shell.jsx 的 NAV_PORTFOLIO（行14-34）治理组只有 { id: 'releases-admin', label: '发布履历维护' }（行31），全局导航里没有任何 id='releases' 的项。app.jsx 行173 已把 route='releases' 接到 <ReleasesPage>、CRUMB_ROUTE（shell.jsx 行236）也已映射 '发布履历'→'releases'，唯独左侧持久导航无入口——与 canon 冲突。
- canon 明确要求两条入口，现仅三条非持久入口：DS-11 提示词「在左侧『管理工作台』全局 NAV 底部新增一项『发布履历』（独立平台级入口…route=releases）」+ pm06 行12/行89「置于『管理工作台』全局导航底部独立入口」。现状只有首页『最新更新』卡（pages_releases.jsx:277 LatestReleaseEntry）、官网弹窗（app.jsx:187 onOpenReleases）、维护台『查看公开展示页』按钮（pages_releases.jsx:872）三条均非持久导航。
- 非管理层用户失去对外履历的稳定入口：releases 是『全部登录用户可读』（pm06 行31），但维护台 releases-admin 是管理层专属、官网弹窗为只读弹层、首页卡片只在首页可见——普通用户在非首页时无法从左导航定位/返回公开履历页。
- 侧栏高亮断裂：从首页/官网进入 releases 后，因 NAV_PORTFOLIO 无对应 id，Sidebar 的 current===it.id 永不命中，左栏无任何高亮项，用户失去『我在哪』的定位锚点。
- 若该页/外壳缺少入口去重与数据模型契约注释，需补：releases 与 releases-admin 两个 NAV 入口的语义区分注释、导航项数据模型说明、文件头页面契约 + 后端契约点标注。

## 直接粘贴给 Claude Design 的优化提示词

```
在现有原型上就地修改该页（prototype/assets/pages_releases.jsx 公开页 + prototype/assets/shell.jsx 的 NAV_PORTFOLIO），不要新开页面、不要改其它页、保持明亮蓝白·非暗色、复用现有外壳与组件（Sidebar / Breadcrumb / Icon / Button / Drawer / 既有 .nav-* class 与 rl-* 视觉语汇）。本次只补一条左侧持久导航入口并加固契约注释，不动 ReleasesPage / ReleasesAdminPage / ReleaseChangelogModal 的现有逻辑与版式。

【背景·canon 口径（务必遵守，逐字对齐 DS-11 + PM-06）】
- releases 是平台级、全部登录用户可读的公开发布履历页；app.jsx 已把 route='releases' 接到 <ReleasesPage>（路由已通），CRUMB_ROUTE 已映射 '发布履历'→'releases'（面包屑已通），唯独 shell.jsx 的 NAV_PORTFOLIO 没有 id='releases' 的左侧持久入口——这是本次唯一要补的洞。
- canon 要求两条入口：① 管理工作台全局 NAV 底部独立『发布履历』入口（route=releases，全登录可见）；② 首页右上『最新更新』入口（已由 LatestReleaseEntry 实现，勿动）。现状只有首页卡 + 官网弹窗 + 维护台按钮三条非持久入口，缺第①条。
- releases（公开只读，全登录可见）与 releases-admin（『发布履历维护』，管理层专属编辑台，治理组现有项 shell.jsx:31）是两个不同入口，必须并存且语义区分，不得合并、不得相互替换。

【要修的点（逐条照做）】
1. 在 shell.jsx 的 NAV_PORTFOLIO 里新增一条公开页入口：`{ id: 'releases', label: '发布履历', icon: 'rocket' }`。放在『项目管理工作台』分组（const 行15 起的 items）的最末一项（即 'cost-board' 算力总看板 之后），落实 canon『管理工作台全局导航底部独立入口』。icon 用 'rocket'，与公开页页头 / 卡片 / 首页『最新更新』入口的火箭语汇一致，且与维护台的 'square-pen' 形成视觉区分。
2. 不要动治理组里现有的 `{ id: 'releases-admin', label: '发布履历维护', icon: 'square-pen' }`（shell.jsx:31）。两条并存：新增的 releases=公开只读（全登录可见、落 ReleasesPage），releases-admin=管理层编辑台（治理组、落 ReleasesAdminPage）。在这两行附近补一行简短行内注释，写明二者职责区分（releases=全登录可读公开页 / releases-admin=管理层编辑维护台），避免后续误删或误并。
3. 验证侧栏高亮链路：新增项后，从首页『最新更新』卡或官网弹窗进入 releases 时，Sidebar 的 renderItem 里 `active = current === it.id` 会命中 id='releases' 并高亮（蓝条 + 蓝图标）。无需改 Sidebar 渲染逻辑本身——它已是数据驱动（NAV_PORTFOLIO.map → renderItem），补了数据项即自动生效。确认 app.jsx 传给 ReleasesPage 的 onNavigate 与 current=route 能让此项点亮，不要新写一份并行高亮逻辑。
4. 不要改 CRUMB_ROUTE（shell.jsx:236 已含 '发布履历':'releases'、'发布更新履历':'releases'），不要改 ReleasesPage 内的面包屑（pages_releases.jsx:742 已是 [{label:'项目管理工作台'},{label:'发布履历'}]），二者已经一致，新增 NAV 项后面包屑与侧栏高亮会自然对齐。

【契约 / 注释加固（缺则补，勿改现有正确注释）】
- shell.jsx 顶部 NAV_PORTFOLIO 的数据模型注释（行11-13 的『每项：{ id, label, icon, badge? }』）已存在，保持；仅在新增的 releases 行与现有 releases-admin 行之间补『公开页 vs 维护台』的一行语义注释（见上第2点）。
- 不要给 releases 项加 badge（公开履历无未读计数语义，badge 仅用于 awaiting/opinion/closure 这类待办计数）。
- pages_releases.jsx 文件头已有完整 /* 页面契约 */ 注释块（行1-19）+ @typedef 数据模型（行21-54）+ canon 固定枚举（行56-95，REL_CHIP/REL_GEN/REL_SRC/REL_TRANSITIONS/relGenReduce/relCanEdit 纯函数 + 状态机）+ ⚠后端契约点 BE-22（行9、行102、行252）。这些已齐备，本次不要改动；只在 ReleasesPage 组件头注释（行699-704）补一句：『左侧持久入口由 shell.jsx 的 NAV_PORTFOLIO 中 id=releases 提供（全登录可见）；首页『最新更新』入口由 LatestReleaseEntry 提供；二者均落本页只读时间线。』，把页面与外壳入口的来源关系点明，避免后人重复造入口。
- UI 严格从数据渲染：新增项只改 NAV_PORTFOLIO 数据数组，不得在 Sidebar 里硬编码一个 releases 按钮；保持现有『枚举/数据 → map 渲染』范式。

【做完后自检（逐项确认，全部通过才算完成）】
- 入口唯一无重复：全局只有一处 NAV_PORTFOLIO 含 id='releases'（不得出现在两个分组）；releases 与 releases-admin 各一条、不重复、不合并；首页『最新更新』入口（LatestReleaseEntry）保持单一，未因本次改动新增第二个首页卡。
- 真接进外壳：新增项点击走 onNavigate('releases') → app.jsx route='releases' → <ReleasesPage>，落地后左侧『发布履历』项高亮（蓝条+蓝图标），面包屑显『项目管理工作台 › 发布履历』，三者一致；普通用户视角下该左侧入口同样可见可点（公开页只读，不依赖管理层权限）。
- 逻辑覆盖非叠加：本次仅新增一条 NAV 数据项 + 补注释，未改 Sidebar 渲染逻辑、未改 ReleasesPage/ReleasesAdminPage/ReleaseChangelogModal 任何现有交互、未新写并行高亮或并行路由逻辑；releases-admin 维护台入口与逻辑原样保留，未被覆盖或降级。
```
