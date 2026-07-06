/* ============================================================
   共创接单数据（pages_claim_data.jsx）—— 只放数据与纯函数，不放 UI
   ------------------------------------------------------------
   定位：共创接单台（p-claim）的事务单数据模型、状态机元数据、
         AI 结构化整理与周报汇总纯函数。
   数据来源：目标拆解完成后 AI 把事务全部拆解为「事务单」汇入事务池；
         本文件为「客服知识中枢重构」项目集样板的 mock。
   页面契约：上游 = 目标拆解（事务池）；下游 = 阶段验收（p-accept，
         输入为 buildClaimWeekReport 汇总的结构化完成事实）。
   ⚠后端契约：与 p-task 事务看板同一张事务表（executor 维度区分人/AI）；
         GET /api/projects/{pid}/claim-tasks 需下发事务说明书（six）与结构化报告字段。
   ============================================================ */

/**
 * 事务单（ClaimTask）数据模型
 * @typedef {Object} ClaimTask
 * @property {string} id        事务单号（TC-xxx）
 * @property {string} title     标题
 * @property {string} desc      一句话描述（卡片摘要）
 * @property {string[]} reqCaps 所需能力标签（CAP_TAGS key）
 * @property {string} est       预估工作量（人日）
 * @property {string} dl        截止日（MM-DD，接单即生效）
 * @property {string} src       来源阶段目标（说人话的业务表述）
 * @property {'open'|'doing'|'checking'|'blocked'|'done'|'failed'} status 状态机
 *   说明：「待确认」已取消——人回填后进入 checking（AI 按验收标准自动验收，无需人工确认）；
 *   AI 无法验收（外部链接需鉴权 / 生僻文件格式等）时转 blocked 验收卡点，上报管理工作台。
 * @property {Object} six       事务单六要素 { why 背景 / goal 目标 / deliver 交付物 / accept 验收标准 / deps 前置依赖 }
 * @property {string} [by]      接单人（TEAM_MEMBERS id）
 * @property {number} [progress] 进度 0-100
 * @property {'self'|'ai'} [assignBy] 接单方式（主动接单 / AI 分配）
 * @property {string} [note]    自由备注（旧字段，回填后由 report 取代）
 * @property {{to:string, reason:string}} [ext] 延期记录（新截止 + 理由）
 * @property {'human'|'ai'} [exec] 执行者类型（缺省 human；ai = AI 员工自动承接）
 * @property {string} [aiBy]   执行 AI 员工 id（exec='ai' 时，对应 CLAIM_AI_ROSTER）
 * @property {string} [aiName] 执行 AI 员工名（冗余存一份，避免列表渲染反查）
 * @property {{from:string, reason:string}} [esc] AI 转人工记录（超出 AI 处置边界时退回事务池）
 * @property {ClaimReport} [report] 结构化完成报告（aiStructureCompletion 产出）
 * @property {{rounds:number, changed:string[], time:string}} [nego] 接单前人机共创商定记录（轮次 + 被覆盖要素）；对话全文沉淀项目记忆库
 * @property {{state:'checking'|'pass'|'blocked', note:string, action?:string, time:string}} [vrf] AI 自动验收结论（blocked = 卡点已上报管理工作台）
 *
 * 结构化完成报告（ClaimReport）
 * @typedef {Object} ClaimReport
 * @property {'done'|'delay'|'fail'} mode 回填类型：完成 / 延期 / 无法继续
 * @property {string} raw        接单人原话（存档可回查，AI 不得改动）
 * @property {string} conclusion 一句话结论（周报逐条口径）
 * @property {{t:string, icon:string, items:string[]}[]} sections 结构化分组（逐句保留原表述）
 * @property {string} aiNote     AI 整理边界声明
 * @property {string} time       整理时间
 * @property {{kind:'file'|'link', name:string, meta:string, ai:string, state:'ok'|'fail'}[]} [atts]
 *   随报告提交的附件 / 链接：AI 调用在线插件读取解析，ai = 解析出的一句话证据摘要；
 *   state='fail' 表示 AI 读不了（需鉴权 / 生僻格式）——验收时会因此转卡点。
 */
/**
 * 接入本接单池的 AI 员工（ClaimAiWorker）
 * @typedef {Object} ClaimAiWorker
 * @property {string} id     AI 员工编号（与系统 AI 员工花名册同源口径）
 * @property {string} name   员工名
 * @property {string} icon   图标
 * @property {string[]} caps 可承接的事务能力标签（与 reqCaps 同一套 CAP_TAGS）
 * @property {'live'|'paused'} conn 接入状态：live 接入中（可自动承接）/ paused 已暂停
 * @property {string} desc   能做什么（说人话）
 * @property {number} done30 近 30 日完成件数
 * ⚠后端契约：GET /api/projects/{pid}/claim-pool/ai-workers（外部 AI 员工平台按协议接入）；
 *   接入/暂停 PATCH /api/claim-pool/ai-workers/{id} { conn }。
 */
const CLAIM_AI_ROSTER = [
  { id: 'AIE-EXEC-201', name: '知识整编 Agent', icon: 'library-big', caps: ['service', 'content'], conn: 'live',   desc: '高频问题聚类、知识条目结构化与归档', done30: 46 },
  { id: 'AIE-EXEC-207', name: '文案质检 Agent', icon: 'spell-check',  caps: ['content', 'design'],  conn: 'live',   desc: '话术校订、多端文案一致性比对', done30: 31 },
  { id: 'AIE-EXEC-214', name: '合规核查 Agent', icon: 'shield-check', caps: ['service', 'risk'],    conn: 'paused', desc: '敏感场景口径核对、合规清单生成', done30: 18 },
];

/* 纯函数：事务能否被某位接入中的 AI 员工自动承接（类型标签全覆盖才派，宁缺毋滥）。 */
function claimAiFor(task, roster) {
  return (roster || CLAIM_AI_ROSTER).find(a => a.conn === 'live' && task.reqCaps.every(c => a.caps.includes(c))) || null;
}

const CLAIM_TASKS = [
  { id: 'TC-612', title: '高频咨询自助知识梳理', desc: 'AI 已聚类近 30 天高频咨询，需人工核对归类并补全标准自助答复要点。', reqCaps: ['service', 'content'], est: '1.5 人日', dl: '06-04', status: 'open',
    src: '阶段目标 · 自助答复知识覆盖率 ≥ 90%',
    six: { why: '近 30 天高频咨询中约 18% 命中不了自助知识，被迫转人工，拉高工单成本。', goal: '核对 AI 聚类出的 12 组高频咨询，逐组归类并补全标准自助答复要点。', deliver: '高频咨询归类表 + 每组标准答复要点（可直接入知识库的格式）', accept: '12 组全部归类；答复要点经客服口径校验无歧义', deps: 'AI 聚类结果（已就绪）· 知识库写入权限', context: 'AI 已完成近 30 天咨询聚类（12 组，置信度标注齐全），仅剩人工归类与补写答复要点', scope: '只处理 12 组高频聚类；长尾咨询与知识库改版不在本单内', constraints: '答复要点遵循客服口径规范；单组要点不超过 200 字', doneDef: '归类表 + 答复要点按知识库入库格式提交，通知知识整编 Agent 入库', escalate: '聚类分组明显不合理（>2 组需重分）时退回 AI 重聚类，不手工硬拆' } },
  { id: 'TC-614', title: '退换货自助流程话术校订', desc: '校订自助退换货引导话术，确保口径准确、语气得当，回流给 AI 作生成模板。', reqCaps: ['service', 'content'], est: '1 人日', dl: '06-05', status: 'open',
    src: '阶段目标 · 退换货自助完成率 ≥ 75%',
    six: { why: '现有退换货引导话术出自 v1 模板，口径与新退换货政策存在 4 处不一致。', goal: '逐条校订自助退换货引导话术（共 26 条），对齐最新政策口径。', deliver: '校订后话术全集 + 修改对照表（回流 AI 生成模板）', accept: '26 条全部过一遍；政策口径零出入；语气经主创抽检', deps: '最新退换货政策文档（已就绪）', context: '现行 26 条话术出自 v1 模板；新退换货政策已发布并有正式文档', scope: '只校订存量 26 条引导话术；不新增话术、不改流程', constraints: '口径以最新政策文档为准；语气遵循品牌话术规范', doneDef: '校订全集 + 修改对照表提交，回流 AI 生成模板并通知质检', escalate: '发现政策本身表述互相矛盾时，暂停校订并上报政策口径负责人' } },
  { id: 'TC-617', title: '自助引导界面体验走查', desc: '站在新用户视角走查自助引导界面，列出易用性问题清单。', reqCaps: ['design', 'content'], est: '1 人日', dl: '06-06', status: 'open',
    src: '阶段目标 · 自助途中流失率 ≤ 12%',
    six: { why: '自助途中流失率 17%，疑似引导界面可用性问题所致，缺人工走查证据。', goal: '以新用户视角完整走一遍自助引导主流程（含移动 / 网页两端）。', deliver: '易用性问题清单（按严重度分级 + 复现步骤 + 截图）', accept: '覆盖两端主流程全部 11 屏；每个问题可复现', deps: '测试账号（已就绪）', context: '流失率 17% 的漏斗数据已就绪；移动 / 网页两端主流程共 11 屏', scope: '只走查自助引导主流程；不含客服会话页与营销弹层', constraints: '以新用户视角（新账号）走查；问题按严重度 P0-P2 分级', doneDef: '问题清单（含复现步骤 + 截图）提交设计侧排期', escalate: '发现 P0 级流程走不通问题当日直接上报，不等清单成稿' } },
  { id: 'TC-619', title: '敏感工单合规口径核对', desc: '核对涉敏感信息工单的自助处理合规口径，标注需人工兜底的场景。', reqCaps: ['service', 'risk'], est: '0.5 人日', dl: '06-04', status: 'open',
    src: '阶段目标 · 敏感场景零合规事故',
    six: { why: '自助化覆盖面扩大后，敏感工单（涉资金 / 隐私）的自动处理边界尚未经合规确认。', goal: '逐类核对敏感工单自助处理口径，划出必须人工兜底的场景。', deliver: '敏感场景兜底清单（入规则库格式）', accept: '覆盖全部 7 类敏感工单；清单经风控口径确认', deps: '合规部门口径文档（待风控提供，预计 06-03）', context: '敏感工单共 7 类；合规部门口径文档预计 06-03 到位', scope: '只核对自助处理口径与兜底边界；不改工单流程本身', constraints: '兜底清单使用规则库入库格式；边界判断以合规口径为准', doneDef: '兜底清单经风控确认后入规则库', escalate: '合规口径文档逾期未到时上报，不凭经验先行划界' } },

  { id: 'TC-616', title: '客诉升级回复话术复核', desc: '复核 AI 起草的 12 条客诉升级回复话术，重点是赔付相关表述。', reqCaps: ['service', 'content'], est: '0.5 人日', dl: '06-05', status: 'open',
    src: '阶段目标 · 客诉升级零口径事故',
    esc: { from: '文案质检 Agent', reason: '涉赔付承诺表述，超出 AI 处置边界，需人工判断' },
    six: { why: 'AI 起草的升级回复话术中含赔付承诺表述，按规则必须人工复核后才可入库。', goal: '逐条复核 12 条升级回复话术的赔付口径与语气。', deliver: '复核结论（通过 / 修改意见）', accept: '12 条全部有结论；赔付口径零风险', deps: 'AI 起草稿（已就绪）', context: '12 条话术为 AI 起草，赔付相关表述已被文案质检 Agent 标出', scope: '只复核赔付口径与语气；不重写话术结构', constraints: '赔付承诺表述必须逐条给出通过 / 修改结论，不允许「基本可用」', doneDef: '复核结论回传文案质检 Agent，通过条目方可入库', escalate: '对赔付边界拿不准的条目，上报客服负责人裁决，不自行放行' } },

  { id: 'TC-621', title: '新增 FAQ 自动聚类去重', desc: '对本周新增 FAQ 做自动聚类与去重，输出待归档清单。', reqCaps: ['service', 'content'], est: '—', dl: '06-03', status: 'doing', exec: 'ai', aiBy: 'AIE-EXEC-201', aiName: '知识整编 Agent', progress: 72, assignBy: 'auto', note: '已聚类 9 组 / 预计 12 组，去重进行中。',
    src: '阶段目标 · 自助答复知识覆盖率 ≥ 90%',
    six: { why: '新增 FAQ 不去重直接入库会造成自助答复命中冲突。', goal: '聚类去重后输出待归档清单。', deliver: '待归档 FAQ 清单（含重复项标注）', accept: '重复率 < 2%；聚类结果经抽检', deps: '本周人工会话日志（已就绪）', context: '本周新增 FAQ 来自人工会话日志，AI 聚类进行中（9/12 组）', scope: '只做聚类与去重；归档入库由后续事务承接', constraints: '重复率 < 2%；聚类结果保留原始条目映射便于抽检', doneDef: '待归档清单（含重复项标注）生成并通知归档事务', escalate: '聚类置信度持续偏低（<80%）时转人工复核' } },

  { id: 'TC-602', title: '历史工单标签回刷', desc: '按新分类体系回刷近 90 天历史工单标签。', reqCaps: ['service', 'content'], est: '—', dl: '05-31', status: 'done', exec: 'ai', aiBy: 'AIE-EXEC-201', aiName: '知识整编 Agent', progress: 100, assignBy: 'auto',
    src: '阶段目标 · 自助答复知识覆盖率 ≥ 90%',
    six: { why: '旧标签体系与新知识库分类不对齐，影响检索命中。', goal: '按新分类体系回刷全部历史工单标签。', deliver: '回刷后的标签全量 + 抽检报告', accept: '抽检准确率 ≥ 97%', deps: '新分类体系（已就绪）', context: '新分类体系已定稿；近 90 天历史工单共 4 万余条', scope: '只回刷标签；不修改工单内容与归属', constraints: '抽检准确率 ≥ 97%；异常条目单独标记不强行归类', doneDef: '全量回刷完成 + 抽检报告归档', escalate: '批量错标率异常升高时暂停回刷并上报' },
    report: { mode: 'done', time: '05-31 22:04', raw: '已回刷 41,206 条历史工单标签。抽检 800 条准确率 98.2%。异常条目 37 条已单独标记待人工处理。',
      conclusion: '验收通过 · 05-31', aiNote: 'AI 仅做结构化整理，未改动事实表述',
      sections: [
        { t: '完成内容', icon: 'circle-check', items: ['已回刷 41,206 条历史工单标签'] },
        { t: '关键事实核验', icon: 'badge-check', items: ['抽检 800 条准确率 98.2%'] },
        { t: '遗留事项', icon: 'list-todo', items: ['异常条目 37 条已单独标记待人工处理'] },
      ] } },

  { id: 'TC-608', title: '人工转自助断点归因', desc: '对用户从自助转人工的断点做归因分析，输出改进建议。', reqCaps: ['service', 'content'], est: '1 人日', dl: '06-05', status: 'doing', by: 'U-1042', progress: 60, note: '已梳理 4 类高频断点，转化建议待补充。', assignBy: 'self',
    src: '阶段目标 · 自助率 ≥ 68%',
    six: { why: '本月自助转人工占比回升 3.2pp，需定位断点才能针对性修复。', goal: '对近 14 天 1,800+ 条转人工会话做断点归因，输出可执行改进建议。', deliver: '断点归因报告（分类 + 占比 + 改进建议）', accept: '覆盖 ≥ 90% 转人工会话；每类断点至少 1 条可执行建议', deps: '会话日志导出（已就绪）', context: '近 14 天转人工会话 1,800+ 条已导出；本月自助转人工占比回升 3.2pp', scope: '只做断点归因与建议；不直接实施修复', constraints: '归因覆盖 ≥ 90% 会话；建议必须可执行（指明改哪里）', doneDef: '归因报告提交并同步界面走查事务互为印证', escalate: '数据口径与看板对不上时先对齐口径再出结论' } },
  { id: 'TC-610', title: '自助界面文案多端校对', desc: '校对自助界面在移动端 / 网页端的文案一致性。', reqCaps: ['design', 'content'], est: '1 人日', dl: '06-03', status: 'doing', by: 'U-1318', progress: 45, assignBy: 'ai',
    src: '阶段目标 · 自助途中流失率 ≤ 12%',
    six: { why: '两端文案不一致会让用户在跨端切换时迷失，加剧途中流失。', goal: '逐屏校对自助界面移动端 / 网页端文案，消除不一致。', deliver: '文案不一致清单 + 修正后文案', accept: '两端全部屏幕过一遍；不一致项全部修正', deps: '网页端改版后的最新页面（中途变更）', context: '移动端 8 屏已校完；网页端改版中途合入，待校屏数增至 14 屏（已延期至 06-10）', scope: '只校对文案一致性；不改交互与视觉', constraints: '以移动端已校口径为基准；修正后文案过一遍品牌语言规范', doneDef: '不一致清单 + 修正后文案提交多端同步更新', escalate: '网页端再次改版导致范围继续扩大时，上报重估工作量' },
    ext: { to: '06-10', reason: '网页端改版中途合入，待校屏数由 6 屏增至 14 屏，工作量超出预估' },
    report: { mode: 'delay', time: '06-02 18:40', raw: '移动端 8 屏已全部校对完成，修正 9 处不一致。网页端因改版中途合入，待校屏数从 6 屏增至 14 屏，工作量超出预估。计划下周三前完成剩余校对。',
      conclusion: '延期至 06-10 · 当前 45%', aiNote: 'AI 仅做结构化整理，未改动事实表述',
      sections: [
        { t: '已完成内容', icon: 'circle-check', items: ['移动端 8 屏已全部校对完成，修正 9 处不一致'] },
        { t: '延期原因', icon: 'alarm-clock', items: ['网页端因改版中途合入，待校屏数从 6 屏增至 14 屏，工作量超出预估'] },
        { t: '延期后安排', icon: 'calendar', items: ['计划下周三（06-10）前完成剩余 14 屏校对'] },
      ] } },

  /* checking 样板：人回填完成后自动进入 AI 验收，无任何人工确认动作 */
  { id: 'TC-605', title: '客服自助周报撰写', desc: '综合本周自助率与人工工单量，撰写面向管理者的周报。', reqCaps: ['content', 'service'], est: '0.5 人日', dl: '06-02', status: 'checking', by: 'U-1318', progress: 100, assignBy: 'self',
    src: '阶段目标 · 阶段验收输入',
    six: { why: '阶段验收需要面向管理者的自助化进展汇报作为输入。', goal: '综合本周自助率 / 工单量 / 风险，写成一页周报。', deliver: '一页周报（自助率 · 工单量 · 风险 · 下周计划）', accept: '数据与看板一致；风险有应对措施', deps: '本周自助率看板数据（已就绪）', context: '本周自助率 66.8% 等看板数据已就绪；报告面向管理者', scope: '一页周报；不含专项归因分析', constraints: '数据与看板一致；风险必须带应对措施', doneDef: '周报提交阶段验收材料库', escalate: '看板数据存疑时先与数据侧核对，不带病出稿' },
    report: { mode: 'done', time: '06-02 11:20', raw: '周报初稿完成，含自助率 66.8%、人工工单量环比 -9%、2 条风险及应对。数据已与看板核对一致。下周计划部分待补齐。',
      conclusion: '完成 · 验收核验中', aiNote: 'AI 仅做结构化整理，未改动事实表述',
      atts: [{ kind: 'file', name: '客服自助周报 v1.docx', meta: 'Word · 48KB', ai: '解析出自助率 66.8%、工单量环比 -9%、2 条风险及应对，与叙述一致', state: 'ok' }],
      sections: [
        { t: '完成内容', icon: 'circle-check', items: ['周报初稿完成，含自助率 66.8%、人工工单量环比 -9%', '含 2 条风险及应对措施'] },
        { t: '关键事实核验', icon: 'badge-check', items: ['数据已与看板核对一致'] },
        { t: '遗留事项', icon: 'list-todo', items: ['下周计划部分待补齐'] },
      ] },
    vrf: { state: 'checking', time: '06-02 11:21', note: '正对照验收标准逐条核验：数据与看板一致性 · 风险应对完整性；已解析附件 1 份。' } },

  /* blocked 样板：AI 读不了验收材料（内网链接需鉴权）→ 验收卡点，上报管理工作台 */
  { id: 'TC-607', title: '知识库检索命中率验证', desc: '对新归档知识条目做检索命中率验证，输出命中率报告。', reqCaps: ['service'], est: '0.5 人日', dl: '06-02', status: 'blocked', by: 'U-1042', progress: 100, assignBy: 'self',
    src: '阶段目标 · 自助答复知识覆盖率 ≥ 90%',
    six: { why: '新归档条目若检索命中不了，覆盖率提升就是纸面数字。', goal: '对本轮新归档条目做检索命中验证。', deliver: '命中率验证报告', accept: '整体命中率 ≥ 90%；报告含逐条命中明细', deps: '新归档条目（已就绪）', context: '新归档条目已入库；验证明细在内网测试平台', scope: '只验证检索命中率；不调整检索算法', constraints: '明细报告必须 AI 可读（外网可访问或直接附文件）', doneDef: '命中率报告过 AI 验收后归档', escalate: '命中率 < 90% 时连同未命中清单一并上报知识整编侧' },
    report: { mode: 'done', time: '06-02 17:10', raw: '命中率验证完成，整体命中率 91.4%。逐条明细报告放在内网测试平台，链接见附件。',
      conclusion: '完成 · AI 验收遇卡点', aiNote: 'AI 仅做结构化整理，未改动事实表述',
      atts: [{ kind: 'link', name: '内网测试平台 · 命中率明细报告', meta: 'qa.internal/report/8841', ai: '链接需要内网鉴权，AI 无法读取验证明细', state: 'fail' }],
      sections: [
        { t: '完成内容', icon: 'circle-check', items: ['命中率验证完成，整体命中率 91.4%'] },
        { t: '附件与链接 · AI 解析', icon: 'paperclip', items: ['内网测试平台 · 命中率明细报告 — 链接需要内网鉴权，AI 无法读取验证明细'] },
      ] },
    vrf: { state: 'blocked', time: '06-02 17:12', note: '验收材料为内网链接且需鉴权，AI 无法读取明细，命中率 91.4% 无法对照验收标准核验。', action: '卡点已上报管理工作台 · 待补充可访问材料或人工兑底验收' } },

  { id: 'TC-598', title: 'FAQ 知识条目归档', desc: '将本轮新增 FAQ 结构化归档至知识库。', reqCaps: ['service', 'content'], est: '1 人日', dl: '05-30', status: 'done', by: 'U-1318', progress: 100, assignBy: 'ai',
    src: '阶段目标 · 自助答复知识覆盖率 ≥ 90%',
    six: { why: '本轮人工会话中沉淀出新 FAQ，不归档则无法被自助答复命中。', goal: '将新增 FAQ 逐条结构化归档。', deliver: '知识库新增条目（含分类标签）', accept: '全部归档且可被检索命中', deps: '本轮 FAQ 清单（已就绪）', context: '本轮人工会话沉淀新 FAQ 22 条，清单已就绪', scope: '只归档本轮清单；历史 FAQ 治理不在本单', constraints: '逐条打分类标签；归档后必须可被检索命中', doneDef: '入库完成 + 命中验证通过', escalate: '与既有条目口径冲突时标记待裁决，不覆盖旧条目' },
    report: { mode: 'done', time: '05-30 16:05', raw: '已归档 22 条 FAQ 至知识库，全部打上分类标签。检索命中验证通过。',
      conclusion: '验收通过 · 05-30', aiNote: 'AI 仅做结构化整理，未改动事实表述',
      sections: [
        { t: '完成内容', icon: 'circle-check', items: ['已归档 22 条 FAQ 至知识库，全部打上分类标签'] },
        { t: '关键事实核验', icon: 'badge-check', items: ['检索命中验证通过'] },
      ] } },
  { id: 'TC-595', title: '自助化合规预案评审', desc: '组织自助化合规预案人工评审并回收意见。', reqCaps: ['service', 'risk'], est: '0.5 人日', dl: '05-29', status: 'failed', by: 'U-1305', progress: 40, assignBy: 'self',
    src: '阶段目标 · 敏感场景零合规事故',
    six: { why: '自助化预案上线前需过人工合规评审。', goal: '组织评审会并回收裁决意见。', deliver: '评审结论 + 意见清单', accept: '全部评审项有明确结论', deps: '合规部门评审排期（本周未能满足）', context: '预案文档与评审材料已备齐；合规评审须线下会审', scope: '只组织评审与回收意见；预案修订另立事务', constraints: '涉资金场景必须会审，不得改线上异步评审', doneDef: '评审结论 + 意见清单归档', escalate: '合规排期两次落空即失败收口并上报（本单已按此收口）' },
    report: { mode: 'fail', time: '05-29 17:30', raw: '合规部门本周无法排期，评审会两次约期均被取消。尝试过改线上异步评审，但涉资金场景合规要求必须会审。预案文档和评审材料已准备完成。',
      conclusion: '无法继续 · 前置依赖不满足', aiNote: 'AI 仅做结构化整理，未改动事实表述',
      sections: [
        { t: '失败原因', icon: 'x-circle', items: ['合规部门本周无法排期，评审会两次约期均被取消'] },
        { t: '已尝试方案', icon: 'route', items: ['尝试过改线上异步评审，但涉资金场景合规要求必须会审'] },
        { t: '已完成部分', icon: 'circle-check', items: ['预案文档和评审材料已准备完成（40%）'] },
      ] } },
];

/* 状态机元数据（泳道 / 状态徽章共用）。
   「待确认」已取消：人回填后直接进入 checking，由验收 AI 按事务验收标准自动核验，
   无需负责人 / 主创点「确认完成」；仅当 AI 读不了材料时转 blocked 卡点上报管理工作台。
   failed = 因客观原因无法继续，收口为最终状态。 */
const CLAIM_STATUS = {
  open:      { label: '待接单', c: 'var(--blue-primary)', bg: 'var(--blue-tint)',  icon: 'hand' },
  doing:     { label: '进行中', c: 'var(--ai)',           bg: 'var(--ai-soft)',    icon: 'loader-2', spin: true },
  checking:  { label: '进行中 · 验收', c: 'var(--ai)',      bg: 'var(--ai-soft)',    icon: 'scan-search' },
  blocked:   { label: '验收卡点', c: 'var(--warning)',    bg: 'var(--warning-bg)', icon: 'alert-triangle' },
  done:      { label: '已完成', c: 'var(--success)',      bg: 'var(--success-bg)', icon: 'circle-check' },
  failed:    { label: '失败收口', c: 'var(--danger)',     bg: 'var(--danger-bg)',  icon: 'x-circle' },
};
/* 泳道定义：第三道「AI 验收」容纳 checking + blocked（验收全自动，卡点才需人介入）；
   末道「已收口」同时容纳 done / failed（周报以「是否收口」为口径）。 */
const CLAIM_LANES = [
  { key: 'open',      statuses: ['open'] },
  { key: 'doing',     statuses: ['doing'] },
  { key: 'checking',  statuses: ['checking', 'blocked'], label: 'AI 验收', icon: 'scan-search', c: 'var(--ai)' },
  { key: 'closed',    statuses: ['done', 'failed'], label: '已收口', icon: 'archive', c: 'var(--success)' },
];

/* ---------- AI 结构化整理（纯函数 mock） ----------
   aiStructureCompletion(text, mode, extra)：把接单人的一段自然语言整理成结构化完成报告。
   原则（产品约束，同样适用于真实 AI 实现）：
     · 只做「分句 → 分桶归类」，逐句保留原表述，不改写、不扩写、不推断未述事实；
     · 原文保存在 report.raw，随报告存档可回查。
   mode：'done' 完成回填 | 'delay' 延期（extra.to 新截止）| 'fail' 无法继续。
   extra.atts：随回填提交的附件 / 链接（已由在线插件解析出 ai 摘要）——并入报告作为完成证据。
   进度不由人填：AI 根据叙述中「已完成事实」占比评估完成率（report.progress，人主观报进度失真）。
   ⚠后端契约：POST /api/claim-tasks/{id}/report { mode, raw, extra } → 结构化 report（服务端调 LLM，
     完成率由 LLM 对照事务验收标准评估，不接受前端传入）。 */
function aiStructureCompletion(text, mode, extra = {}) {
  const sents = String(text).split(/[。；;\n]+/).map(s => s.trim()).filter(Boolean);
  const b = { done: [], pending: [], cause: [], tried: [] };
  sents.forEach(s => {
    if (/尝试|试过|改用|换成|改线|沟通过|协调过/.test(s)) b.tried.push(s);                       // 尝试过的方案
    else if (/因为|由于|原因|卡在|阻塞|依赖|未到位|不满足|超出预估|超预估|无法排期|被取消|取消/.test(s)) b.cause.push(s); // 原因 / 阻塞
    else if (/^(待|计划|预计|下周|剩余|还差|尚未|未完成)/.test(s) || /待补|剩余|待齐|待确认/.test(s)) b.pending.push(s); // 待办 / 安排
    else b.done.push(s);                                                                        // 已完成事实
  });
  /* AI 评估完成率（mock）：已完成事实句 ÷ 全部事实句，收敛到 5% 步长；真实实现 = LLM 对照验收标准逐条评估。 */
  const factN = b.done.length + b.pending.length + b.cause.length + b.tried.length || 1;
  const progress = mode === 'done' ? 100 : Math.max(5, Math.min(95, Math.round((b.done.length / factN) * 20) * 5));
  const sec = (t, icon, items) => items.length ? [{ t, icon, items }] : [];
  let sections, conclusion;
  if (mode === 'delay') {
    sections = [...sec('已完成内容', 'circle-check', b.done), ...sec('延期原因', 'alarm-clock', [...b.cause, ...b.tried]), ...sec('延期后安排', 'calendar', b.pending)];
    conclusion = `延期至 ${extra.to || '—'} · AI 评估完成 ${progress}%`;
  } else if (mode === 'fail') {
    sections = [...sec('失败原因', 'x-circle', b.cause), ...sec('已尝试方案', 'route', b.tried), ...sec('已完成部分', 'circle-check', b.done), ...sec('遗留事项', 'list-todo', b.pending)];
    conclusion = '无法继续 · 已收口';
  } else {
    sections = [...sec('完成内容', 'circle-check', b.done), ...sec('关键事实核验', 'badge-check', b.tried), ...sec('遗留事项', 'list-todo', [...b.pending, ...b.cause])];
    conclusion = '完成 · 转 AI 自动验收';
  }
  if (sections.length === 0) sections = [{ t: '完成内容', icon: 'circle-check', items: sents }];
  // 附件 / 链接：解析摘要作为独立证据分组并入报告（验收 AI 据此核验；state='fail' 会在验收时转卡点）
  const atts = (extra.atts || []).filter(a => a.state !== 'parsing');
  if (atts.length) sections.push({ t: '附件与链接 · AI 解析', icon: 'paperclip', items: atts.map(a => `${a.name} — ${a.ai}`) });
  return { mode, raw: text, conclusion, sections, progress, atts, aiNote: 'AI 仅做结构化整理，未改动事实表述', time: '刚刚' };
}

/* ---------- 接单前共创商定（纯函数 mock） ----------
   aiNegotiateSlip(text, draft)：接单人用自然语言说出自己理解的验收标准 / 工作内容 /
   人日 / 截止，AI 代表公司层面的项目管理口径做评估与【校正】：
     · 合理 → 生成「要素变更预览」；
     · 超出口径 → 校正后再给预览（f.adj=true + 理由）：
         ① 工作量：提出值超过原估 2 倍 → 按公司基准上限（原估 ×2）校正，补拆解才能再谈；
         ② 截止：超出本期收口（NEGO_WEEK_END）→ 校正到期内，更晚走延期流程。
   人只能采纳 / 不采纳 / 继续商量，【不支持手工改单】——产品约束，同样适用于真实实现。
   draft = 当前要素草稿 { goal, deliver, accept, est, dl }（含已采纳的历轮变更）。
   返回 { fields:[{key,label,from,to,why,adj}], note 合理性评注 }。
   ⚠后端契约：POST /api/claim-tasks/{id}/negotiate { text, draft } → 服务端 LLM 结合项目
   记忆库、规则库与阶段目标评估校正，返回同构变更预览；对话全文随接单写入项目记忆库。 */
const NEGO_WEEK_END = '06-07';   // 本期收口日（日历周口径，与 CURRENT_WEEK 同源）
function aiNegotiateSlip(text, draft) {
  const sents = String(text).split(/[。；;\n]+/).map(s => s.trim()).filter(Boolean);
  const fields = [];
  const push = (key, label, from, to, why, adj) => { if (to && to !== from) fields.push({ key, label, from, to, why, adj: !!adj }); };
  // ① 预估工作量：捕捉「x 人日 / x 天」；超出原估 2 倍 → 按公司基准校正
  const m1 = String(text).match(/(\d+(?:\.\d+)?)\s*(?:个)?\s*(?:人日|人天|天)/);
  if (m1) {
    const ask = parseFloat(m1[1]);
    const cur = parseFloat(draft.est);
    if (cur && ask > cur * 2) {
      const cap = Math.round(cur * 2 * 10) / 10;
      push('est', '预估工作量', draft.est, `${cap} 人日`, `你提出 ${ask} 人日，超过该类事务公司基准（原估 ${cur} 人日）的两倍，已按基准上限校正为 ${cap} 人日——如确有更多工作量，请补充具体拆解再商`, true);
    } else {
      push('est', '预估工作量', draft.est, `${m1[1]} 人日`, '按你的工作拆解重估，含校对与往返余量，未超出同类事务基准');
    }
  }
  // ② 截止日：捕捉「x月x日 / MM-DD」；超出本周收口 → 校正到周内
  const m2 = String(text).match(/(\d{1,2})\s*[月\-\/]\s*(\d{1,2})/);
  if (m2 && !(m1 && m1.index === m2.index)) {
    const d = `${String(m2[1]).padStart(2, '0')}-${String(m2[2]).padStart(2, '0')}`;
    if (d > NEGO_WEEK_END) {
      push('dl', '截止日', draft.dl, NEGO_WEEK_END, `你提出 ${d}，超出本期交付收口（${NEGO_WEEK_END}）——执行事务须在本期节奏内交付，已校正为 ${NEGO_WEEK_END}；更晚交付请接单后走延期流程`, true);
    } else {
      push('dl', '截止日', draft.dl, d, '在本期交付节奏内，与重估后的工作量匹配');
    }
  }
  // ③ 验收标准：提到验收 / 口径 / 才算完成的句子，逐句并入（不改写原表述）
  const acc = sents.filter(s => /验收|标准|算完成|才算|口径|抽检|质量/.test(s) && !/人日|人天|截止/.test(s));
  if (acc.length) push('accept', '验收标准', draft.accept, `${draft.accept}；${acc.join('；')}`, '吸收你提出的完成口径，验收 AI 将逐条核验');
  // ④ 交付物：提到交付 / 产出 / 输出的句子
  const del = sents.filter(s => /交付|产出|输出|附上|给到/.test(s) && !acc.includes(s) && !/人日|人天/.test(s));
  if (del.length) push('deliver', '交付物', draft.deliver, `${draft.deliver}；${del.join('；')}`, '并入你确认能给出的产出形态');
  // 兜底：未识别出量化要素 → 整段并入验收标准做共识记录，可继续细化
  if (!fields.length && sents.length) push('accept', '验收标准', draft.accept, `${draft.accept}；${sents.join('；')}`, '未识别出人日 / 截止等量化要素，先作为验收口径共识记录');
  // 合理性评注（AI 的判断，不是复读）：有校正项时优先说明校正
  const hasAdj = fields.some(f => f.adj);
  const hasEst = fields.some(f => f.key === 'est'), hasDl = fields.some(f => f.key === 'dl');
  let note;
  if (hasAdj) note = '你的部分诉求超出公司执行口径，我已按口径校正后生成预览（见标注）；如不认同，请补充具体理由继续商量。';
  else if (hasEst && !hasDl) note = '工作量调整合理；但截止日未同步变化——请确认现截止仍可达，或告诉我新的截止日。';
  else if (hasDl && !hasEst) note = '交付节奏可行，与本期目标不冲突；预估工作量未变，如实际投入有出入请继续修正。';
  else if (hasEst && hasDl) note = '工作量与截止自洽，与本期目标优先级不冲突，建议采纳。';
  else if (fields.length) note = '已按你的口径生成变更预览；与原验收标准冲突的部分，以本次商定为准。';
  else note = '没有读出需要变更的要素；可以说得更具体，比如预计花几个人日、什么时候能交、怎样算完成。';
  return { fields, note, time: '刚刚' };
}

/* 模拟上传附件预置（回填抽屉「上传附件」轮询取用）：ai = 在线插件解析出的证据摘要。
   ⚠后端契约：上传 POST /api/claim-tasks/{id}/attachments（任意格式）；服务端调解析插件
   （文档 / 表格 / 压缩包 / 外部链接抓取）产出 ai 摘要与 state，回写到完成情况。 */
const CLAIM_ATT_PRESETS = [
  { kind: 'file', name: '高频咨询归类表.xlsx', meta: 'Excel · 86KB', ai: '解析出 12 组归类、共 214 条问题，归类字段完整可入库' },
  { kind: 'file', name: '标准答复要点.docx', meta: 'Word · 132KB', ai: '解析出 12 组答复要点，格式符合知识库入库模板' },
  { kind: 'file', name: '走查截图包.zip', meta: 'ZIP · 18.4MB', ai: '解压出 23 张截图，均能与问题清单复现步骤对应' },
  { kind: 'file', name: '校订对照表.pdf', meta: 'PDF · 1.2MB', ai: '解析出 26 条校订对照，修改处均标注政策依据' },
];

/* AI 自动验收（纯函数 mock）：对照事务验收标准核验结构化报告 + 附件解析结果。
   规则：任一附件 state='fail'（AI 读不了）→ 卡点 blocked 并上报管理工作台；否则通过。
   ⚠后端契约：验收为服务端异步作业 POST /api/claim-tasks/{id}/verify，结果写 vrf 字段；
   验收通过的事实进入当周验收报告（buildClaimWeekReport）。 */
function aiAutoVerify(task, report) {
  const bad = (report.atts || []).find(a => a.state === 'fail');
  if (bad) return { state: 'blocked', time: '刚刚', note: `验收材料「${bad.name}」AI 无法读取（${bad.ai}），无法对照验收标准核验。`, action: '卡点已上报管理工作台 · 待补充可访问材料或人工兑底验收' };
  const attN = (report.atts || []).length;
  return { state: 'pass', time: '刚刚', note: `已对照验收标准「${(task.six && task.six.accept) || '—'}」逐条核验${attN ? `，并解析 ${attN} 份附件 / 链接作为证据` : ''}，验收通过；已计入当周验收报告。` };
}

/* 周报汇总（纯函数派生，不另造平行数据）：以各事务的结构化完成报告 + AI 验收结论为事实材料。
   ready = 全部事务收口（done/failed）→ 验收 AI 自动编写当周验收报告（无需人工确认完成）。
   ⚠后端契约：周报生成 POST /api/projects/{pid}/weeks/{week}/claim-report，输入 = 各事务 report + vrf。 */
function buildClaimWeekReport(tasks) {
  const c = { open: 0, doing: 0, checking: 0, blocked: 0, done: 0, failed: 0, delayed: 0 };
  tasks.forEach(t => { c[t.status]++; if (t.status === 'doing' && t.ext) c.delayed++; });
  const order = { done: 0, failed: 1, blocked: 2, checking: 3, doing: 4, open: 5 };
  const lines = [...tasks].sort((a, b) => order[a.status] - order[b.status]);
  return { counts: c, ready: c.open + c.doing + c.checking + c.blocked === 0, lines,
    facts: tasks.filter(t => t.report).map(t => ({ id: t.id, title: t.title, concl: t.report.conclusion })) };
}

/* 当前周口径（周报抽屉用；原定义在已合并的执行事务看板，随合并迁入本数据文件）。 */
const CURRENT_WEEK = '2026年06月第1周';
const shortWeek = (w) => (w || '').replace(/^\d{4}年/, '');

Object.assign(window, { CLAIM_TASKS, CLAIM_STATUS, CLAIM_LANES, CLAIM_AI_ROSTER, CLAIM_ATT_PRESETS, claimAiFor, aiStructureCompletion, aiNegotiateSlip, aiAutoVerify, buildClaimWeekReport, CURRENT_WEEK, shortWeek });

/* ============================================================
   ▼▼▼ 事务池深化（issue #413）新增数据 —— 全局前缀 TP_，与上方旧认领台数据并存 ▼▼▼
   ------------------------------------------------------------
   原生移植自灰度基线方案稿 413-taskpool/src/data.ts（TSX → 老 Babel 架构）。
   语义对齐 PRD #409 A1/A2/A3/B2/B3/R2 裁决：
     · 8 态状态机（terminated 为新增第 8 态）
     · 五大类 + 小类字典（A1 · master-data）
     · 交付物规格 / 结构化输入引用（A2）
     · 依赖边 DAG（A3 硬门槛 + 阻塞上浮）
     · 交互留痕轮次徽标（R2，详细时间线属 #415）
     · 终止单据 + AI 圈定待终止批量清单（B2/B3）
   旧 flow/negotiate 文件继续消费上方 CLAIM_* 全局；新 ClaimDesk 只用 TP_* 系列。
   ============================================================ */

/* ---------- 状态机（8 态，terminated 为新增第 8 态） ---------- */
const TP_STATUS_META = {
  waiting:    { label: '等待前置', icon: 'lock', c: 'var(--text-400)', bg: 'var(--neutral-bg)' },
  open:       { label: '待认领',   icon: 'hand', c: 'var(--blue-primary)', bg: 'var(--blue-tint)' },
  doing:      { label: '进行中',   icon: 'loader-2', c: 'var(--ai)', bg: 'var(--ai-soft)', spin: true },
  checking:   { label: '进行中 · 验收', icon: 'scan-search', c: 'var(--ai)', bg: 'var(--ai-soft)' },
  blocked:    { label: '验收卡点', icon: 'alert-triangle', c: 'var(--warning)', bg: 'var(--warning-bg)' },
  done:       { label: '已完成',   icon: 'check-circle-2', c: 'var(--success)', bg: 'var(--success-bg)' },
  failed:     { label: '失败',     icon: 'x-circle', c: 'var(--danger)', bg: 'var(--danger-bg)' },
  terminated: { label: '已终止',   icon: 'ban', c: 'var(--text-500)', bg: 'var(--neutral-bg)' },
};

/* 泳道定义：8 态归 5 道（进行中含 checking/blocked；已收口含 done/failed）+ 独立「已终止」第 8 态泳道 */
const TP_LANES = [
  { key: 'waiting', label: '等待前置', icon: 'lock', c: 'var(--text-400)', statuses: ['waiting'] },
  { key: 'open',    label: '待认领',   icon: 'hand', c: 'var(--blue-primary)', statuses: ['open'] },
  { key: 'doing',   label: '进行中',   icon: 'loader-2', c: 'var(--ai)', statuses: ['doing', 'checking', 'blocked'] },
  { key: 'done',    label: '已收口',   icon: 'check-circle-2', c: 'var(--success)', statuses: ['done', 'failed'] },
  { key: 'terminated', label: '已终止', icon: 'ban', c: 'var(--text-500)', statuses: ['terminated'] },
];

/* ---------- 两级分类：五大类 + 小类字典（A1 · master-data） ---------- */
const TP_BIG_CAT = {
  product:  { label: '产品', c: '#7C5CFC', bg: '#F1EDFF' },
  design:   { label: '设计', c: '#C0417A', bg: '#FCEBF3' },
  rd:       { label: '研发', c: '#2563EB', bg: '#E7EFFE' },
  resource: { label: '资源生产', c: '#C77A16', bg: '#FCF1DF' },
  ops:      { label: '运营/商务', c: '#0E9F6E', bg: '#E3F6EE' },
  other:    { label: '其他', c: '#64748B', bg: '#EEF1F5' },
};

/* 能力标签展示（描述完备性声明，非路由） */
const TP_CAP_LABEL = {
  product: '产品', analysis: '分析', data: '数据', design: '设计', rd: '研发',
  algo: '算法', content: '内容', ops: '运营', growth: '增长', service: '客服',
};

/* 小类字典种子（PRD 附录草案摘选，覆盖全部大类）：
   每条携带 交付物定义 + 验收模板 + 能力标签 + 正/反例。 */
const TP_SUBCATS = [
  { id: 'SC-PD-01', big: 'product', name: '需求分析与 PRD', deliverable: 'PRD / 需求文档',
    acceptTpl: ['六要素齐备', '验收标准可测', '范围边界明确'], caps: ['product'],
    goodEg: '「会话质检 PRD」含目标/范围/验收标准，一读即可拆解', badEg: '「优化一下客服系统」——无边界、无验收口径' },
  { id: 'SC-PD-02', big: 'product', name: '数据分析报告', deliverable: '分析报告 / 看板',
    acceptTpl: ['口径定义清晰', '结论有数据支撑'], caps: ['analysis', 'data'],
    goodEg: '「客服满意度归因分析」含口径说明与可执行结论', badEg: '「看看数据怎么样」——无口径无结论' },
  { id: 'SC-DS-01', big: 'design', name: '交互原型', deliverable: '可点击原型 / 交互稿',
    acceptTpl: ['覆盖核心流程', '状态完整（空态/错误态）'], caps: ['design', 'product'],
    goodEg: '「知识卡片编辑器原型」覆盖增删改与空态/错误态', badEg: '「画几个页面」——不明确覆盖范围' },
  { id: 'SC-DS-02', big: 'design', name: 'UI 视觉稿', deliverable: '视觉稿 / 切图',
    acceptTpl: ['遵循设计规范', '标注完整'], caps: ['design'],
    goodEg: '「知识库首页视觉稿」含标注与切图规格', badEg: '「配个色」——非端到端交付物' },
  { id: 'SC-RD-01', big: 'rd', name: '后端接口开发', deliverable: 'API + 测试 + 文档',
    acceptTpl: ['契约先行', '测试通过', '无回归'], caps: ['rd'],
    goodEg: '「知识检索 API」契约先行、测试随交付、无回归', badEg: '「加个接口」——无契约无测试口径' },
  { id: 'SC-RD-02', big: 'rd', name: '前端页面开发', deliverable: '可运行页面 + 测试',
    acceptTpl: ['按设计稿还原', '浏览器实测通过', '测试随交付'], caps: ['rd'],
    goodEg: '「知识卡片列表页」按稿还原、浏览器实测通过', badEg: '「随便写个页面」——无还原基准' },
  { id: 'SC-RD-03', big: 'rd', name: '数据模型与迁移', deliverable: '迁移脚本 + 模型',
    acceptTpl: ['真库 upgrade/downgrade 往返通过'], caps: ['rd', 'data'],
    goodEg: '「知识条目表迁移」真库往返通过', badEg: '「改下表结构」——无往返验证' },
  { id: 'SC-RD-04', big: 'rd', name: '集成联调', deliverable: '联调通过记录',
    acceptTpl: ['端到端场景全绿（跨事务集成验证落点）'], caps: ['rd'],
    goodEg: '「检索链路端到端联调」多前置汇合、全绿', badEg: '「联调一下」——无场景清单' },
  { id: 'SC-RS-01', big: 'resource', name: '文案内容', deliverable: '成稿文案',
    acceptTpl: ['符合品牌语言', '事实核对'], caps: ['content'],
    goodEg: '「知识库上线公告文案」品牌语言、事实已核', badEg: '「写点文字」——无受众无核对' },
  { id: 'SC-RS-02', big: 'resource', name: '外部资源采购', deliverable: '选型对比 + 采购单据',
    acceptTpl: ['候选横评可复核', '报价过财务审批'], caps: ['ops'],
    goodEg: '「路况源选型与采购」含 3 家横评与 OA 单据', badEg: '「买个服务」——无横评无审批口径' },
  { id: 'SC-RD-05', big: 'rd', name: '算法与数据工程', deliverable: '模型/管道 + 评估报告',
    acceptTpl: ['离线评估达标', '在线指标可观测'], caps: ['algo', 'data'],
    goodEg: '「异常检测模型迭代」附离线/在线评估结论', badEg: '「调下模型」——无评估基线' },
  { id: 'SC-OP-01', big: 'ops', name: '用户运营 SOP', deliverable: 'SOP 文档',
    acceptTpl: ['可执行', '有触发条件与话术'], caps: ['ops', 'service'],
    goodEg: '「客服升级 SOP」含触发条件与话术模板', badEg: '「做个运营方案」——不可执行' },
  { id: 'SC-OT-01', big: 'other', name: '兜底', deliverable: '按事务定义',
    acceptTpl: ['按事务验收标准'], caps: [],
    goodEg: '确无合适小类时的临时归类，须补录小类', badEg: '把有明确小类的事务丢进兜底' },
];

const tpSubById = (id) => TP_SUBCATS.find(s => s.id === id) || null;

/* ---------- 依赖边（DAG，A3）：from 是前置，to 是下游 ---------- */
const TP_DEPS = [
  { from: 'T-201', to: 'T-203' }, // 需求分析 → 交互原型
  { from: 'T-201', to: 'T-204' }, // 需求分析 → 数据模型
  { from: 'T-203', to: 'T-205' }, // 交互原型 → 前端页面
  { from: 'T-204', to: 'T-206' }, // 数据模型 → 后端接口
  { from: 'T-205', to: 'T-208' }, // 前端页面 → 集成联调
  { from: 'T-206', to: 'T-208' }, // 后端接口 → 集成联调
  { from: 'T-202', to: 'T-207' }, // 满意度分析 → 运营 SOP（前置被终止 → 下游阻塞上浮）
];

const tpPredecessorsOf = (id) => TP_DEPS.filter(e => e.to === id).map(e => e.from);
const tpSuccessorsOf = (id) => TP_DEPS.filter(e => e.from === id).map(e => e.to);

/* ---------- 项目上下文 ---------- */
const TP_PROJECT = { name: '客服知识中枢重构', pid: '210129', stage: '阶段二 · 知识中枢搭建（30 天窗）', stageRange: '07-01 → 07-30' };

/* ---------- 事务说明书字段分组（原「六要素」扩展为四组十三字段） ----------
   定位：事务说明书 = 拆解完成后派发给执行者（人 / AI 员工）的完整任务 Prompt，
         执行方仅凭说明书即可判断该采取什么行动、交付什么产出。
   四组：背景（为什么做）→ 任务定义（要做什么）→ 执行要求（怎么做）→ 完成与验收（怎么算完成）。
   每行：[six 字段 key, 展示名, lucide 图标]；render 侧按组渲染，缺失字段跳过（兼容旧数据）。
   ⚠后端契约：事务表 six(JSON) 字段扩展为下列 13 个 key；accept 以「；」分隔可测条目。 */
const TP_BRIEF_GROUPS = [
  { id: 'ctx', label: '背景 · 为什么做', rows: [
    ['why', '背景与动机', 'help-circle'],
    ['context', '现状与已有工作', 'history'],
  ] },
  { id: 'what', label: '任务定义 · 要做什么', rows: [
    ['what', '目标', 'target'],
    ['scope', '范围边界', 'frame'],
    ['deliver', '交付物', 'package'],
  ] },
  { id: 'how', label: '执行要求 · 怎么做', rows: [
    ['how', '建议路径', 'route'],
    ['constraints', '硬性约束', 'shield-check'],
    ['resources', '可用资源', 'folder-open'],
    ['est', '预估工作量', 'timer'],   // AI 拆解评估：人日 + 工时（1 人日 = 8 工时）
    ['dl', '截止', 'flag'],
  ] },
  { id: 'done', label: '完成与验收 · 怎么算完成', rows: [
    ['accept', '验收标准', 'clipboard-check'],
    ['doneDef', '完成定义', 'circle-check'],
    ['escalate', '卡点与升级', 'alert-triangle'],
  ] },
];

/* ---------- 事务种子数据（8 态样本：事务说明书 + 规格 + 输入 + 交互 + 终止） ----------
   six = 事务说明书 13 字段（历史字段名沿用 six，避免全站 breaking 改名）：
     why 背景与动机 / context 现状与已有工作 / what 目标 / scope 范围边界 / deliver 交付物 /
     how 建议路径 / constraints 硬性约束 / resources 可用资源 / est 预估工作量（AI 拆解评估）/ dl 截止 /
     accept 验收标准（「；」分隔可测条目）/ doneDef 完成定义 / escalate 卡点与升级 */
const TP_TASKS = [
  {
    id: 'T-201', title: '会话质检知识库需求分析与 PRD',
    desc: '梳理客服会话质检场景，产出可拆解的知识中枢 PRD。',
    subCatId: 'SC-PD-01', status: 'done', exec: 'ai', byName: '拆解 Skill · 需求分析', bySub: 'AI 员工 · 已验收', progress: 100,
    six: {
      why: '客服知识分散、复用率低，需统一知识中枢承载会话质检规则',
      what: '输出会话质检知识库 PRD，含知识条目模型、检索场景、验收口径',
      deliver: 'PRD 文档一份（含知识条目模型 + 3 类检索场景）',
      accept: '六要素齐备；验收标准可测；范围边界明确',
      context: '现有质检规则散落在 3 份旧文档与客服口头经验里，无统一模型；项目文档「客服体验战略要点」已明确知识中枢定位',
      scope: '只覆盖会话质检知识场景；不含质检打分引擎与工单系统改造',
      constraints: '遵循公司 PRD 模板；术语与《客服域词表》一致；投入不超过 1 人周',
      resources: '既有质检规则文档 / 2 名客服主管访谈窗口 / 竞品对标素材库',
      doneDef: 'PRD 定稿提交项目文档库并通知项目负责人，可直接进入拆解即为完成',
      escalate: '访谈发现质检口径与战略要点冲突时，暂停成稿并上报项目负责人裁决',
      how: '调研既有质检规则 + 访谈 2 名客服主管 + 竞品对标',
      est: '2 人日 · 16 工时',
      dl: '2026-07-03（周五）18:00',
    },
    spec: { type: '文档', format: 'Markdown / PRD', count: '1 份', note: '缺省继承小类模板，拆解时未覆写' },
    inputs: [
      { kind: 'doc', ref: 'DOC-战略-07', label: '客服体验战略要点（项目文档）', ready: true },
    ],
    interaction: { rounds: 2, cap: 10, overLimit: false, channels: ['human'], lastAt: '07-02 14:20',
      /* 逐轮交互留痕（R2）：rounds 为计轮口径（澄清往返计轮），log 为全部消息明细。⚠后端契约：GET /api/exec-tasks/{id}/interactions */
      log: [
        { at: '07-01 15:30', from: 'ai', who: '拆解 Skill · 需求分析', text: 'PRD 草稿已成形。两处需人工确认：① 质检维度是否包含情绪识别；② 知识条目分类沿用客服现行两级分类还是新建体系？' },
        { at: '07-01 16:10', from: 'human', who: '黄世彪', text: '情绪识别本期不做，写入范围边界；分类沿用现行两级分类，避免迁移成本。' },
        { at: '07-02 11:40', from: 'ai', who: '拆解 Skill · 需求分析', text: '按口径更新完毕。数据字典章节新增标签层级约束（两级、一级 ≤ 12 个），请确认后定稿。' },
        { at: '07-02 14:20', from: 'human', who: '黄世彪', text: '确认无误，定稿归档。后续 T-204 数据模型以本 PRD 数据字典为准。' },
      ] },
  },
  {
    id: 'T-202', title: '客服满意度归因分析报告',
    desc: '分析近 30 天满意度波动归因，为知识中枢优先级排序提供依据。',
    subCatId: 'SC-PD-02', status: 'terminated', exec: 'human', byName: '苏婧', bySub: '共创 · 执行中被终止', progress: 40,
    six: {
      why: '满意度归因为知识条目优先级提供输入',
      what: '产出满意度归因分析报告，定位 Top3 拉低满意度的场景',
      deliver: '分析报告 1 份 + 归因看板',
      accept: '口径定义清晰；结论有数据支撑',
      context: '近 30 天满意度下滑 4.2pp 未定位主因；会话日志与评分数据已在数仓可取',
      scope: '只做归因分析与优先级建议；不做整改方案与落地',
      constraints: '数据口径以数仓正式表为准；使用公司分析报告模板',
      resources: '满意度评分表 / 会话日志 / BI 看板搭建权限',
      doneDef: '报告 + 看板链接提交项目文档库，归因结论同步知识条目优先级排序',
      escalate: '数据口径与数据平台冲突时，先对齐口径再出结论',
      how: '拉取满意度评分与会话日志，做维度下钻',
      est: '1.5 人日 · 12 工时',
      dl: '2026-07-03（周五）18:00',
    },
    spec: { type: '报告 + 看板', format: 'PDF + 在线看板', count: '1 份报告 + 1 个看板' },
    inputs: [],
    interaction: { rounds: 3, cap: 10, overLimit: false, channels: ['human'], lastAt: '07-02 18:05',
      log: [
        { at: '07-01 10:20', from: 'ai', who: '执行协作 AI', text: '底稿已列出近 30 天满意度波动的 5 个候选归因方向。三渠道评分口径不一致，归因前是否先做口径对齐？' },
        { at: '07-01 11:05', from: 'human', who: '苏婧', text: '先对齐口径再归因，用上月评分口径统一文档的换算表。' },
        { at: '07-02 09:30', from: 'ai', who: '执行协作 AI', text: '口径对齐完成，初步归因显示物流时效与自助答复命中率为主因。需调取工单明细做交叉验证，请确认数据权限。' },
        { at: '07-02 10:15', from: 'human', who: '苏婧', text: '权限已开通，注意脱敏字段不入报告。' },
        { at: '07-02 17:50', from: 'ai', who: '执行协作 AI', text: '收到终止通知：归因改由数据平台统一口径承接。当前完成度 40%，半成品（口径对齐表 + 初步归因草稿）已回传归档。' },
        { at: '07-02 18:05', from: 'human', who: '苏婧', text: '确认终止收口，半成品归档执行记录。' },
      ] },
    termination: {
      reason: '战略侧调整：满意度归因改由数据平台统一口径承接，本事务不再有意义',
      sourceKind: 'opinion', sourceRef: 'OP-338（意见池拍板）',
      /* 终止溯源单据（评审：关联源可点开回看，内容与意见池拍板同口径，方便追溯是哪次动作导致终止）。
         ⚠后端契约：GET /api/opinions/{id}/decision → 本结构（与意见池拍板单据同源，非冗余存储） */
      source: {
        id: 'OP-338', kind: 'opinion', title: '满意度归因口径归属',
        gate: '意见池拍板 · 人审闸门',
        opinions: '4 条意见 · 2 名 AI 员工 + 2 名成员',
        divergence: '口径维护归属：项目内自建归因 vs 数据平台统一承接',
        options: [
          { name: 'A · 数据平台统一口径承接', picked: true,  note: '归因与口径维护集中到数据平台，避免双轨重复建设' },
          { name: 'B · 项目内继续自建归因', picked: false, note: '响应快，但与平台口径长期双轨、维护成本高' },
        ],
        reason: '数据平台已立项统一口径专项，项目内自建将形成双轨与重复建设；采纳 A，并回应 B 的响应速度顾虑（平台承诺口径变更 T+2 内响应）。',
        decidedBy: '张明（项目集负责人）', decidedAt: '07-02 16:40',
        impact: '本项目 2 条在途事务受影响：T-202 满意度归因分析（终止收口）；T-207 客服知识运营 SOP（输入引用失效，自动阻塞上浮）。',
      },
      progressFeedback: '已完成数据拉取与维度框架（40%），归因结论未成稿',
      halfDone: '半成品：满意度维度下钻中间表 + 分析框架草稿（保留供重拆复用）',
      confirmedAt: '07-02 18:30',
    },
  },
  {
    id: 'T-203', title: '知识卡片编辑器交互原型',
    desc: '设计知识条目增删改查的交互原型，覆盖空态与错误态。',
    subCatId: 'SC-DS-01', status: 'doing', exec: 'human', byName: '苏婧', bySub: '共创 · 主动接单', progress: 55,
    six: {
      why: '知识条目录入是知识中枢的日常入口，交互需高效且防错',
      what: '产出知识卡片编辑器交互原型，覆盖增删改查 + 批量导入',
      deliver: '可点击交互原型（覆盖核心流程 + 空态/错误态）',
      accept: '覆盖核心流程；状态完整（空态/错误态）',
      context: 'PRD（T-201）已定义知识条目模型与 3 类检索场景；v3 组件库可直接复用',
      scope: '覆盖增删改查 + 批量导入交互；不含视觉规范重制与后端联调',
      constraints: '复用 v3 组件库不新造组件；交互稿需标注状态流转',
      resources: 'T-201 PRD / v3 组件库 / 既有编辑器原型参考',
      doneDef: '可点击原型链接提交评审，评审通过后归档项目文档库',
      escalate: 'PRD 场景与组件库能力冲突（如批量导入无现成组件）时，停下与设计负责人确认',
      how: '基于 PRD 场景绘制，复用 v3 组件库',
      est: '2 人日 · 16 工时',
      dl: '2026-07-10（周五）18:00',
    },
    spec: { type: '交互原型', format: '可点击 HTML 原型', count: '1 套（含 3 个核心页）', note: '拆解时覆写：份数由 1 页改为 3 核心页' },
    inputs: [
      { kind: 'task', ref: 'T-201', label: '会话质检 PRD（前置 T-201 交付物 · 已回填）', ready: true },
    ],
    interaction: { rounds: 4, cap: 10, overLimit: false, channels: ['human'], lastAt: '07-03 10:12',
      log: [
        { at: '07-02 09:40', from: 'human', who: '苏婧', text: '列表页与编辑抽屉的底稿先出一版，空态文案我来定。' },
        { at: '07-02 10:30', from: 'ai', who: '执行协作 AI', text: '底稿已生成：列表 + 编辑抽屉 + 删除确认。错误态缺失字段拟用现行表单规范的行内提示，是否沿用？' },
        { at: '07-02 11:00', from: 'human', who: '苏婧', text: '沿用表单规范。另外补一个批量导入入口的占位，和 T-211 导入工具对齐。' },
        { at: '07-02 15:20', from: 'ai', who: '执行协作 AI', text: '批量导入入口已加。标签选择器超过两级会破坏布局——PRD 约束两级以内，原型按两级实现，确认？' },
        { at: '07-02 15:45', from: 'human', who: '苏婧', text: '按两级实现，正确。' },
        { at: '07-03 09:50', from: 'ai', who: '执行协作 AI', text: '版本历史面板初稿完成，回滚交互有两个方案（就地回滚 / 生成新版本），已在原型里做成可切换，等你走查。' },
        { at: '07-03 10:12', from: 'human', who: '苏婧', text: '走查完选方案二（生成新版本），保留操作留痕。剩余空态与错误态本周内补完。' },
      ] },
  },
  {
    id: 'T-204', title: '知识条目数据模型与迁移',
    desc: '设计知识条目/标签/版本表并产出迁移脚本。',
    subCatId: 'SC-RD-03', status: 'doing', exec: 'ai', byName: '外部 AI · 数据模型', bySub: 'AI 员工 · 自动承接', progress: 30,
    six: {
      why: '知识条目需结构化存储与版本管理',
      what: '设计条目/标签/版本三表，产出可往返迁移脚本',
      deliver: '迁移脚本 + 数据模型说明',
      accept: '真库 upgrade/downgrade 往返通过',
      context: 'PRD 数据字典已定稿；现库无知识条目相关表，属全新建模',
      scope: '含条目/标签/版本三表与迁移脚本；不含检索索引与缓存设计',
      constraints: '遵循既有 Alembic 迁移规范；字段命名对齐数据字典；禁止破坏性变更',
      resources: 'PRD 数据字典 / staging 库 / 迁移规范文档',
      doneDef: '迁移脚本合入主干、staging 跑通往返，模型说明入项目文档库',
      escalate: '字典字段无法落库（类型/约束冲突）时，回报拆解侧修订字典',
      how: '基于 PRD 数据字典建模，遵循既有迁移规范',
      est: '1 人日 · 8 工时',
      dl: '2026-07-10（周五）18:00',
    },
    spec: { type: '迁移脚本', format: 'Alembic 迁移 + 模型 py', count: '1 组迁移' },
    inputs: [
      { kind: 'task', ref: 'T-201', label: '会话质检 PRD（前置 T-201 交付物 · 已回填）', ready: true },
    ],
    interaction: { rounds: 5, cap: 10, overLimit: false, channels: ['a2a'], lastAt: '07-03 09:40' },
  },
  {
    id: 'T-205', title: '知识卡片列表页前端开发',
    desc: '按交互原型实现知识卡片列表页与编辑抽屉。',
    subCatId: 'SC-RD-02', status: 'waiting', exec: null, progress: 0,
    six: {
      why: '承载知识条目的浏览与管理入口',
      what: '实现知识卡片列表页 + 编辑抽屉，按设计稿还原',
      deliver: '可运行页面 + 组件测试',
      accept: '按设计稿还原；浏览器实测通过；测试随交付',
      context: '交互原型（T-203）评审通过后启动；接口契约由 T-206 提供',
      scope: '列表页 + 编辑抽屉；不含批量导入页与权限管理',
      constraints: '按设计稿 1:1 还原；React + v3 组件库；不引入新依赖',
      resources: 'T-203 原型 / v3 组件库 / OpenAPI 接口契约',
      doneDef: '页面合入主干并部署预发，浏览器实测记录随交付归档',
      escalate: '接口契约变更或设计稿缺状态时，先对齐再继续，不自行脑补',
      how: '复用 v3 组件库，接列表/详情接口',
      est: '3 人日 · 24 工时',
      dl: '2026-07-17（周五）18:00',
    },
    spec: { type: '可运行页面', format: 'React 页面 + Vitest', count: '1 页 + 测试' },
    inputs: [
      { kind: 'task', ref: 'T-203', label: '知识卡片编辑器交互原型（前置 T-203 · 执行中未验收）', ready: false },
    ],
    interaction: { rounds: 0, cap: 10, overLimit: false, channels: [], lastAt: '—' },
    note: '前置 T-203 尚未验收通过，暂不可认领/派发',
  },
  {
    id: 'T-206', title: '知识检索后端接口开发',
    desc: '实现知识条目检索、标签过滤、分页接口。',
    subCatId: 'SC-RD-01', status: 'waiting', exec: null, progress: 0,
    six: {
      why: '前端与 A2A 均需稳定的检索契约',
      what: '实现检索/过滤/分页 API，契约先行',
      deliver: 'API + 测试 + 接口文档',
      accept: '契约先行；测试通过；无回归',
      context: '数据模型（T-204）验收后启动；A2A 问答对接（T-210）也依赖本契约',
      scope: '检索/过滤/分页三组接口；不含问答语义检索与权限体系',
      constraints: '契约先行（OpenAPI 定稿再实现）；FastAPI + pytest；P95 < 200ms',
      resources: 'T-204 数据模型 / 既有接口规范 / 压测环境',
      doneDef: '接口部署预发 + OpenAPI 文档发布，并通知前端与 A2A 对接方',
      escalate: '性能不达标或模型缺字段时上报，不擅自改表',
      how: '基于数据模型定义 OpenAPI 契约后实现',
      est: '2.5 人日 · 20 工时',
      dl: '2026-07-17（周五）18:00',
    },
    spec: { type: 'API', format: 'FastAPI 路由 + pytest + OpenAPI', count: '1 组接口' },
    inputs: [
      { kind: 'task', ref: 'T-204', label: '知识条目数据模型（前置 T-204 · 执行中未验收）', ready: false },
    ],
    interaction: { rounds: 0, cap: 10, overLimit: false, channels: [], lastAt: '—' },
    note: '前置 T-204 尚未验收通过，暂不可认领/派发',
  },
  {
    id: 'T-207', title: '客服知识运营 SOP',
    desc: '沉淀知识条目的日常维护与升级 SOP。',
    subCatId: 'SC-OP-01', status: 'waiting', exec: null, progress: 0,
    six: {
      why: '知识中枢需持续运营维护，避免上线即腐化',
      what: '产出知识维护/升级 SOP，含触发条件与话术',
      deliver: 'SOP 文档',
      accept: '可执行；有触发条件与话术',
      context: '依赖满意度归因结论（T-202，已终止）确定维护优先级——当前输入缺失',
      scope: '日常维护/升级 SOP；不含培训与考核制度',
      constraints: '每步有触发条件与话术；使用 Markdown SOP 模板',
      resources: '归因结论（待重拆补齐）/ 既有客服 SOP 范本',
      doneDef: 'SOP 定稿入项目文档库并同步客服运营组',
      escalate: '输入缺失期间不启动；等待重拆改挂后再领',
      how: '基于满意度归因结论定维护优先级',
      est: '1 人日 · 8 工时',
      dl: '2026-07-24（周五）18:00',
    },
    spec: { type: 'SOP 文档', format: 'Markdown', count: '1 份' },
    inputs: [
      { kind: 'task', ref: 'T-202', label: '满意度归因分析（前置 T-202 · 已终止）', ready: false },
    ],
    interaction: { rounds: 1, cap: 10, overLimit: false, channels: ['human'], lastAt: '07-02 16:00',
      log: [
        { at: '07-02 15:40', from: 'ai', who: '执行协作 AI', text: '前置 T-202 已终止，本事务的输入引用失效，已自动阻塞并上浮。等待重拆改挂后重新排期。' },
        { at: '07-02 16:00', from: 'human', who: '黄世彪', text: '收到。待满意度归因改由数据平台承接后，更新输入引用再解锁。' },
      ] },
    note: '前置 T-202 已终止，本事务自动阻塞并上浮，等待重拆改挂',
    blockedNote: '前置事务已终止',
  },
  {
    id: 'T-208', title: '知识中枢检索链路集成联调',
    desc: '跨前端/后端/数据模型的端到端检索链路集成验证。',
    subCatId: 'SC-RD-04', status: 'waiting', exec: null, progress: 0,
    six: {
      why: '多事务汇合处需独立集成验证，保证端到端可用',
      what: '对检索链路做端到端集成联调，全场景验证',
      deliver: '联调通过记录（含端到端场景清单）',
      accept: '端到端场景全绿',
      context: '前端（T-205）、接口（T-206）、模型（T-204）三线汇合处，需独立端到端验证',
      scope: '检索链路端到端功能场景；不含性能压测与安全测试',
      constraints: '场景清单先评审后执行；在预发环境执行',
      resources: '预发环境 / 三个前置事务交付物 / 场景清单模板',
      doneDef: '联调报告（全绿）入库，项目负责人确认后阶段方可收口',
      escalate: '任一场景红灯且 2 轮内无法修复，升级项目负责人协调',
      how: '串联前端页面 + 后端接口 + 数据模型',
      est: '2 人日 · 16 工时',
      dl: '2026-07-24（周五）18:00',
    },
    spec: { type: '联调记录', format: '联调报告 + 场景清单', count: '1 份', note: 'A4：跨事务集成验证独立成事务，依赖多个前置' },
    inputs: [
      { kind: 'task', ref: 'T-205', label: '知识卡片列表页（前置 T-205 · 等待前置）', ready: false },
      { kind: 'task', ref: 'T-206', label: '知识检索接口（前置 T-206 · 等待前置）', ready: false },
    ],
    interaction: { rounds: 0, cap: 10, overLimit: false, channels: [], lastAt: '—' },
    note: '依赖多个前置（T-205 / T-206），均未就绪',
  },
  {
    id: 'T-209', title: '知识库上线公告文案',
    desc: '撰写知识中枢上线公告与内部通知文案。',
    subCatId: 'SC-RS-01', status: 'open', exec: null, progress: 0,
    /* 接单预处理产物（点「我接单」时接口已自动完成）：AI 包办 / 需人完成 的人机分工 + 底稿。
       ⚠后端契约：POST /api/exec-tasks/{id}/claim 响应即含本结构（aiDone/aiWill/humanTodo/draft）。 */
    claimPlan: {
      aiDone: [
        '已按事务说明书起草公告 / 内部通知两版骨架（价值表述留人工槽位）',
        '已从 PRD 提取时间 / 范围 / 入口关键信息并逐项标注出处',
        '已对照品牌语言规范 v2 生成用语对照表',
      ],
      aiWill: [
        '人工定稿后自动排版两版格式并做事实核对（与 PRD 比对）',
        '通过后提交运营发布排期，并按完成定义通知相关方',
      ],
      humanTodo: [
        { id: 'h1', t: '补写公告中的业务价值表述（底稿已留槽位）', why: '面向用户的价值口径与语气需人工把关' },
        { id: 'h2', t: '确认上线时间与入口信息可对外发布', why: '发布口径属制度保留人工确认点' },
        { id: 'h3', t: '选定内部通知的签署人与发送范围', why: '组织信息 AI 无权限决定' },
      ],
      draft: { name: '上线公告初稿 v0.1（AI 起草）', type: '文案底稿', format: 'Markdown',
        body: '# 知识中枢上线公告（初稿）\n\n【业务价值表述 · 待人工补写】\n\n上线时间：{PRD §6 · 阶段二末}\n覆盖范围：知识条目管理（检索 / 编辑 / 归档）\n入口：客服工作台 → 知识中枢\n\n——以下为内部通知版骨架——\n签署人：{待人工选定}\n发送范围：{待人工选定}' },
    },
    six: {
      why: '上线需对内对外同步，降低认知成本',
      what: '产出上线公告 + 内部通知两版文案',
      deliver: '成稿文案 2 版',
      accept: '符合品牌语言；事实核对',
      context: '知识中枢预计阶段二末上线；品牌语言规范 v2 已发布',
      scope: '上线公告 + 内部通知两版；不含推广素材与 FAQ',
      constraints: '符合品牌语言规范 v2；时间/范围/入口等关键信息与 PRD 一致',
      resources: 'T-201 PRD / 品牌语言规范 v2 / 历史公告范本',
      doneDef: '两版文案过事实核对后提交运营发布排期',
      escalate: '上线时间未定稿前仅备稿不发布',
      how: '基于 PRD 与运营节奏撰写',
      est: '0.5 人日 · 4 工时',
      dl: '2026-07-24（周五）18:00',
    },
    spec: { type: '文案', format: '纯文本', count: '2 版' },
    inputs: [],
    interaction: { rounds: 0, cap: 10, overLimit: false, channels: [], lastAt: '—' },
  },
  {
    id: 'T-210', title: '外部 AI 智能问答对接（澄清多轮）',
    desc: '将检索能力对接外部问答 Agent，A2A 会话已多轮澄清。',
    subCatId: 'SC-RD-01', status: 'checking', exec: 'ai', byName: '外部 AI · 6699', bySub: 'AI 员工 · 验收中', progress: 100,
    six: {
      why: '复用外部问答能力，快速补齐智能问答',
      what: '对接外部问答 Agent，打通检索到问答的链路',
      deliver: '对接联调记录 + A2A 会话留痕',
      accept: '端到端问答可用；回答带证据出处',
      context: '外部问答 Agent 能力已验证；检索契约以 T-206 的 OpenAPI 为准',
      scope: '检索→问答链路打通与联调；不含问答模型调优',
      constraints: 'A2A 会话 ≤ 10 轮；schema 对齐全留痕；回答必须带证据出处',
      resources: 'T-201 PRD / 检索契约 / A2A 会话通道与人工监看',
      doneDef: '联调记录 + 会话留痕归档，端到端演示通过',
      escalate: '轮次逼近上限或 schema 无法对齐时，升级人工裁处',
      how: 'A2A 会话对齐 schema，人全程监看',
      est: '1 人日 · 8 工时',
      dl: '2026-07-17（周五）18:00',
    },
    spec: { type: '对接记录', format: '联调报告 + 会话日志', count: '1 份' },
    inputs: [
      { kind: 'task', ref: 'T-201', label: '会话质检 PRD（前置 T-201 · 已回填）', ready: true },
    ],
    interaction: { rounds: 9, cap: 10, overLimit: false, channels: ['a2a', 'human'], lastAt: '07-03 11:05' },
    note: 'A2A 已 9 轮澄清，接近 10 轮上限',
    a2aSessionId: 'A2A-2026-0011',
  },
  {
    id: 'T-211', title: '知识条目批量导入工具（久攻不下）',
    desc: '外部 AI 承接的批量导入工具，多轮澄清仍未达成验收。',
    subCatId: 'SC-RD-02', status: 'blocked', exec: 'ai', byName: '外部 AI · 6699', bySub: 'AI 员工 · 卡点', progress: 100,
    six: {
      why: '存量知识需批量迁入知识中枢',
      what: '实现批量导入工具，支持 Excel/CSV 与去重',
      deliver: '可运行工具 + 测试',
      accept: '导入准确率≥99%；去重正确；测试随交付',
      context: '存量知识约 12,000 条散落 Excel/CSV；数据模型（T-204）尚未验收',
      scope: 'Excel/CSV 导入 + 去重；不含在线编辑与增量同步',
      constraints: '导入准确率 ≥ 99%；去重规则先书面确认再实现；CLI 交付',
      resources: '存量知识样本包 / T-204 模型草案 / 去重规则草案',
      doneDef: '工具 + 测试合入，样本包全量导入跑通并出核对报告',
      escalate: '已超 10 轮交互上限——按升级流程由人工裁处后再继续',
      how: 'A2A 会话对齐导入格式与去重规则',
      est: '1 人日 · 8 工时',
      dl: '2026-07-17（周五）18:00',
    },
    spec: { type: '工具', format: 'CLI + 测试', count: '1 个工具' },
    inputs: [
      { kind: 'task', ref: 'T-204', label: '知识条目数据模型（前置 T-204 · 未验收）', ready: false },
    ],
    interaction: { rounds: 11, cap: 10, overLimit: true, channels: ['a2a', 'human'], lastAt: '07-03 11:40' },
    note: '交互已达 11 轮超 10 轮上限，已升级人工裁处',
    blockedNote: '交互超限升级人工',
    a2aSessionId: 'A2A-2026-0009',
  },
];

/* AI 圈定待终止：圈定与挂起由 AI 执行官完成，批量确认统一在「管理工作台 · 介入工作台」
   terminate_confirm 闸门处置（见 pages_bx_awaiting.jsx AW_ITEMS 同源事项）；事务池不再持有该清单。
   ⚠后端契约：POST /api/task-pool/terminations/confirm 由介入工作台 resume 回灌后执行。 */

/* ---------- 阶段目标版本（执行事务池按版本查看） ----------
   版本标识口径（评审统一）：选择器只显示版本号 + 起止日期 + 周期，不用目标名称
   做标签（目标名称属项目主页目标域，事务池只需定位到哪一期）；goal 字段保留
   作上下游关联数据，不在选择器 UI 呈现：
     · current=true 的版本 = 当前执行中，事务取 TP_TASKS（可接单/回传/延期）；
     · 历史版本携带自己的 tasks 快照（只读），选中后回看该版本下每个事务的最终状态。
   版本号继承口径（评审）：阶段结项目标继承于中短期目标——主版本号＝所承接的
   中短期目标版本（mid），次版本号＝该目标下的阶段序号：如 v1.1 / v1.2 / v2.1。
   ⚠后端契约：GET /api/projects/{pid}/stage-goal-versions → [{ id, ver, mid, goal, range, days, current, note }]；
     GET /api/projects/{pid}/exec-tasks?version={id} → 该版本事务快照（历史版本只读）。 */
const TP_STAGE_VERSIONS = [
  { id: 'sv-3', ver: 'v1.3', mid: 'v1', goal: '知识中枢搭建', range: '2026-07-01 → 07-30', days: 30, current: true, note: '执行中' },
  {
    id: 'sv-2', ver: 'v1.2', mid: 'v1', goal: '客服自助化提升', range: '2026-06-01 → 06-30', days: 30, current: false, note: '已收口 · 达成率 92%',
    tasks: [
      { id: 'TH-101', title: '高频咨询自助知识梳理', desc: '聚类近 30 天高频咨询，核对归类并补全标准自助答复要点。',
        subCatId: 'SC-DS-01', status: 'done', exec: 'human', byName: '苏婧', bySub: '共创 · 已验收', progress: 100,
        six: { why: '自助答复知识覆盖率不足是自助率主要短板。', goal: '梳理 12 组高频咨询的标准自助答复。', deliver: '归类表 + 答复要点库', accept: '覆盖 12 组高频问题；可直接入库', est: '2 人日 · 16 工时', dl: '2026-06-12（周五）18:00' },
        interaction: { rounds: 4, cap: 10, overLimit: false, channels: ['human'], lastAt: '06-11 16:20',
          log: [
            { at: '06-09 10:00', from: 'ai', who: '执行协作 AI', text: 'AI 聚类出的 12 组高频咨询已生成归类底稿，其中 3 组与现有知识条目疑似重复，需人工裁决合并或独立。' },
            { at: '06-09 14:30', from: 'human', who: '苏婧', text: '2 组合并、1 组独立保留（场景不同）。' },
            { at: '06-10 11:20', from: 'ai', who: '执行协作 AI', text: '答复要点库初稿完成，涉退款口径的 2 条按规则标红等人工复核。' },
            { at: '06-11 15:00', from: 'human', who: '苏婧', text: '退款口径按最新政策改写完毕，其余通过。' },
            { at: '06-11 16:20', from: 'ai', who: '执行协作 AI', text: '归类表 + 答复要点库定稿提交验收。' },
          ] } },
      { id: 'TH-102', title: '自助答复模板上线', desc: '按答复要点库生成模板并接入自助通道。',
        subCatId: 'SC-RD-03', status: 'done', exec: 'ai', byName: '外部 AI · 内容生成', bySub: 'AI 员工 · 自动承接', progress: 100,
        six: { why: '要点库就绪后需模板化才能上线。', goal: '12 组模板全部上线。', deliver: '上线模板 + 命中报告', accept: '模板命中率 ≥ 80%', est: '1 人日 · 8 工时', dl: '2026-06-19（周五）18:00' },
        interaction: { rounds: 3, cap: 10, overLimit: false, channels: ['a2a'], lastAt: '06-18 10:05',
          log: [
            { at: '06-16 09:20', from: 'ai', who: '外部 AI · 内容生成', text: '澄清：模板变量命名沿用知识库字段名还是前端展示名？影响渲染管道。' },
            { at: '06-16 09:25', from: 'ai', who: '我方事务代表 Agent', text: '沿用知识库字段名（事务字段直接给出），渲染层做展示名映射。' },
            { at: '06-17 14:40', from: 'ai', who: '外部 AI · 内容生成', text: '12 组模板生成完毕，样本命中率实测 83%，附自验收报告。' },
            { at: '06-18 10:05', from: 'ai', who: '我方验收 AI', text: '验收通过：命中率 83% ≥ 80% 达标，模板全部上线。' },
          ] } },
      { id: 'TH-103', title: '语音自助入口试点', desc: '在热线 IVR 增加语音自助入口并试点两周。',
        subCatId: 'SC-DS-01', status: 'failed', exec: 'human', byName: '陈斌', bySub: '共创 · 失败收口', progress: 40,
        six: { why: '电话渠道自助率远低于在线渠道。', goal: '语音自助入口试点验证可行性。', deliver: '试点报告', accept: '试点期自助完成率 ≥ 30%', est: '3 人日 · 24 工时', dl: '2026-06-26（周五）18:00' },
        report: { mode: 'fail', time: '06-24 15:00', raw: '供应商语音识别准确率实测仅 71%，低于可用门槛；已尝试更换识别引擎与缩小场景，仍不达标。', conclusion: '无法继续 · 已收口',
          sections: [{ t: '失败原因', icon: 'x-circle', items: ['语音识别准确率 71%，低于可用门槛'] }, { t: '已尝试方案', icon: 'route', items: ['更换识别引擎', '缩小到余额查询单一场景'] }], progress: 40, aiNote: 'AI 仅做结构化整理，未改动事实表述', atts: [] },
        interaction: { rounds: 4, cap: 10, overLimit: false, channels: ['human'], lastAt: '06-24 14:50',
          log: [
            { at: '06-20 10:10', from: 'ai', who: '执行协作 AI', text: '供应商语音识别接口联调完成：安静环境准确率 89%，嘈杂环境降至 71%，低于可用门槛，建议先小场景试点。' },
            { at: '06-20 11:00', from: 'human', who: '陈斌', text: '先换识别引擎再测，同时把试点缩小到查件进度单一场景。' },
            { at: '06-23 15:30', from: 'ai', who: '执行协作 AI', text: '更换引擎后实测 74%，仍低于门槛；缩小场景后误识别集中在地址与单号。' },
            { at: '06-24 14:30', from: 'human', who: '陈斌', text: '两条路都试过仍不达标，按失败收口，写清已尝试方案与失败原因。' },
            { at: '06-24 14:50', from: 'ai', who: '执行协作 AI', text: '失败报告已生成：识别准确率不达标为根因，已尝试更换引擎与缩小场景。提交收口。' },
          ] } },
      { id: 'TH-104', title: '旧工单系统自助改造', desc: '旧工单系统增加自助提单入口。',
        subCatId: 'SC-RD-03', status: 'terminated', exec: 'human', byName: '周阳', bySub: '共创 · 已终止', progress: 15,
        six: { why: '旧系统仍承接部分工单。', goal: '自助提单入口改造。', deliver: '改造方案 + 上线', accept: '自助提单占比 ≥ 20%', est: '2 人日 · 16 工时', dl: '2026-06-26（周五）18:00' },
        termination: { sourceRef: '阶段目标变更 SG-0602', reason: '旧工单系统确定 07 月下线，改造不再有价值',
          /* 终止溯源单据：目标变更类（kind='goal_change'），与意见拍板类同一弹层呈现 */
          source: {
            id: 'SG-0602', kind: 'goal_change', title: '阶段目标变更 · 范围调整',
            gate: '目标变更确认（阶段目标 v1.2 修订）',
            divergence: '旧工单系统自助改造是否继续：系统已定 07 月下线',
            reason: '旧工单系统确定 07 月下线，对其改造不再产生价值；阶段目标范围剔除旧系统相关事项。',
            decidedBy: '黄世彪（项目负责人）', decidedAt: '06-07 17:20',
            impact: '受影响事务 1 条：TH-104 旧工单系统自助改造（终止，半成品归档）。',
          } },
        interaction: { rounds: 2, cap: 10, overLimit: false, channels: ['human'], lastAt: '06-08 09:30',
          log: [
            { at: '06-05 11:30', from: 'ai', who: '执行协作 AI', text: '改造方案草稿完成，旧系统接口文档缺失，需人工联系原厂商确认提单接口能力。' },
            { at: '06-06 09:40', from: 'human', who: '周阳', text: '厂商已确认接口可用，按方案继续。' },
            { at: '06-08 09:30', from: 'ai', who: '执行协作 AI', text: '收到终止通知（阶段目标变更 SG-0602：旧系统 07 月下线）。当前完成度 15%，方案草稿已回传归档，终止收口。' },
          ] } },
    ],
  },
  {
    id: 'sv-1', ver: 'v1.1', mid: 'v1', goal: '服务数据打通', range: '2026-05-01 → 05-30', days: 30, current: false, note: '已收口 · 达成率 88%',
    tasks: [
      { id: 'TH-001', title: '客服会话数据入仓', desc: '会话日志清洗入仓，支撑后续分析。',
        subCatId: 'SC-RD-03', status: 'done', exec: 'ai', byName: '外部 AI · 数据工程', bySub: 'AI 员工 · 自动承接', progress: 100,
        six: { why: '会话数据散落多系统无法分析。', goal: '全量会话数据入仓。', deliver: '入仓管道 + 数据字典', accept: '日增量 T+1 可查；字段完整率 ≥ 99%', est: '2 人日 · 16 工时', dl: '2026-05-15（周五）18:00' },
        interaction: { rounds: 3, cap: 10, overLimit: false, channels: ['a2a'], lastAt: '05-14 11:00',
          log: [
            { at: '05-12 09:15', from: 'ai', who: '外部 AI · 数据工程', text: '澄清：会话数据入仓的事件时间以消息发送时间还是落库时间为准？影响 T+1 口径。' },
            { at: '05-12 09:18', from: 'ai', who: '我方事务代表 Agent', text: '以消息发送时间为准（事务字段·口径说明直接给出）。' },
            { at: '05-13 16:40', from: 'ai', who: '外部 AI · 数据工程', text: '管道搭建完成，全量回灌字段完整率 98.7%，2 个历史字段缺失已在数据字典标注。' },
            { at: '05-14 11:00', from: 'ai', who: '我方验收 AI', text: '验收通过：日增量 T+1 可查，字段完整率 99.2% 达标（缺失历史字段不计入）。' },
          ] } },
      { id: 'TH-002', title: '满意度评分口径统一', desc: '三渠道满意度评分口径对齐。',
        subCatId: 'SC-DS-01', status: 'done', exec: 'human', byName: '苏婧', bySub: '共创 · 已验收', progress: 100,
        six: { why: '口径不一致导致指标不可比。', goal: '统一评分口径并回刷历史。', deliver: '口径文档 + 回刷脚本', accept: '三渠道口径一致；历史数据回刷完成', est: '1.5 人日 · 12 工时', dl: '2026-05-22（周五）18:00' },
        interaction: { rounds: 3, cap: 10, overLimit: false, channels: ['human'], lastAt: '05-20 17:10',
          log: [
            { at: '05-18 10:30', from: 'ai', who: '执行协作 AI', text: '三渠道评分制不同（5 分 / 10 分 / NPS），换算基准需人工裁决：按 5 分制还是百分制归一？' },
            { at: '05-18 11:10', from: 'human', who: '苏婧', text: '按 5 分制归一，保留原始分字段便于回溯。' },
            { at: '05-20 14:00', from: 'ai', who: '执行协作 AI', text: '口径文档与回刷脚本完成，历史数据试刷 1,000 条无异常，可全量回刷。' },
            { at: '05-20 17:10', from: 'human', who: '苏婧', text: '确认全量回刷，完成后提交验收。' },
          ] } },
      { id: 'TH-003', title: '工单-订单关联打通', desc: '工单与订单双向关联，支持互查。',
        subCatId: 'SC-RD-03', status: 'done', exec: 'human', byName: '周阳', bySub: '共创 · 已验收', progress: 100,
        six: { why: '客服查订单需跨系统切换。', goal: '工单页可直查关联订单。', deliver: '关联接口 + 工单页改造', accept: '关联准确率 ≥ 99.5%；互查可用', est: '2 人日 · 16 工时', dl: '2026-05-29（周五）18:00' },
        interaction: { rounds: 4, cap: 10, overLimit: false, channels: ['human', 'a2a'], lastAt: '05-28 15:40',
          log: [
            { at: '05-24 09:30', from: 'ai', who: '外部 AI · 接口开发', text: '澄清：一单多工单场景下关联关系取最新工单还是全部保留？影响关联表结构。' },
            { at: '05-24 10:00', from: 'human', who: '周阳', text: '全部保留，工单页按时间倒序展示。' },
            { at: '05-26 15:20', from: 'ai', who: '外部 AI · 接口开发', text: '关联接口联调完成，抽样关联准确率 99.1%，差 0.4pp 未达标，误关联集中在换货重开单场景。' },
            { at: '05-27 11:30', from: 'human', who: '周阳', text: '换货重开单按原单号归并，规则已写在备注，按此修正。' },
            { at: '05-28 15:40', from: 'ai', who: '外部 AI · 接口开发', text: '修正后准确率 99.7% 达标，互查功能验收通过，提交收口。' },
          ] } },
    ],
  },
];

/* ---------- 分类字典 · 自然语言新增（评审：模糊描述 → AI 整理 → 入字典） ----------
   纯函数 mock：按关键词启发式把一段自然语言整理成「大类」或「小类」草案；
   UI（TpDictAddDialog）只消费草案，由用户确认后写入会话级字典。
   字段口径：大类＝名称 + 定位说明；小类＝所属大类 + 名称 + 核心交付物 +
   验收模板要点 + 能力标签 + 正/反例。
   ⚠后端契约：POST /api/task-dict/draft { text, kind:'big'|'sub' } → 服务端 LLM 返回同构草案；
     确认落库 POST /api/task-dict/big-cats { label, desc } /
     POST /api/task-dict/subcats { big, name, deliverable, acceptTpl, caps, goodEg, badEg }
     （master-data，当天生效、不动代码）。 */

/* 大类归属推断：描述关键词 → big key（未命中落 other 兑底） */
const TP_DICT_BIG_HINTS = [
  ['design',   ['设计', '原型', '视觉', '交互', 'UI', '界面']],
  ['rd',       ['研发', '开发', '接口', '代码', '算法', '模型', '数据', '测试', '联调', '工具', '脚本']],
  ['resource', ['文案', '内容', '素材', '采购', '资源', '翻译', '标注']],
  ['ops',      ['运营', '商务', 'SOP', '推广', '客服', '活动', '工单']],
  ['product',  ['产品', 'PRD', '需求', '规划', '分析']],
];

/* 能力标签推断：描述关键词 → CAP_TAGS key（最多取 3 个） */
const TP_DICT_CAP_HINTS = [
  ['product', ['产品', '需求']], ['analysis', ['分析', '归因']], ['data', ['数据', '标注', '指标']],
  ['design', ['设计', '原型', '视觉']], ['rd', ['开发', '接口', '研发', '测试', '工具']],
  ['algo', ['算法', '模型']], ['content', ['文案', '内容', '翻译']], ['ops', ['运营', 'SOP', '活动']],
  ['service', ['客服', '工单']],
];

/* 从描述里提名称：优先引号内容，否则去填充词后取第一个短语（≤ 12 字） */
function tpDictExtractName(text) {
  const quoted = text.match(/「([^」]{2,16})」|“([^”]{2,16})”/);
  if (quoted) return quoted[1] || quoted[2];
  const t = String(text).replace(/我想|我要|希望|帮我|麻烦|请|新增|增加|加一个|加个|一个|一类|大类|小类|分类|叫做|叫|的事务|。|！/g, ' ').trim();
  const seg = t.split(/[\s，,；;：:]+/).filter(Boolean)[0] || '未命名分类';
  return seg.slice(0, 12).replace(/[的地]$/, '') || '未命名分类';   // 去尾缀助词（如「数据标注的」→「数据标注」）
}

/* 自然语言 → 分类草案（kind='big' 大类 / 'sub' 小类）。纯函数，不持有状态。 */
function tpDictDraftFromText(text, kind) {
  const name = tpDictExtractName(text);
  if (kind === 'big') {
    return { kind, label: name, desc: `承接「${name}」相关事务的顶层归口（AI 整理自你的描述，确认前可重新整理）` };
  }
  const big = (TP_DICT_BIG_HINTS.find(([, ws]) => ws.some(w => text.includes(w))) || ['other'])[0];
  const caps = TP_DICT_CAP_HINTS.filter(([, ws]) => ws.some(w => text.includes(w))).map(([c]) => c).slice(0, 3);
  const dm = text.match(/(?:交付|产出|输出)([^，。；,;]{2,24})/);   // 「交付/产出…」后的短语 → 交付物
  const am = text.match(/(?:验收|要求|标准)([^。；;]{2,40})/);      // 「验收/要求…」后的子句 → 验收要点
  return {
    kind, big, name,
    deliverable: dm ? dm[1].replace(/^[是为：:]+/, '') : '待补充（AI 未从描述中识别到交付物）',
    acceptTpl: am ? am[1].replace(/^[是为：:]+/, '').split(/[，,、]/).filter(Boolean).slice(0, 3) : ['按事务验收标准逐条核验'],
    caps,
    goodEg: `「${name}」事务：交付物与验收口径明确`,
    badEg: `「随便做点${name.slice(0, 4)}」——无边界、无验收口径`,
  };
}

/* 挂全局，供页面文件（pages_claim.jsx / pages_a2a_monitor.jsx）与 DAG 消费。 */
Object.assign(window, {
  TP_STATUS_META, TP_LANES, TP_BIG_CAT, TP_CAP_LABEL, TP_SUBCATS, tpSubById,
  TP_DEPS, tpPredecessorsOf, tpSuccessorsOf, TP_PROJECT, TP_TASKS, TP_STAGE_VERSIONS,
  TP_BRIEF_GROUPS, tpDictDraftFromText,
});
