/* ============================================================
   需求漏斗池 · 数据层（pages_funnel_data.jsx）
   ------------------------------------------------------------
   文件定位：
     需求台账 + **项目内**漏斗阶段状态机 + 项目专属 AI 的判定结果。
     只放数据与纯函数选择器，不含任何 UI。

   核心模型（一句话）：
     **需求漏斗池只属于母项目**，不属于管理工作台、也不属于子项目。
     承接需求是**规划动作**：判该不该做、排优先级、定承接哪条目标、拆成什么事务、
     再**派发给哪个子项目执行**。子项目是执行型的，它接的是事务不是需求，
     所以子项目工作台没有需求漏斗池（见 shell.jsx 的 NAV_SUB）。
     母项目的专属 AI 围绕**本项目的信息边界**判三件事：
       ① 该不该做（四条边界判据）→ ② 该排什么优先级 → ③ 承接哪条目标、派给谁做
     后端接口本身就是项目作用域（GET/POST /api/projects/{pid}/requirements），
     pid 恒为母项目 —— 数据模型早就是这个口径。

   人机协作：AI 先跑，人可事后改判（RF_OVERRIDE_TARGETS / rfOverride）：
     默认所有推进由 AI 完成，人不看也不会卡住 —— 系统里没有任何等人处理的闸门。
     但 AI 的每一个结论都**可被异步改判**：人进来发现「AI 判不做的这条其实该做」，
     可以直接把它推到已受理 / 已排期 / 执行中，写一句为什么，AI 从新状态接着跑。
     改判是**流程外的事后干预**，不是流程内的审批环节 —— 两者的区别是本设计的关键。

   需求 ≠ 待办：提出人交的是**意图**，要先经过一段**定性**，才谈得上项目受不受理。
   定性由 AI 直接和提出人完成，不落任何管理队列 —— 系统里**没有**「待落点需求」
   这类等人来看的池子。AI 判不动就当场反问提出人；问不到人就就地收口并说明理由。

   阶段枚举：
     qualifying 定性中（AI ⇄ 提出人的对话，归提出人，不属于任何项目）
       → inbox 待判定 → accepted 已受理 → planned 已排期 → doing 执行中 → done 已交付
       ｜ declined 不做 ｜ merged 已并入 ｜ closed 未受理（定性没走完就结束）

   定性四步（RF_QUALIFY_STEPS）：听懂 → 查重 → 找归属 → 出结论。
   任一步走不通，AI 就地反问提出人**一个**问题（人在场当场答，不在场发消息），
   拿到回答从卡住那步接着走；最多问 RF_QUALIFY_MAX_ROUNDS 轮，之后 AI 必须自己收口：
   要么按现有信息给结论，要么判未受理并写清为什么 —— 不转人工、不排队、不堆积。
   提出人不可达（匿名投递）时不发消息、也不假装在等：当场判未受理，理由写回来源。

   母子联动（母项目承接需求会波及子项目）：
     母项目受理需求 → AI 产出**承接影响单**（复用全站 ImpactOp 的 add/modify 形状）：
     新增一条中短期目标，或**修改已有目标**（before→after）。若是修改，则挂**子项目联动**：
     承接该目标的子项目里哪些事务要改 / 要停 / 要新增，逐条给理由，
     并显式标出「已开始」的事务 —— 停掉在跑的事务是不可逆损失，必须单独标记并通知执行者。

   数据来源：BCS 低代码执行池 + 站内反馈 + 官网投递；本文件为 mock，⚠后端契约逐处标注。

   页面契约：
     上游 · RequirementSubmit（投递入口）；BCS 刷新批量 upsert。
     下游 · MyRequirements（pages_funnel_mine.jsx）提出人视角「我的需求」，路由 `my-reqs`；
           ProjectFunnel（pages_funnel.jsx）项目内需求池，路由 `p-funnel`（母/子工作台各一份）；
           RfClarifyDrawer 定性对话抽屉（消息「去回答」点进来）；承接影响单 → 目标树 / 执行事务池。
     数据流 · 投递 → AI 定性（⇄ 提出人对话）→ 项目池 → 该不该做 → 优先级 → 承接目标 + 事务 → 验收回灌。
     后端契约点 · 现有表只有 9 个业务字段，仅够支撑 inbox；新增字段均标 ⚠后端契约。
   ============================================================ */

/* ------------------------------------------------------------
   数据模型
   ------------------------------------------------------------ */

/**
 * @typedef {Object} RfDetail  结构化需求正文（人工投递才有；BCS 同步来的只有 content）
 * @property {string} scenario   使用场景：什么时候、谁会用到
 * @property {string} background 背景与目的：为什么现在提
 * @property {string} expected   期望达成的效果（AI 判「能不能做成 / 怎么算做完」的依据）
 */

/**
 * @typedef {Object} RfAttachment  附件或链接
 * @property {'file'|'link'} kind
 * @property {string} name
 * @property {string=} url   link 地址（渲染前必须过 rfSafeHref）
 * @property {number=} size  file 字节数
 */

/**
 * @typedef {Object} RfBoundaryCheck  单条边界判据的结果
 * @property {string}  key   见 RF_BOUNDARY（ideal/users/value/scope）
 * @property {boolean} pass  是否在范围内
 * @property {string}  why   判定依据（引用本项目的哪条信息）
 */

/**
 * @typedef {Object} RfJudge  项目专属 AI 的判定结果（漏斗第一段的产物）
 * @property {'do'|'decline'|'reroute'|'ask'|'dup'} verdict 结论（见 RF_VERDICT）
 * @property {RfBoundaryCheck[]} checks  四条边界逐条结果
 * @property {number}  conf      置信度 0–1
 * @property {string}  summary   一句话结论
 * @property {number=} priority  verdict='do' 时给的优先级 1–5（沿用事务重要度口径）
 * @property {string=} priWhy    优先级依据（为什么排这么高 / 这么低）
 * @property {string=} rerouteTo verdict='reroute' 时建议的项目 id
 * @property {string=} rerouteWhy 建议理由
 * @property {string=} mergedInto 疑似/确认重复时指向的 canonical 需求 id
 */

/**
 * @typedef {Object} RfQaTurn  定性对话的一轮
 * @property {'ai'|'user'} role
 * @property {string}  at    ISO 时间
 * @property {string}  text  AI 的问题 ｜ 提出人的回答
 * @property {string=} step  role='ai' 时：卡在定性的哪一步（RF_QUALIFY_STEPS 的 key）
 * @property {string=} kind  role='ai' 时：问题类型（RF_CLARIFY 的键）
 * @property {Array<{id:string,label:string,why:string}>=} options 选择题的选项
 * @property {string=} pick  role='user' 时：选中的选项 id
 */

/**
 * @typedef {Object} RfClarify  定性对话（AI ⇄ 提出人；AI 判不动就反问，绝不转人工）
 * @property {'pick_project'|'split'|'need_fact'|'dup_confirm'} kind 当前待答问题的类型
 * @property {string=} step     当前卡在定性的哪一步
 * @property {string}  askedAt  最近一问的时间 ISO
 * @property {RfQaTurn[]=} turns 多轮对话留档（旧数据只有一问一答时由 rfTurns 归一）
 * @property {number=} round    已问轮次，达到 RF_QUALIFY_MAX_ROUNDS 后 AI 必须自己收口
 * @property {Array<{id:string,label:string,why:string}>=} options 当前问题的可选项
 * @property {?string} answer   提出人的回答（选项 id 或自由文本）；null = 未回
 * @property {?string} answeredAt
 * @property {boolean=} unreachable 提出人不可达（匿名投递）→ 不发问、当场判未受理
 * @property {?string} blockedWhy   unreachable 时写清为什么走不下去
 */

/**
 * @typedef {Object} RfTaskOp  子项目联动里对单条事务的操作
 * @property {string}  taskId
 * @property {string}  title
 * @property {'modify'|'stop'|'add'} op
 * @property {boolean} started  是否已开始（true 时「停止」= 不可逆损失，必须通知执行者）
 * @property {string=} exec     执行者（AI 员工名 / 共创姓名）
 * @property {string}  reason   为什么要这么动
 * @property {?{field:string,before:string,after:string}} diff op='modify'：具体改在哪 ——
 *   哪个字段、从什么改成什么。没有它「改动」就是一句黑话，读的人无从核对。
 * @property {?{doneSoFar:string,keep:string}} stopped op='stop'：停时走到哪、已产出的处置。
 *   停止不是删除 —— 必须写清什么被停、已经做出来的东西去哪。
 * @property {?{willDo:string,accept:string}} adds op='add'：新事务做什么、怎么算做完。
 */

/**
 * @typedef {Object} RfCascade  一个子项目的联动清单
 * @property {string} childId
 * @property {string} childName
 * @property {RfTaskOp[]} taskOps
 */

/**
 * @typedef {Object} RfCarryImpact  母项目承接影响单
 * @property {'add'|'modify'} goalOp  新增一条中短期目标 ｜ 修改已有目标
 * @property {string}  goalId
 * @property {string}  goalTitle  目标标题（modify 时为改后标题）
 * @property {string=} before  modify：改前描述
 * @property {string=} after   modify：改后描述。**已直接生效** —— AI 默认落实到底，
 *   不设「拟改待批」状态；人不同意就走事后改判（rfOverride），不走事前审批。
 * @property {string}  why     为什么这样承接
 * @property {RfCascade[]} cascade  子项目联动（goalOp='add' 时通常为空）
 */

/**
 * @typedef {Object} RfPlan  已排期的产物：承接哪条目标、派给哪个子项目、拆成什么事务
 * @property {string}  goalId    承接的目标节点 id
 * @property {string}  goalTitle
 * @property {?{id:string,name:string}} execChild 派发给哪个子项目执行（母项目规划的产物；
 *   目标由母项目自己承接时为 null）⚠后端契约：新增 exec_child_pid
 * @property {Array<{id:string,title:string,exec:'ai'|'human',by:string}>} tasks 拆出的事务
 */

/**
 * @typedef {Object} RfOverride  一次人工改判（异步干预 AI 的结论）
 * @property {string}  from      改判前的阶段
 * @property {string}  to        改判后的阶段
 * @property {string}  why       为什么改 —— 必填。这句话回灌给 AI 作为后续判定依据，
 *                               不是审批意见，所以要写「依据」而不是「同意/不同意」
 * @property {string}  by        改判人
 * @property {string}  at        ISO 时间
 * @property {?string} aiVerdict 被改判时 AI 的结论（留档，改判可撤回）
 * @property {?string} aiSummary 被改判时 AI 的一句话理由
 */

/**
 * @typedef {Object} Requirement  一条需求
 * @property {string}  id       源唯一 ID = 后端 source_unique_id（全局主键）
 * @property {string}  title
 * @property {string}  content  ⚠可能含 HTML，渲染前必须经 rfSanitize
 * @property {?RfDetail} detail
 * @property {RfAttachment[]} attachments
 * @property {?string} proposerId
 * @property {?string} proposerName
 * @property {?string} proposedAt  ISO 带时区（可空）
 * @property {string}  sourceType
 * @property {?string} sourceLink
 * @property {?string} projectId  **所属项目**（routing 段为 null）⚠后端契约：即 project_pid
 * @property {?RfTargetHint} hintTarget 投递人自选的提示（可到项目粒度）
 * @property {string}  stage     漏斗阶段 ⚠后端契约：新增 funnel_stage
 * @property {?RfJudge} judge    项目 AI 判定 ⚠后端契约：新增 verdict/boundary_checks/priority
 * @property {?RfClarify} clarify 进行中/已完成的澄清 ⚠后端契约：新增澄清表
 * @property {?RfCarryImpact} impact 母项目承接影响单（仅母项目）
 * @property {?RfPlan} plan      已排期的产物（承接目标 + 派发子项目 + 事务）
 * @property {?RfOverride} override 人工改判留档 ⚠后端契约：新增 override 表 + actor 留痕
 * @property {('funnel'|'direct')=} mode 处理通道：funnel 规划承接（默认）｜direct 直通执行
 * @property {?{taskId:string,status:'packed'|'sent'|'returned',packedAt:string,sentAt:?string,returnedAt:?string,output:?string}} direct
 *   直通执行的进度与产出（mode='direct' 才有）⚠后端契约：exec_task(direct=true) 关联
 * @property {Array<{stage:string,at:string,by:string,note?:string}>} history append-only 流转留痕
 */

/**
 * @typedef {Object} RfTargetHint
 * @property {'pf'|'parent'|'child'} level
 * @property {string} id
 * @property {string} name
 */

/* ------------------------------------------------------------
   阶段枚举（项目内闭环）
   ------------------------------------------------------------
   ai = 推进本段的角色（项目专属 AI，说人话告诉用户这段谁在跑）。
   qualifying 是唯一的项目外阶段：需求还只是意图，**归提出人**，
   不属于任何项目的池，也不进任何管理队列（它只活在提出人的对话与消息里）。
   ⚠后端契约：需与后端 funnel_stage 枚举、状态机允许的流转边一起演进。 */
const RF_STAGES = {
  qualifying: { order: 0, board: false, label: '定性中', icon: 'messages-square',
              c: 'var(--ai)', bg: 'var(--ai-soft)', crossProject: true, ownerIsProposer: true,
              ai: '需求定性 Agent', desc: '还只是一条意图。AI 正在定性：听懂 → 查重 → 找归属 → 出结论；哪步卡住就当场反问提出人。' },
  inbox:    { order: 1, board: true, label: '待判定', icon: 'inbox',
              c: 'var(--text-500)', bg: 'var(--neutral-bg)',
              ai: '项目专属 AI', desc: '已落进本项目。AI 按本项目的四条边界判该不该做。' },
  accepted: { order: 2, board: true, label: '已受理', icon: 'badge-check',
              c: 'oklch(0.55 0.14 300)', bg: 'oklch(0.966 0.018 300)',
              ai: '项目专属 AI', desc: 'AI 判「该做」并给出优先级，等待排期。' },
  planned:  { order: 3, board: true, label: '已排期', icon: 'target',
              c: 'var(--blue-primary)', bg: 'var(--blue-tint)',
              ai: '目标拆解 Agent', desc: '已定承接目标、谁来做、拆成哪几条事务。' },
  doing:    { order: 4, board: true, label: '执行中', icon: 'play',
              c: 'var(--warning)', bg: 'var(--warning-bg)',
              ai: '事务派发 Agent', desc: '事务在执行事务池推进，随事务进度更新。' },
  done:     { order: 5, board: true, label: '已交付', icon: 'circle-check',
              c: 'var(--success)', bg: 'var(--success-bg)',
              ai: '验收回灌 Agent', desc: '验收闭环后回灌，需求闭环。' },
  declined: { order: 6, board: false, label: '不做', icon: 'circle-slash',
              c: 'var(--danger)', bg: 'var(--danger-bg)',
              ai: '项目专属 AI', desc: '超出本项目边界或价值不足；越界的会一并建议提给哪个项目。' },
  merged:   { order: 7, board: false, label: '已并入', icon: 'git-merge',
              c: 'var(--text-500)', bg: 'var(--neutral-bg)',
              ai: '项目专属 AI', desc: '与本项目已有需求同义，已并入。' },
  /* 定性没走完就结束的出口：信息不足且问不到人，或提出人始终没补。
     它不是「待人处理」——是一个已经给出理由的终态，提出人补充后可重开。 */
  closed:   { order: 8, board: false, label: '未受理', icon: 'archive',
              c: 'var(--text-500)', bg: 'var(--neutral-bg)',
              ai: '需求定性 Agent', desc: '定性没走完：信息不足且无法回问，或提出人未补充。理由已写回提出人，补充后可重开。' },
};
const RF_BOARD_STAGES = Object.keys(RF_STAGES).filter(k => RF_STAGES[k].board)
  .sort((a, b) => RF_STAGES[a].order - RF_STAGES[b].order);
const RF_ALL_STAGES = Object.keys(RF_STAGES).sort((a, b) => RF_STAGES[a].order - RF_STAGES[b].order);

/* 允许的流转边（显式状态机）。
   ⚠后端契约：后端必须校验同一张表，前端只做展示，不作为唯一校验点。 */
const RF_TRANSITIONS = {
  qualifying: ['inbox', 'closed'],
  inbox:    ['accepted', 'declined', 'merged'],
  accepted: ['planned', 'declined'],
  planned:  ['doing'],
  doing:    ['done'],
  /* closed 可回到 qualifying：提出人补充后重开，不需要谁来审批。 */
  closed:   ['qualifying'],
  done:     [], declined: [], merged: [],
};
function rfNextStage(stage) { return (RF_TRANSITIONS[stage] || [])[0] || null; }

/* ------------------------------------------------------------
   「该不该做」：四条边界判据 + 四种结论
   ------------------------------------------------------------
   判据不新造 —— 直接用本项目已有的信息边界（五层目标体系 + 立项书）。
   子项目还要额外过「向上对齐母项目五问」（见 UpAlignmentPanel）。
   ⚠后端契约：新增字段 verdict + boundary_checks（逐条 pass/fail + 依据）。 */
const RF_BOUNDARY = {
  ideal: { label: '理想化状态', tip: '这条需求是否指向本项目的理想化终态' },
  users: { label: '目标用户',   tip: '受益方是否是本项目的目标用户' },
  value: { label: '核心价值',   tip: '是否支撑本项目的核心价值，而非旁支' },
  scope: { label: '项目范围',   tip: '是否在立项书划定的范围内，未越界' },
};
const RF_BOUNDARY_KEYS = Object.keys(RF_BOUNDARY);

/* AI 判定结论。reroute = 驳回 + 建议（本项目不做，但告知该提给哪个项目）。 */
const RF_VERDICT = {
  do:      { label: '该做',     tone: 'success', icon: 'badge-check',
             desc: '四条边界都在范围内，进入优先级排布。' },
  decline: { label: '不该做',   tone: 'danger',  icon: 'x-circle',
             desc: '在本项目范围内但价值不足或与现有目标冲突，说明理由并回复提出人。' },
  reroute: { label: '该转项目', tone: 'warning', icon: 'corner-up-right',
             desc: '越出本项目边界。本项目判「不做」，同时告知提出人建议提给哪个项目。' },
  ask:     { label: '信息不足', tone: 'warning', icon: 'message-circle-question',
             desc: '判不动。发消息提醒回问提出人，补充后自动重跑。' },
  /* dup ≠ 不该做：这条需求是**会做的**，只是并到 canonical 条目上跟踪进展。
     标「不该做」会让提出人误以为被拒。 */
  dup:     { label: '重复',     tone: 'neutral', icon: 'copy',
             desc: '与本项目已有需求同义，已并入那一条；本条只留痕，进展看并入的那条。' },
};

/* ------------------------------------------------------------
   澄清回路：AI 判不动 → 消息提醒 → 提出人回答**一个**问题
   ------------------------------------------------------------
   设计原则：只问一个问题、尽量给选项，不让提出人写作文。
   ⚠后端契约：新增 project_requirement_clarifications 表 + 通知投递（复用 pushNotif 语义）。 */
const RF_CLARIFY = {
  pick_project: { label: '选落点',     icon: 'compass', pick: true, gap: ['target'], step: 'home',
                  q: '这条需求提给哪个项目更合适？',
                  hint: 'AI 找到几个都沾边的项目，但分不出该给谁。' },
  split:        { label: '要不要拆',   icon: 'split', pick: true, gap: ['content', 'scenario'], step: 'read',
                  q: '这条需求里有两件事，分属不同项目，要拆成两条吗？',
                  hint: '拆开后各自独立判定与排期，不拆则只保留其中一件。' },
  need_fact:    { label: '补关键事实', icon: 'ruler', pick: false, gap: ['expected'], step: 'read',
                  q: '做完之后怎么算做成了？',
                  hint: '没有可衡量的说法，AI 判不了能不能做成、也定不了验收标准。' },
  dup_confirm:  { label: '确认重复',   icon: 'copy', pick: true, gap: ['content'], step: 'dup',
                  q: '这条和已有的那条是同一件事吗？',
                  hint: '语义高度相似，确认后并入，避免重复排期。' },
};

/* ------------------------------------------------------------
   定性流程（RF_QUALIFY_STEPS）—— 意图 → 需求的那一段
   ------------------------------------------------------------
   为什么要显式画出这四步：提出人交的只是意图，项目不一定接。
   把「AI 正在判什么、卡在哪一步、还差什么」摊开给提出人看，
   反问才不像盘问，未受理也才有可复核的理由。
   ask = 这一步走不通时 AI 会问的问题类型（对应 RF_CLARIFY）。
   ⚠后端契约：新增 qualify_step 字段（当前所处步骤）+ 定性对话表。 */
const RF_QUALIFY_STEPS = [
  { key: 'read', label: '听懂',   icon: 'ear',     ask: ['need_fact', 'split'],
    desc: '这条说的是什么问题、谁受影响、做完算什么样' },
  { key: 'dup',  label: '查重',   icon: 'copy',    ask: ['dup_confirm'],
    desc: '是不是已经有人提过同一件事' },
  { key: 'home', label: '找归属', icon: 'compass', ask: ['pick_project'],
    desc: '哪个项目的理想化状态 / 目标用户 / 核心价值覆盖它' },
  { key: 'call', label: '出结论', icon: 'gavel',   ask: [],
    desc: '受理并进入该项目的需求池 ｜ 未受理并说明理由' },
];
const RF_QSTEP_MAP = Object.fromEntries(RF_QUALIFY_STEPS.map(s => [s.key, s]));
/* AI 最多反问几轮。到顶还判不动，AI 自己收口（给结论或判未受理），不许把问题丢给人工。 */
const RF_QUALIFY_MAX_ROUNDS = 3;
/* 反问后多久没等到回答就自动归档为「未受理」。提出人补充即重开，不需要谁审批。
   ⚠后端契约：需要一个定时任务扫 qualifying 超期条目。 */
const RF_QUALIFY_TIMEOUT_DAYS = 7;

/* 提交表单的字段清单（澄清抽屉的完整回显 + 提交表单共用同一份口径，避免两处漂移）。
   key 与 Requirement 的取值路径对应；gap 命中时该行会被标为「AI 卡在这」。 */
const RF_FORM_FIELDS = [
  { key: 'title',      label: '需求标题',       get: (r) => r.title },
  { key: 'content',    label: '需求详情',       get: (r) => rfPlain(r.content) },
  { key: 'scenario',   label: '使用场景',       get: (r) => (r.detail || {}).scenario },
  { key: 'background', label: '背景与目的',     get: (r) => (r.detail || {}).background },
  { key: 'expected',   label: '期望达成的效果', get: (r) => (r.detail || {}).expected },
];

/* ------------------------------------------------------------
   人工改判（RF_OVERRIDE_TARGETS）—— 异步干预 AI 结论的唯一形态
   ------------------------------------------------------------
   为什么需要它：AI 全程自动推进是默认路径，但 AI 会判错。
   「判错了没人能改」和「每一步都要人批」是两个极端，都不对。
   本设计取中间：**AI 先跑完，人事后可改判**。
     · 不阻塞 —— 人不来看，需求照样走完全程；没有任何等人的队列。
     · 可回溯 —— 改判前 AI 的结论与理由原样留档，改判可撤回。
     · 有依据 —— 改判必须写一句为什么，这句话回灌给 AI 作为后续判定依据。
     · 不接管 —— 改完状态仍由 AI 从新起点继续推进，人只改一个点。

   这是一套**全局模式**，不只用于需求池：任何「AI 给了结论、人事后想改」的地方
   都应复用同一形状（原结论留档 + 必填理由 + 留痕 actor + 可撤回）。

   from：允许从哪些阶段改判到该阶段（不列即不允许，避免造出无意义的跳转）。
   ⚠后端契约：PATCH /api/requirements/{id}/override
     { to_stage, reason }，服务端写 override 表 + funnel_stage + append-only 留痕。 */
const RF_OVERRIDE_TARGETS = [
  { stage: 'accepted', label: '改判为该做', icon: 'badge-check',
    from: ['inbox', 'declined', 'merged', 'closed'],
    why: 'AI 判了不做 / 并入 / 未受理，但你认为该做：受理并交回 AI 排优先级。' },
  { stage: 'planned', label: '直接排期', icon: 'target',
    from: ['inbox', 'accepted', 'declined'],
    why: '跳过优先级排布，让 AI 立刻定承接哪条目标、派给哪个子项目。' },
  { stage: 'doing', label: '立刻执行', icon: 'play',
    from: ['accepted', 'planned'],
    why: '不必再等排期，直接进执行；AI 会补齐承接关系与事务。' },
  { stage: 'declined', label: '改判为不做', icon: 'circle-slash',
    from: ['inbox', 'accepted', 'planned', 'doing'],
    why: 'AI 判了该做，但你认为不该做：停止推进，理由回复提出人。' },
];
/* 某条需求当前可改判到哪些阶段。 */
function rfOverrideTargets(item) {
  return RF_OVERRIDE_TARGETS.filter(t => t.from.includes(item.stage) && t.stage !== item.stage);
}

/* 优先级：沿用全站事务的重要度口径 1–5，不新造。 */
const RF_PRIORITY = {
  5: { label: '最高', c: 'var(--danger)',       bg: 'var(--danger-bg)' },
  4: { label: '高',   c: 'var(--warning)',      bg: 'var(--warning-bg)' },
  3: { label: '中',   c: 'var(--blue-primary)', bg: 'var(--blue-tint)' },
  2: { label: '低',   c: 'var(--text-500)',     bg: 'var(--neutral-bg)' },
  1: { label: '最低', c: 'var(--text-400)',     bg: 'var(--neutral-bg)' },
};

/* ------------------------------------------------------------
   母项目承接影响单 + 子项目联动
   ------------------------------------------------------------
   为什么需要它：母项目承接需求**不只是新增中短期目标**，也可能修改已有目标的描述，
   从而改变方向；承接该目标的子项目就要跟着动 —— 事务改动 / 已开始的事务停止 / 新增事务。
   形状复用全站 ImpactOp（add/modify + before/after/reason），不另造模型。
   ⚠后端契约：新增 requirement_carry_impact（目标操作）+ requirement_cascade（事务联动）；
     「停掉已开始事务」必须留痕并通知该事务执行者；影响面过大时走既有卡点升级，不新增闸门。 */
const RF_GOAL_OP = {
  add:    { label: '新增中短期目标', icon: 'plus',   c: 'var(--success)', bg: 'var(--success-bg)' },
  modify: { label: '修改已有目标',   icon: 'pencil', c: 'var(--warning)', bg: 'var(--warning-bg)' },
};
const RF_TASK_OP = {
  modify: { label: '改动', icon: 'pencil',      c: 'var(--warning)', bg: 'var(--warning-bg)' },
  stop:   { label: '停止', icon: 'circle-stop', c: 'var(--danger)',  bg: 'var(--danger-bg)' },
  add:    { label: '新增', icon: 'plus',        c: 'var(--success)', bg: 'var(--success-bg)' },
};

/* 来源类型枚举。BCS 是后端已实现的唯一同步源。
   ⚠后端契约：source_type 为自由字符串（varchar 64），此处收敛为固定口径，需后端对齐。 */
const RF_SOURCE = {
  bcs:      { label: '低代码（BCS）', icon: 'database',       sync: true },
  feedback: { label: '站内反馈',      icon: 'message-square', sync: false },
  portal:   { label: '官网投递',      icon: 'globe',          sync: false },
  manual:   { label: '手工录入',      icon: 'pen-line',       sync: false },
};

/* ------------------------------------------------------------
   归属候选（RF_TARGETS）—— 投递入口的选择器用
   ------------------------------------------------------------
   **只到母项目为止**：需求进的是母项目的漏斗池，子项目不接需求（它接的是事务）。
   所以选择器只有两级 —— 项目集（只知道大方向时的粗粒度回退）与母项目。
   选到母项目 = 直接进那个项目的池，零中转；只选项目集 = 由 AI 在该集内定母项目。
   child 一级仍保留在 RF_TARGETS 里，但**不作为投递候选** —— 它是「派发给哪个子项目
   执行」时用的（见 RfPlan.execChild），两件事共用同一份项目树。
   ⚠后端契约：hint_target_level + hint_target_id 两个新字段。 */
const RF_TARGET_LEVELS = {
  pf:     { label: '项目集', icon: 'layers',  order: 1 },
  parent: { label: '母项目', icon: 'compass', order: 2 },
  child:  { label: '子项目', icon: 'box',     order: 3 },
};
const RF_PF_PLATFORM = { id: 'platform', name: 'AI 项目官网', owner: '平台自建',
  c: 'oklch(0.55 0.12 155)', bg: 'oklch(0.965 0.022 155)', north: '平台自身可用性与效率' };
const RF_PORTFOLIOS = [...(window.OB_PORTFOLIOS || []), RF_PF_PLATFORM];
const RF_PF_MAP = Object.fromEntries(RF_PORTFOLIOS.map(p => [p.id, p]));

const RF_TARGETS = (() => {
  const out = RF_PORTFOLIOS.map(p => ({ level: 'pf', id: p.id, name: p.name, sub: '负责人 ' + p.owner, pfId: p.id, parentId: null }));
  (window.OB_PROJECTS || []).forEach(p => {
    const pfName = (RF_PF_MAP[p.pf] || {}).name || p.pf;
    if (!p.parent) out.push({ level: 'parent', id: p.id, name: p.name, sub: pfName, pfId: p.pf, parentId: null });
    else {
      const mother = (window.OB_PROJECTS || []).find(x => x.id === p.parent);
      out.push({ level: 'child', id: p.id, name: p.name, sub: pfName + ' › ' + ((mother || {}).name || p.parent), pfId: p.pf, parentId: p.parent });
    }
  });
  return out;
})();
/* 模糊搜索候选（按名称 / 上级名 / id 匹配），按粒度分组返回。 */
function rfTargetSearch(kw, limitPerLevel = 6) {
  const k = (kw || '').trim().toLowerCase();
  const hit = k ? RF_TARGETS.filter(t => (t.name + ' ' + t.sub + ' ' + t.id).toLowerCase().includes(k)) : RF_TARGETS;
  /* 只出项目集与母项目：子项目不接需求 */
  return ['pf', 'parent'].map(level => ({ level, items: hit.filter(t => t.level === level).slice(0, limitPerLevel) }))
    .filter(g => g.items.length > 0);
}
/* rfMotherOf — 任意项目 id → 它所属的母项目 id（母项目返回自身）。
   用于把「站内反馈从子项目页面提交」这类场景收敛到母项目的需求池。 */
function rfMotherOf(pid) {
  const t = RF_TARGETS.find(x => x.id === pid);
  if (!t) return pid;
  return t.level === 'child' ? t.parentId : t.id;
}
function rfTargetById(level, id) { return RF_TARGETS.find(t => t.level === level && t.id === id) || null; }
/* 级联选择用的两个派生：项目集 → 其母项目；母项目 → 其子项目。
   为什么要级联而不是平铺：项目集 4+1 个、项目 22 个，平铺一屏塞不下也看不出层级；
   而「提给哪个项目」本身就是逐层收窄的判断，交互该跟着这个结构走。 */
function rfParentsOfPf(pfId) { return RF_TARGETS.filter(t => t.level === 'parent' && t.pfId === pfId); }
function rfChildrenOfParent(parentId) { return RF_TARGETS.filter(t => t.level === 'child' && t.parentId === parentId); }
/* 项目 id → 显示名（跨项目提示、reroute 建议都要用）。 */
function rfProjName(pid) {
  const t = RF_TARGETS.find(x => x.id === pid);
  return t ? t.name : pid;
}
/* 项目是否母项目（母项目才有承接影响单）。 */
function rfIsMother(pid) { return !!RF_TARGETS.find(x => x.level === 'parent' && x.id === pid); }

/* 置信度阈值：低于此值 AI 不推进，改为发消息回问提出人（不转人工）。 */
const RF_CONF_GATE = 0.75;
/* 滞留告警天数。 */
const RF_STUCK_DAYS = 3;
/* 分页口径：后端只有 total + limit + offset，没有 cursor。 */
const RF_PAGE_LIMIT = 50;

/* 附件大小人话化。 */
function rfSize(n) {
  if (!n) return '';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}

/* ------------------------------------------------------------
   刷新长任务（BCS 全量拉取）
   ⚠后端契约：POST /api/projects/{pid}/requirements/refresh
     · 先拉完 BCS 所有分页，再在单事务里批量 upsert；不是快照替换，不删除本地缺失项
     · 可能持续数分钟；浏览器取消等待不代表服务端事务取消
     · 成功后前端须把 offset 重置为 0 并重新拉列表，不做乐观更新
   ------------------------------------------------------------ */
const RF_REFRESH_STATES = {
  idle:    { label: '从 BCS 刷新', icon: 'refresh-cw' },
  running: { label: '正在刷新',    icon: 'loader' },
  done:    { label: '刷新完成',    icon: 'check' },
  failed:  { label: '刷新失败',    icon: 'alert-triangle' },
};
const RF_REFRESH_STEPS = [
  '连接 BCS 执行池…',
  '遍历分页拉取（不分批提交，全部拉完再写库）…',
  '单事务批量 upsert（全有或全无）…',
  '按 source_unique_id 合并，不删除本地缺失项…',
];
const RF_ERRORS = {
  401: '没有权限执行刷新，请重新登录后再试。',
  403: '没有权限执行刷新，请联系管理员开通。',
  404: '项目不存在，无法拉取需求。',
  422: '参数校验失败（项目编号或时间格式）。',
  502: '上游系统（BCS / 用户中心）调用失败，稍后重试。',
  503: '服务端缺少对外拉取配置，请联系运维。',
};

/* ------------------------------------------------------------
   mock 需求台账（按项目组织）
   ⚠后端契约：真实数据来自 GET /api/projects/{pid}/requirements + 待补的漏斗字段。
   演示覆盖：P-0137 母项目（含承接影响单 + 子项目联动）、P-0151 / P-0173 子项目、
            以及 3 条定性中 / 未受理的意图（含一条多轮对话、一条问不到人当场收口）。
   ------------------------------------------------------------ */
const _h = (n) => new Date(Date.now() - n * 3600e3).toISOString();
const _d = (n) => new Date(Date.now() - n * 86400e3).toISOString();
function _hist(stages, hoursAgoStart) {
  let t = hoursAgoStart;
  return stages.map(([stage, note]) => {
    const at = _h(t); t = Math.max(0.2, t - Math.round(t * 0.35));
    return { stage, at, by: (RF_STAGES[stage] || {}).ai || 'AI', note };
  });
}
/* 空壳：所有条目共用的默认字段，避免每条重复写 null。 */
const _base = { detail: null, attachments: [], hintTarget: null, judge: null, clarify: null, impact: null, plan: null, override: null };

const RF_REQS = [
  /* ===== 定性中 / 未受理（还只是意图，归提出人，不属于任何项目、也不进任何管理队列） ===== */
  /* 多轮对话样本：AI 先卡在「听懂」→ 反问 → 提出人已答 → AI 接着走到「找归属」→ 再反问一次。 */
  { ..._base, id: 'portal_20260804_0011', projectId: null, stage: 'qualifying',
    title: '希望排班和调度能一起看，别在两个系统里切',
    content: '每天早上要在排班系统看人、再到调度系统看车，两边对不上就得手工调。',
    detail: { scenario: '每天早班前，站点主管同时确认人和车。',
      background: '两个系统各看一次，平均多花 25 分钟，对不齐还得返工。',
      expected: '一个界面同时看到人和车的可用情况。' },
    /* 提出人 = 当前登录者：消息中心按收件人过滤后，这条是登录者自己要回答的澄清，
       构成一条可走通的完整回路。动态取 CURRENT_USER_ID，避免写死某个人。 */
    proposerId: window.CURRENT_USER_ID || null,
    proposerName: (window.currentUser && window.currentUser().name) || null, proposedAt: _h(2.1),
    sourceType: 'portal', sourceLink: null,
    hintTarget: { level: 'pf', id: 'fulfill', name: '履约与供应链' },
    judge: { verdict: 'ask', conf: 0.58, checks: [],
      summary: '横跨「智能排班引擎」与「智能履约调度中台」两个项目的边界，AI 分不出该给谁。' },
    /* 多轮对话：第 1 轮卡在「听懂」（没说做完算什么样）→ 提出人已答；
       AI 据此走完听懂与查重，第 2 轮卡在「找归属」（两个项目都沾边）→ 正在等回答。 */
    clarify: { kind: 'pick_project', step: 'home', askedAt: _h(1.2), round: 2,
      answer: null, answeredAt: null, unreachable: false, blockedWhy: null,
      options: [
        { id: 'P-0166', label: '智能排班引擎', why: '人力可用性是它的主目标，合并视图可作为其展示层扩展。' },
        { id: 'P-0137', label: '智能履约调度中台', why: '车与运力在它这边，调度决策也在这里发生。' },
      ],
      turns: [
        { role: 'ai', at: _h(1.9), step: 'read', kind: 'need_fact',
          text: '你说的「一起看」，是指同一个界面上并排显示人和车，还是要系统自动把对不上的地方标出来？两种做法差别很大。' },
        { role: 'user', at: _h(1.5),
          text: '并排能看到就行，但对不上的地方希望能自动标红，不然还是得自己比。' },
        { role: 'ai', at: _h(1.2), step: 'home', kind: 'pick_project',
          text: '明白了。这件事横跨两个项目的边界，我分不出该给谁 —— 你更希望它落在哪边？',
          options: [
            { id: 'P-0166', label: '智能排班引擎', why: '人力可用性是它的主目标，合并视图可作为其展示层扩展。' },
            { id: 'P-0137', label: '智能履约调度中台', why: '车与运力在它这边，调度决策也在这里发生。' },
          ] },
      ] },
    history: _hist([['qualifying', '官网投递入池 · AI 开始定性'],
      ['qualifying', '第 1 问（听懂）：做完算什么样？提出人已答，定性继续'],
      ['qualifying', '第 2 问（找归属）：两个项目都沾边，落点置信度 0.58，正在等提出人回答']], 2.1) },

  { ..._base, id: 'fb_20260804_0034', projectId: null, stage: 'closed',
    title: '导出的报表能不能带上口径说明',
    content: '拿到报表不知道每列怎么算的，还要去问人。',
    proposerId: null, proposerName: null, proposedAt: _h(6.4),
    sourceType: 'feedback', sourceLink: null,
    judge: { verdict: 'ask', conf: 0.41, checks: [],
      summary: '没说是哪张报表、哪些列，判不出落点，也判不出做完算不算做成。' },
    /* 「问不到人」分支样本：匿名投递（proposerId 与 proposerName 都为空）。
       没有人可反问，定性就走不完 —— AI **当场收口**判未受理并写清理由，
       不假装在等回答、也不丢进任何队列等人来看。理由回写到反馈来源页，
       同一件事再被提一次（这次有提出人）时会重新定性。 */
    clarify: { kind: 'need_fact', step: 'read', askedAt: _h(6.1), round: 0, turns: [],
      answer: null, answeredAt: null, unreachable: true,
      blockedWhy: '匿名投递，没有可回问的提出人 —— 定性走不下去，当场收口。' },
    history: _hist([['qualifying', '站内反馈入池 · AI 开始定性'],
      ['closed', '信息不足（没说是哪张报表、哪些列），且为匿名投递无法回问；就地判未受理，理由已回写反馈来源页']], 6.4) },

  { ..._base, id: 'bcsApp_form_90311', projectId: null, stage: 'qualifying',
    title: '希望司机端能看到未来两小时的路况预警',
    content: '现在只能看当前路况，遇到突发拥堵已经来不及改派。希望提前两小时给预警，最好能直接给替代路线。',
    proposerId: '768696', proposerName: '王建国', proposedAt: _h(0.7),
    sourceType: 'bcs', sourceLink: 'https://bcs.invalid/item/90311',
    hintTarget: null,
    history: _hist([['qualifying', 'BCS 刷新入池 · AI 正在定性：听懂 → 查重 → 找归属']], 0.7) },

  /* 「提出人没回应」分支样本：AI 问了两轮，第 2 问一直没人答，超过 RF_QUALIFY_TIMEOUT_DAYS
     后 AI 自己收口判未受理 —— 不催、不排队、不转人工。提出人补一句就能重开。 */
  { ..._base, id: 'portal_20260726_0004', projectId: null, stage: 'closed',
    title: '希望系统能自动生成周报',
    content: '每周写周报要翻好几个地方，很花时间。',
    proposerId: window.CURRENT_USER_ID || null,
    proposerName: (window.currentUser && window.currentUser().name) || null, proposedAt: _d(9.3),
    sourceType: 'portal', sourceLink: null,
    hintTarget: null,
    judge: { verdict: 'ask', conf: 0.44, checks: [],
      summary: '没说清是谁的周报、要覆盖哪些内容，判不出归属，也定不了做完算什么样。' },
    clarify: { kind: 'need_fact', step: 'read', askedAt: _d(8.9), round: 2,
      answer: null, answeredAt: null, unreachable: false,
      blockedWhy: '第 2 问发出后 7 天没等到回答，AI 按现有信息也判不出归属 —— 就地收口。',
      turns: [
        { role: 'ai', at: _d(9.1), step: 'read', kind: 'need_fact',
          text: '你说的周报是给谁看的？项目集负责人看的进展汇总，和你自己交给上级的工作周报，取数口径完全不同。' },
        { role: 'user', at: _d(9.0), text: '我自己交上去的那种。' },
        { role: 'ai', at: _d(8.9), step: 'read', kind: 'need_fact',
          text: '好。那它要覆盖哪些内容才算够用 —— 只要本周做完的事，还是也要下周计划和卡住的地方？' },
      ] },
    history: _hist([['qualifying', '官网投递入池 · AI 开始定性'],
      ['qualifying', '第 1 问（听懂）：周报给谁看？提出人已答'],
      ['qualifying', '第 2 问（听懂）：要覆盖哪些内容？等待回答'],
      ['closed', '发问后 7 天未收到回答，按现有信息仍判不出归属；就地判未受理，补充后可重开']], 223) },

  /* ===== P-0137 智能履约调度中台（母项目 · 规划型） ===== */
  { ..._base, id: 'bcsApp_form_90188', projectId: 'P-0137', stage: 'planned',
    title: '希望调度能提前避开施工路段',
    content: '施工信息拿不到，车派过去才发现堵死了，只能绕。',
    detail: { scenario: '调度员派单前确认路线；司机接单后按路线行驶。',
      background: '上季度因施工返工改派 87 单，平均多耗 38 分钟。',
      expected: '施工路段在派单前就被排除，因施工导致的改派下降七成。' },
    proposerId: '768696', proposerName: '王建国', proposedAt: _d(6.2),
    sourceType: 'bcs', sourceLink: 'https://bcs.invalid/item/90188',
    hintTarget: { level: 'parent', id: 'P-0137', name: '智能履约调度中台' },
    judge: { verdict: 'do', conf: 0.91, priority: 4,
      priWhy: '直接影响在跑的中短期目标「实时路况覆盖率 ≥ 95%」，且已有量化损失；排在本项目第二优先。',
      summary: '四条边界都在范围内：属路况数据源扩展，服务同一批目标用户。',
      checks: [
        { key: 'ideal', pass: true, why: '指向「履约调度全面智能化，人工仅处理异常与例外」。' },
        { key: 'users', pass: true, why: '受益方是调度员与司机，均为本项目目标用户。' },
        { key: 'value', pass: true, why: '支撑核心价值「时效最优 + 风险可预警可联动」。' },
        { key: 'scope', pass: true, why: '立项书范围含「实时数据源接入」，施工信息属同类。' },
      ] },
    /* 承接方式是**修改已有目标**，因此波及子项目 —— 这类联动是本轮评审的重点。 */
    impact: { goalOp: 'modify', goalId: 'mid-a', goalTitle: '实时路况覆盖率 ≥ 95%（v2.0）',
      before: '接入区域实时路况数据，覆盖率 ≥ 95%（口径：市级主干道）。',
      /* 用 <strong> 而不是 markdown ** —— 渲染走 rfSanitize（HTML 白名单，含 STRONG），不解析 markdown。 */
      after: '接入区域实时路况<strong>与施工计划</strong>数据，覆盖率 ≥ 95%（口径：市级主干道 + 在建施工路段）。',
      why: '本需求要的不是新目标，而是把同一目标的数据口径从「实时路况」扩到「含施工计划」。改口径比新增目标更贴合实际，也避免两条目标互相打架。',
      cascade: [
        { childId: 'P-0151', childName: '区域路况数据接入', taskOps: [
          { taskId: 'T-118', title: '区域路况数据源接入与压测', op: 'modify', started: true,
            exec: '数据接入 Agent',
            reason: '目标口径扩到「含施工计划」，这条事务的验收口径与压测样本要跟着改；已完成部分不作废。',
            diff: { field: '验收口径',
              before: '市级主干道实时路况覆盖率 ≥ 95%，压测样本取主干道高峰时段。',
              after: '市级主干道 + 在建施工路段覆盖率 ≥ 95%，压测样本增加施工高发区县的高峰时段。' } },
          { taskId: 'T-121', title: '路况数据字段口径梳理', op: 'stop', started: true,
            exec: '数据治理 Agent',
            reason: '这条在做的是旧口径的字段表，口径改了再梳理下去是白做，就地停止。',
            stopped: { doneSoFar: '已完成 14/22 张字段口径表（覆盖实时路况部分）',
              keep: '已产出的 14 张表不作废，转为新事务 T-126 的输入；剩余 8 张不再做。' } },
          { taskId: 'T-126', title: '施工计划数据源对接（新增）', op: 'add', started: false,
            exec: '数据接入 Agent',
            reason: '新口径要求施工计划数据，原计划里没有对应事务，新增一条承接。',
            adds: { willDo: '接入市政开放平台与交管周报两路施工计划数据，清洗后并入现有路况数据管道。',
              accept: '施工路段数据在调度侧可查，更新延迟 ≤ 24 小时。' } },
        ] },
        { childId: 'P-0191', childName: '调度算法灰度引擎', taskOps: [
          { taskId: 'T-133', title: '灰度策略配置', op: 'modify', started: true,
            exec: '算法调优 Agent',
            reason: '算法输入多了施工维度，灰度分桶要加一组对照；不影响已跑完的分桶结果。',
            diff: { field: '灰度分桶方案',
              before: '按区域分 2 组对照（试点区 / 对照区）。',
              after: '增加「含施工维度」对照组，共 3 组分桶；已跑完的 2 组结果保留继续可比。' } },
        ] },
      ] },
    plan: { goalId: 'mid-a', goalTitle: '实时路况覆盖率 ≥ 95%（v2.0）',
      execChild: { id: 'P-0151', name: '区域路况数据接入' },
      tasks: [
        { id: 'T-126', title: '施工计划数据源对接', exec: 'ai', by: '数据接入 Agent' },
        { id: 'T-127', title: '施工路段规避策略与验收口径', exec: 'ai', by: '算法调优 Agent' },
      ] },
    history: _hist([['qualifying', 'BCS 刷新入池'], ['inbox', '落点：智能履约调度中台（0.94）'],
      ['accepted', '判定：该做 · 优先级 4'],
      ['planned', '承接影响单：修改「实时路况覆盖率 ≥ 95%」口径；联动 2 个子项目 4 条事务（含 1 条停止）']], 150) },

  { ..._base, id: 'portal_20260731_0012', projectId: 'P-0137', stage: 'accepted',
    title: '异常订单希望能自动补偿而不是等人处理',
    content: '异常订单堆着等人捞，客户已经先投诉了。希望符合条件的直接自动补偿。',
    detail: { scenario: '订单被判异常后，在客户投诉前完成补偿。',
      background: '异常订单平均积压 4.2 小时，其中 61% 是客户先投诉才被处理。',
      expected: '符合规则的异常订单自动补偿，客户先投诉的比例降到 20% 以下。' },
    proposerId: '764410', proposerName: '孙悦', proposedAt: _d(2.6),
    sourceType: 'portal', sourceLink: null,
    hintTarget: { level: 'parent', id: 'P-0137', name: '智能履约调度中台' },
    judge: { verdict: 'do', conf: 0.88, priority: 5,
      priWhy: '有客户侧可见损失且规则明确，可快速见效；排在本项目最高优先。',
      summary: '属异常自愈能力扩展，四条边界均在范围内。',
      checks: [
        { key: 'ideal', pass: true, why: '「人工仅处理异常与例外」正是本项目理想化状态的原话。' },
        { key: 'users', pass: true, why: '受益方是终端客户与客服，均在目标用户内。' },
        { key: 'value', pass: true, why: '支撑「异常可自愈」这一核心价值。' },
        { key: 'scope', pass: true, why: '异常处置在立项书范围内。' },
      ] },
    history: _hist([['qualifying', '官网投递入池'], ['inbox', '落点：智能履约调度中台（0.9）'],
      ['accepted', '判定：该做 · 优先级 5（本项目最高）；等待排期']], 62) },

  { ..._base, id: 'bcsApp_form_90205', projectId: 'P-0137', stage: 'declined',
    title: '合同里的付款条款希望自动提醒',
    content: '付款节点靠人记，漏过好几次。',
    /* 归到当前登录者：让「我的需求」里能看到一条「本项目不做，但 AI 建议提给谁」的结论 */
    proposerId: window.CURRENT_USER_ID || '766120',
    proposerName: (window.currentUser && window.currentUser().name) || '周岚', proposedAt: _d(4.8),
    sourceType: 'bcs', sourceLink: 'https://bcs.invalid/item/90205',
    hintTarget: { level: 'parent', id: 'P-0137', name: '智能履约调度中台' },
    /* 驳回 + 建议：本项目不做，但告知提出人该提给哪个项目（评审确认的处理方式）。 */
    judge: { verdict: 'reroute', conf: 0.9,
      summary: '合同与付款不在本项目边界内，建议提给「财务自动化中台」。',
      rerouteTo: 'P-0118', rerouteWhy: '该项目已在做合同条款抽取，付款提醒可直接复用其抽取结果，不必在履约侧另建一套。',
      checks: [
        { key: 'ideal', pass: false, why: '本项目理想化状态围绕履约调度，不含合同履约管理。' },
        { key: 'users', pass: false, why: '受益方是财务与法务，不是调度员/司机。' },
        { key: 'value', pass: false, why: '与「时效与成本双优」无直接因果。' },
        { key: 'scope', pass: false, why: '立项书范围明确不含合同类事务。' },
      ] },
    history: _hist([['qualifying', 'BCS 刷新入池'], ['inbox', '落点：智能履约调度中台（提出人指定）'],
      ['declined', '判定：该转项目 · 建议提给「财务自动化中台」；已告知提出人并附建议']], 115) },

  /* ===== P-0137 母项目 · 承接后派发给子项目「区域路况数据接入」执行 ===== */
  { ..._base, id: 'bcsApp_form_90142', projectId: 'P-0137', stage: 'doing',
    title: '希望路况数据能覆盖到县级',
    content: '现在只到市一级，县里的路况完全是盲区。',
    detail: { scenario: '跨县配送线路的路线规划。',
      background: '县级线路占单量 23%，目前完全无路况数据，全靠司机经验。',
      expected: '县级路况可用，跨县线路的到达时间预估误差收敛到 15% 以内。' },
    proposerId: '768696', proposerName: '王建国', proposedAt: _d(12.4),
    sourceType: 'bcs', sourceLink: 'https://bcs.invalid/item/90142',
    hintTarget: { level: 'parent', id: 'P-0137', name: '智能履约调度中台' },
    judge: { verdict: 'do', conf: 0.93, priority: 4,
      priWhy: '覆盖面扩展直接计入在跑的中短期目标，且有明确单量占比支撑。',
      summary: '路况数据接入已在做，县级扩展是同一件事的范围延伸。',
      checks: [
        { key: 'ideal', pass: true, why: '指向「路况数据全域可用」。' },
        { key: 'users', pass: true, why: '受益方为调度员与司机。' },
        { key: 'value', pass: true, why: '直接提升覆盖率这一核心指标。' },
        { key: 'scope', pass: true, why: '在中短期目标「实时路况覆盖率」范围内。' },
      ] },
    plan: { goalId: 'phase-a2', goalTitle: '阶段目标 · 路况覆盖率 ≥ 95%',
      execChild: { id: 'P-0151', name: '区域路况数据接入' },
      tasks: [{ id: 'T-118', title: '区域路况数据源接入与压测', exec: 'ai', by: '数据接入 Agent' }] },
    history: _hist([['qualifying', 'BCS 刷新入池'], ['inbox', '落点：智能履约调度中台（0.96）'],
      ['accepted', '判定：该做 · 优先级 4'],
      ['planned', '承接阶段目标「路况覆盖率 ≥ 95%」，派发给子项目「区域路况数据接入」，拆出事务 T-118'],
      ['doing', 'T-118 已派发给数据接入 Agent，执行中']], 298) },

  { ..._base, id: 'fb_20260801_0015', projectId: 'P-0137', stage: 'inbox',
    title: '数据源断流的时候希望有告警',
    content: '上周源断了两小时没人发现，调度一直用旧数据。',
    /* 归到当前登录者：让「我的需求」里能看到一条已进项目、正在被项目 AI 判的 */
    proposerId: window.CURRENT_USER_ID || '762845',
    proposerName: (window.currentUser && window.currentUser().name) || '赵磊', proposedAt: _h(11),
    sourceType: 'feedback', sourceLink: null,
    hintTarget: { level: 'parent', id: 'P-0137', name: '智能履约调度中台' },
    history: _hist([['qualifying', '站内反馈入池 · 来源模块：项目主页'],
      ['inbox', '落点：智能履约调度中台（0.92）；等待项目 AI 判定该不该做']], 11) },

  { ..._base, id: 'bcsApp_form_90244', projectId: 'P-0137', stage: 'merged',
    title: '路况数据希望覆盖更多区域',
    content: '现在能看的区域太少了。',
    proposerId: '769812', proposerName: '李强', proposedAt: _h(38),
    sourceType: 'bcs', sourceLink: 'https://bcs.invalid/item/90244',
    judge: { verdict: 'dup', conf: 0.89, mergedInto: 'bcsApp_form_90142',
      summary: '与「希望路况数据能覆盖到县级」同义，已并入该条，本条只留痕。', checks: [] },
    history: _hist([['qualifying', 'BCS 刷新入池'], ['inbox', '落点：智能履约调度中台'],
      ['merged', '与 bcsApp_form_90142 同义，已并入']], 38) },

  /* ===== P-0129 客服知识中枢重构（母项目）· 承接后派发给子项目「智能工单分派系统」 ===== */
  { ..._base, id: 'portal_20260728_0003', projectId: 'P-0129', stage: 'doing',
    title: '工单分派希望考虑客服擅长的领域',
    content: '技术类工单派给不熟的客服，来回转好几次。',
    detail: { scenario: '工单进入分派队列时。',
      background: '技术类工单平均转派 2.4 次，客户等待时间因此翻倍。',
      expected: '技术类工单一次分派命中率提升到 85%，平均转派次数降到 1 次以内。' },
    proposerId: '764410', proposerName: '孙悦', proposedAt: _d(14.1),
    sourceType: 'portal', sourceLink: null,
    hintTarget: { level: 'parent', id: 'P-0129', name: '客服知识中枢重构' },
    judge: { verdict: 'do', conf: 0.94, priority: 5,
      priWhy: '在跑的中短期目标就是分派准确率，这条是最直接的抓手；排最高优先。',
      summary: '分派策略调整，判据全部在范围内。',
      checks: [
        { key: 'ideal', pass: true, why: '指向「工单一次分派即到位」。' },
        { key: 'users', pass: true, why: '受益方是客服与客户。' },
        { key: 'value', pass: true, why: '直接提升分派准确率。' },
        { key: 'scope', pass: true, why: '分派策略在立项书范围内。' },
      ] },
    plan: { goalId: 'phase-b2', goalTitle: '阶段目标 · 工单分派准确率 ≥ 88%',
      execChild: { id: 'P-0173', name: '智能工单分派系统' },
      tasks: [
        { id: 'T-204', title: '客服能力标签体系建立', exec: 'human', by: '苏婧（共创）' },
        { id: 'T-206', title: '分派策略加入能力维度', exec: 'ai', by: '算法调优 Agent' },
      ] },
    history: _hist([['qualifying', '官网投递入池'], ['inbox', '落点：客服知识中枢重构（0.97）'],
      ['accepted', '判定：该做 · 优先级 5'],
      ['planned', '承接阶段目标「分派准确率 ≥ 88%」，派发给子项目「智能工单分派系统」，拆出 T-204 / T-206'],
      ['doing', '两条事务已派发，执行中']], 338) },

  { ..._base, id: 'fb_20260802_0021', projectId: 'P-0129', stage: 'accepted',
    title: '希望能看到某个客服当前手上有多少工单',
    content: '派单的时候不知道对方忙不忙，容易把活堆到一个人身上。',
    detail: { scenario: '人工介入调整分派时。',
      background: '上月有 3 名客服单日工单量超均值两倍，处理时长明显变长。',
      expected: '分派界面能看到当前在手量，负载不均的情况减少。' },
    proposerId: '767742', proposerName: '吴芳', proposedAt: _d(3.3),
    sourceType: 'feedback', sourceLink: null,
    hintTarget: { level: 'parent', id: 'P-0129', name: '客服知识中枢重构' },
    judge: { verdict: 'do', conf: 0.86, priority: 2,
      priWhy: '有价值但不影响在跑的阶段目标，且属展示层改进；排低优先，不抢占分派准确率的资源。',
      summary: '负载可见性改进，在本项目范围内。',
      checks: [
        { key: 'ideal', pass: true, why: '服务于分派质量。' },
        { key: 'users', pass: true, why: '受益方是分派人与客服。' },
        { key: 'value', pass: true, why: '间接支撑准确率与时效。' },
        { key: 'scope', pass: true, why: '在分派能力范围内。' },
      ] },
    history: _hist([['qualifying', '站内反馈入池 · 来源模块：执行事务池'],
      ['inbox', '落点：客服知识中枢重构（0.93）'],
      ['accepted', '判定：该做 · 优先级 2；排在准确率相关需求之后']], 79) },

  { ..._base, id: 'bcsApp_form_90277', projectId: 'P-0129', stage: 'done',
    title: '客诉工单希望按紧急程度自动排序',
    content: '现在按时间排，紧急的沉到下面了。希望 AI 判紧急度并置顶。',
    proposerId: '764410', proposerName: '孙悦', proposedAt: _d(28.4),
    sourceType: 'bcs', sourceLink: 'https://bcs.invalid/item/90277',
    hintTarget: { level: 'parent', id: 'P-0129', name: '客服知识中枢重构' },
    judge: { verdict: 'do', conf: 0.91, priority: 4, priWhy: '客诉时效直接影响满意度。',
      summary: '排序策略调整，范围内。', checks: [] },
    plan: { goalId: 'phase-b2', goalTitle: '阶段目标 · 工单分派准确率 ≥ 88%',
      execChild: { id: 'P-0173', name: '智能工单分派系统' },
      tasks: [{ id: 'T-199', title: '紧急度判定与排序策略', exec: 'ai', by: '算法调优 Agent' }] },
    history: _hist([['qualifying', 'BCS 刷新入池'], ['inbox', '落点：客服知识中枢重构'],
      ['accepted', '判定：该做 · 优先级 4'], ['planned', '派发给「智能工单分派系统」，拆出 T-199'],
      ['doing', 'T-199 执行中'], ['done', '验收通过回灌：紧急工单平均响应缩短 41%']], 682) },

  /* 人工改判样本：AI 判「不该做」，人事后进来看，认为前提已具备 → 改判为该做。
     AI 原判与理由原样留档（override.aiVerdict / aiSummary），改判可撤回；
     改判后仍由 AI 从「已受理」接着排优先级，不是人接管。 */
  { ..._base, id: 'fb_20260730_0009', projectId: 'P-0129', stage: 'accepted',
    title: '希望工单能直接转给外部供应商',
    content: '有些问题我们处理不了，想直接转给厂商。',
    proposerId: '770338', proposerName: '郑辉', proposedAt: _d(8.6),
    sourceType: 'feedback', sourceLink: null,
    judge: { verdict: 'decline', conf: 0.84,
      summary: '在本项目范围内但当期不做：外部协同需先有供应商接口与责任边界约定，当前不具备前提。',
      checks: [
        { key: 'ideal', pass: true, why: '与「工单一次到位」方向不冲突。' },
        { key: 'users', pass: true, why: '受益方是客服。' },
        { key: 'value', pass: false, why: '外部协同的收益无法量化，且当期无供应商接口。' },
        { key: 'scope', pass: false, why: '跨组织协同不在本阶段范围内。' },
      ] },
    override: { from: 'declined', to: 'accepted', by: '苏婧', at: _d(1.4),
      aiVerdict: 'decline', aiSummary: '外部协同需先有供应商接口与责任边界约定，当前不具备前提。',
      why: '供应商接口上个月已随对账项目上线，责任边界也写进了新版合同 —— AI 判定时依据的前提已经不成立。' },
    history: [..._hist([['qualifying', '站内反馈入池'], ['inbox', '落点：客服知识中枢重构'],
      ['declined', '判定：不该做 · 前提不具备；理由已回复提出人']], 207),
      { stage: 'accepted', at: _d(1.4), by: '苏婧 · 人工改判',
        note: '前提已具备（供应商接口已上线、责任边界已约定），改判为该做；交回 AI 排优先级' }] },
];

/* ------------------------------------------------------------
   会话内新投递 + 选择器
   ------------------------------------------------------------ */
if (!window.__RF_INBOX) window.__RF_INBOX = [];
function rfAll() { return [...window.__RF_INBOX, ...RF_DIRECT_SAMPLES, ...RF_REQS]; }

/* ------------------------------------------------------------
   直通事务（过渡通道）：需求 = 一条完整独立的执行事务
   ------------------------------------------------------------
   与「规划承接」并行的第二条通道。规划承接是理想态：进母项目需求漏斗池，
   AI 定性 → 判该不该做 → 承接目标 → 拆事务派发。直通执行给过渡阶段用，
   提出人自己判断「这就是一件独立的事」，系统只做三步：
     ① 信息打包 —— 需求原文（标题 / 详情 / 三段说明 / 附件）**原封不动**映射成
        事务说明书，不调用任何 AI 做预处理；
     ② 直接对接 —— 打包件直进所选母项目的执行事务池，无交互派发 AI 员工平台（A2A）；
     ③ 无交互返回 —— 产出直接回给提出人（消息 + 我的需求），中途不问任何问题。
   边界（这条通道**故意不做**的事）：
     · 不定性、不查重、不判该不该做 —— 这个判断由提出人自己兜；
     · 不挂任何目标、不产生承接影响单 —— 对五层目标体系零影响；
     · 事务池里带「直通需求」标，与规划拆出的事务可区分、可审计。
   ⚠后端契约：POST /api/projects/{pid}/direct-tasks { requirement_payload 原文快照 }
     → 创建 exec_task(direct=true) 并触发 A2A 派发；A2A 回调置 returned + 产出物 + 通知提出人。 */
const RF_DIRECT_STEPS = [
  { key: 'packed',   label: '信息打包',   icon: 'package', desc: '需求原文原封不动打包成事务说明书，未经任何 AI 预处理' },
  { key: 'sent',     label: '已派发',     icon: 'send',    desc: '无交互派发 AI 员工平台，中途不会问你任何问题' },
  { key: 'returned', label: '产出已返回', icon: 'inbox',   desc: 'AI 员工平台的最终产出直接返回给你' },
];
const RF_DIRECT_STEP_MAP = Object.fromEntries(RF_DIRECT_STEPS.map(s => [s.key, s]));

/* 把 direct 事务落进执行事务池（会话内 mock：unshift 进 TP_TASKS，看板即时可见）。
   ⚠后端契约：真实为服务端创建 exec_task；此处仅演示形状。 */
function rfSeedDirectTask(task) {
  if (Array.isArray(window.TP_TASKS) && !window.TP_TASKS.some(t => t.id === task.id)) window.TP_TASKS.unshift(task);
}

/* rfPushDirect — 直通投递：原文打包 → 落事务池 → 无交互派发。
   注意通篇没有任何 AI 判定调用 —— 打包是逐字段映射，不是摘要。 */
function rfPushDirect({ title, content, detail = null, attachments = [], proposerId = null, proposerName,
                        sourceType = 'portal', hintTarget, sourceLink = null }) {
  const now = new Date().toISOString();
  const taskId = 'T-' + (900 + (window.__RF_DIRECT_SEQ = (window.__RF_DIRECT_SEQ || 6) + 1));
  const item = {
    ..._base, id: sourceType + '_direct_' + Date.now(), title, content: content || '',
    detail, attachments, proposerId, proposerName: proposerName || null, proposedAt: now,
    sourceType, sourceLink,
    projectId: hintTarget.id, hintTarget, mode: 'direct', stage: 'doing',
    direct: { taskId, status: 'sent', packedAt: now, sentAt: now, returnedAt: null, output: null },
    history: [
      { stage: 'doing', at: now, by: '执行事务池', note: '直通执行：原文打包为独立事务 ' + taskId + '（未经 AI 预处理），进入「' + hintTarget.name + '」执行事务池；不定性、不挂目标' },
      { stage: 'doing', at: now, by: 'AI 员工平台', note: '已无交互派发 AI 员工平台；产出返回后直接通知提出人' },
    ],
  };
  window.__RF_INBOX = [item, ...window.__RF_INBOX];
  rfSeedDirectTask({
    id: taskId, title, desc: (rfPlain(content) || '').slice(0, 60), direct: true,
    subCatId: 'SC-PD-01', status: 'doing', exec: 'ai',
    byName: 'AI 员工平台', bySub: 'AI 员工 · 直通承接（无交互）', progress: 10,
    six: { why: '提出人直通需求，原文：' + (rfPlain(content) || ''),
      what: title,
      context: (detail && detail.scenario) || '',
      scope: '按需求原文执行；未经定性，不挂任何目标',
      deliver: (detail && detail.expected) || '以 AI 员工平台产出为准',
      accept: (detail && detail.expected) || '产出返回提出人确认',
      how: '直通通道：无交互派发，产出直接返回提出人',
      resources: attachments.length ? attachments.map(a => a.name).join('、') : '',
      est: '—', dl: '—' },
  });
  return item;
}

/* 直通样本（归当前登录者，让「我的需求」与执行事务池都有现成条目可看）：
   一条派发中、一条产出已返回。 */
const RF_DIRECT_SAMPLES = [
  { ..._base, id: 'portal_direct_20260803_0002', mode: 'direct', projectId: 'P-0137', stage: 'doing',
    title: '给客户导出的对账单加公司抬头和防篡改水印',
    content: '现在导出的对账单是白底的，客户要求带我们公司抬头，还要有防篡改水印。',
    proposerId: window.CURRENT_USER_ID || null,
    proposerName: (window.currentUser && window.currentUser().name) || null, proposedAt: _h(5.2),
    sourceType: 'portal', sourceLink: null,
    hintTarget: { level: 'parent', id: 'P-0137', name: '智能履约调度中台' },
    direct: { taskId: 'T-905', status: 'sent', packedAt: _h(5.2), sentAt: _h(5.1), returnedAt: null, output: null },
    history: [
      { stage: 'doing', at: _h(5.2), by: '执行事务池', note: '直通执行：原文打包为独立事务 T-905（未经 AI 预处理）；不定性、不挂目标' },
      { stage: 'doing', at: _h(5.1), by: 'AI 员工平台', note: '已无交互派发 AI 员工平台；产出返回后直接通知提出人' },
    ] },
  { ..._base, id: 'fb_direct_20260801_0001', mode: 'direct', projectId: 'P-0129', stage: 'done',
    title: '帮助中心常见问题页的移动端截图全部换成新版界面',
    content: '帮助中心还挂着旧版界面的截图，用户照着找不到按钮。共 12 张，都在常见问题页。',
    proposerId: window.CURRENT_USER_ID || null,
    proposerName: (window.currentUser && window.currentUser().name) || null, proposedAt: _d(3.1),
    sourceType: 'feedback', sourceLink: null,
    hintTarget: { level: 'parent', id: 'P-0129', name: '客服知识中枢重构' },
    direct: { taskId: 'T-906', status: 'returned', packedAt: _d(3.1), sentAt: _d(3.1), returnedAt: _d(2.2),
      output: '12 张截图已按新版界面重截并替换，帮助中心 v2.3 已发布上线；替换清单与源文件包已随回执返回（AI 员工平台回执 A2A-7741）。' },
    history: [
      { stage: 'doing', at: _d(3.1), by: '执行事务池', note: '直通执行：原文打包为独立事务 T-906（未经 AI 预处理）；不定性、不挂目标' },
      { stage: 'doing', at: _d(3.1), by: 'AI 员工平台', note: '已无交互派发 AI 员工平台' },
      { stage: 'done', at: _d(2.2), by: 'AI 员工平台', note: '产出已返回提出人：12 张截图替换完成，帮助中心 v2.3 已发布（回执 A2A-7741）' },
    ] },
];
/* 样本对应的事务池条目（一次性种子；TP_TASKS 在 pages_claim_data.jsx，先加载） */
if (!window.__RF_DIRECT_SEEDED) {
  window.__RF_DIRECT_SEEDED = true;
  rfSeedDirectTask({ id: 'T-905', title: '给客户导出的对账单加公司抬头和防篡改水印',
    desc: '直通需求：对账单导出样式改造，客户要求公司抬头 + 防篡改水印。', direct: true,
    subCatId: 'SC-RD-02', status: 'doing', exec: 'ai',
    byName: 'AI 员工平台', bySub: 'AI 员工 · 直通承接（无交互）', progress: 55,
    six: { why: '提出人直通需求，原文：现在导出的对账单是白底的，客户要求带公司抬头，还要有防篡改水印。',
      what: '给客户导出的对账单加公司抬头和防篡改水印',
      scope: '按需求原文执行；未经定性，不挂任何目标',
      deliver: '以 AI 员工平台产出为准', accept: '产出返回提出人确认',
      how: '直通通道：无交互派发，产出直接返回提出人', est: '—', dl: '—' } });
  rfSeedDirectTask({ id: 'T-906', title: '帮助中心常见问题页的移动端截图全部换成新版界面',
    desc: '直通需求：12 张旧版界面截图更新为新版。', direct: true,
    subCatId: 'SC-PD-01', status: 'done', exec: 'ai',
    byName: 'AI 员工平台', bySub: 'AI 员工 · 直通承接 · 产出已返回', progress: 100,
    six: { why: '提出人直通需求，原文：帮助中心还挂着旧版界面的截图，用户照着找不到按钮。共 12 张。',
      what: '帮助中心常见问题页的移动端截图全部换成新版界面',
      scope: '按需求原文执行；未经定性，不挂任何目标',
      deliver: '12 张新版截图 + 替换上线', accept: '产出返回提出人确认',
      how: '直通通道：无交互派发，产出直接返回提出人', est: '—', dl: '—' } });
}

/* rfPush — 投递。
   两条路：
     · 提出人已选到具体项目（parent/child）→ 直接进该项目的池（stage='inbox'，零中转）。
     · 只选项目集 / 不确定 → 进 qualifying **定性中**：这条还只是一个意图，
       归提出人，不属于任何项目、也不进任何管理队列；AI 直接与提出人把它定性成需求。
   ⚠后端契约：POST /api/projects/{pid}/requirements —— 定性期 pid 未知，
     需后端补一个「未归属暂存 + 定性完成后迁移」的路径，或允许 pid 为空的收件端点。 */
function rfPush({ title, content, detail = null, attachments = [], proposerId = null, proposerName,
                  sourceType = 'portal', hintTarget = null, sourceLink = null, module }) {
  const now = new Date().toISOString();
  const direct = hintTarget && (hintTarget.level === 'parent' || hintTarget.level === 'child');
  const stage = direct ? 'inbox' : 'qualifying';
  const note = (RF_SOURCE[sourceType] || {}).label + '入池'
    + (module ? ' · 来源模块：' + module : '')
    + (direct ? ' · 提出人已指定落点：' + hintTarget.name : ' · AI 开始定性');
  const item = {
    ..._base, id: `${sourceType}_${Date.now()}`, title, content: content || '',
    detail, attachments,
    proposerId, proposerName: proposerName || null, proposedAt: now,
    sourceType, sourceLink,
    projectId: direct ? hintTarget.id : null,
    hintTarget, stage,
    history: [{ stage, at: now, by: RF_STAGES[stage].ai, note }],
  };
  window.__RF_INBOX = [item, ...window.__RF_INBOX];
  return item;
}

/* rfForProject — **项目内视图的唯一入口**：只取属于该项目的需求。
   这是评审修正的核心：池按项目切，不再有跨项目总池。 */
function rfForProject(list, projectId) {
  /* 直通事务不进需求漏斗池：它没经过也不需要定性，只活在执行事务池与提出人的「我的需求」里 */
  return list.filter(r => r.projectId === projectId && r.mode !== 'direct');
}
/* rfQualifying — 正在定性的意图。**不是队列、不设管理页面**：
   它只出现在提出人自己的「我的需求」和消息里，没有任何第三方要来看这堆东西。 */
function rfQualifying(list) { return list.filter(r => r.stage === 'qualifying'); }
/* rfMine — 提出人视角：我提过的所有需求（含定性中 / 未受理 / 已进项目的）。
   这是定性期条目唯一的落脚处 —— 需求归提出人，不归管理者。
   ⚠后端契约：GET /api/requirements?proposer_id={uid}（当前后端只有项目作用域接口，需补）。 */
function rfMine(list, userId) {
  const uid = userId || window.CURRENT_USER_ID;
  return list.filter(r => r.proposerId && r.proposerId === uid);
}
/* rfQualifyStep — 这条意图当前卡/走到定性的哪一步（RF_QUALIFY_STEPS 的 key）。 */
function rfQualifyStep(item) {
  if (item.stage !== 'qualifying' && item.stage !== 'closed') return 'call';
  const c = item.clarify;
  if (c && !c.answer) return c.step || (RF_CLARIFY[c.kind] || {}).step || 'read';
  return item.judge ? 'call' : 'read';
}
/* rfTurns — 定性对话归一：新数据直接有 turns；旧数据只有「一问一答」，此处补成对话形状，
   让 UI 只认一种结构。 */
function rfTurns(item) {
  const c = item && item.clarify;
  if (!c) return [];
  if (c.turns && c.turns.length) return c.turns;
  const m = RF_CLARIFY[c.kind] || {};
  const t = [{ role: 'ai', at: c.askedAt, step: c.step || m.step, kind: c.kind,
    text: m.q || '', options: c.options || null }];
  if (c.answer) t.push({ role: 'user', at: c.answeredAt, text: c.answer, pick: c.options ? c.answer : undefined });
  return t;
}
/* ------------------------------------------------------------
   人工改判：rfOverride / rfUndoOverride
   ------------------------------------------------------------
   语义边界（很容易做错，写清楚）：
     · 改判**不是审批**。没有「待审批」列表，AI 不会停下来等谁批。
     · 改判**不是接管**。人只把状态挪一格并说明依据，后续仍由 AI 推进。
     · 改判**必须留档**。AI 原判与理由存进 override，随时能撤回到原判。
   ⚠后端契约：PATCH /api/requirements/{id}/override { to_stage, reason }
     —— 服务端写 override 表 + funnel_stage + append-only 留痕（actor 为真人账号），
     并把 reason 作为该项目后续判定的上下文（避免 AI 下次同样判错）。 */
function rfOverride(item, toStage, why, actor) {
  const at = new Date().toISOString();
  const t = RF_OVERRIDE_TARGETS.find(x => x.stage === toStage) || {};
  return { ...item, stage: toStage,
    override: { from: item.stage, to: toStage, why, by: actor || '人工改判', at,
      aiVerdict: item.judge ? item.judge.verdict : null,
      aiSummary: item.judge ? item.judge.summary : null },
    history: [...(item.history || []), { stage: toStage, at, by: (actor || '人工') + ' · 人工改判',
      note: (t.label || '改判') + '：' + why }] };
}
/* rfUndoOverride — 撤回改判，回到 AI 原来的结论。同样留痕。 */
function rfUndoOverride(item, actor) {
  const o = item.override;
  if (!o) return item;
  const at = new Date().toISOString();
  return { ...item, stage: o.from, override: null,
    history: [...(item.history || []), { stage: o.from, at, by: (actor || '人工') + ' · 撤回改判',
      note: '撤回改判，回到 AI 的原判「' + ((RF_STAGES[o.from] || {}).label || o.from) + '」' }] };
}
function rfIsOverridden(r) { return !!r.override; }

/* rfWaitingClarify — 有澄清待提出人回答的（消息提醒的数据源）。 */
function rfWaitingClarify(list) { return list.filter(r => r.clarify && !r.clarify.answer); }

/* rfByPriority — 项目内主视图：已受理及之后的按优先级降序，未判定的排在最前。
   为什么按优先级而不是按阶段：项目内一次只有十几条，该问的是「先做哪个」。 */
function rfByPriority(list) {
  const w = { qualifying: -1, inbox: 0, accepted: 1, planned: 2, doing: 3, done: 4, declined: 5, merged: 6, closed: 7 };
  return [...list].sort((a, b) => {
    const pa = (a.judge && a.judge.priority) || 0, pb = (b.judge && b.judge.priority) || 0;
    if (pa !== pb) return pb - pa;
    if (w[a.stage] !== w[b.stage]) return w[a.stage] - w[b.stage];
    return new Date(b.proposedAt || 0) - new Date(a.proposedAt || 0);
  });
}
function rfByStage(list) {
  const g = {}; RF_ALL_STAGES.forEach(s => { g[s] = []; });
  list.forEach(r => { (g[r.stage] || (g[r.stage] = [])).push(r); });
  return g;
}
function rfStageCounts(list) {
  const g = rfByStage(list);
  return RF_ALL_STAGES.map(s => ({ stage: s, n: g[s].length }));
}
function rfStuckDays(r) {
  const h = [...(r.history || [])].reverse().find(x => x.stage === r.stage);
  if (!h) return 0;
  return Math.floor((Date.now() - new Date(h.at).getTime()) / 86400e3);
}
function rfIsStuck(r) {
  return !['done', 'declined', 'merged', 'closed'].includes(r.stage) && rfStuckDays(r) >= RF_STUCK_DAYS;
}
/* rfHasCascade — 承接影响单里是否有子项目联动（母项目视图上要显眼标出）。 */
function rfHasCascade(r) { return !!(r.impact && r.impact.cascade && r.impact.cascade.length); }
/* rfStopCount — 联动里要「停掉已开始事务」的条数。不可逆损失，必须显式计数。 */
function rfStopCount(r) {
  if (!rfHasCascade(r)) return 0;
  return r.impact.cascade.reduce((n, c) =>
    n + c.taskOps.filter(t => t.op === 'stop' && t.started).length, 0);
}

/* rfFilter — 统一筛选。
   ⚠后端契约：后端**没有**搜索 / 筛选 / 排序参数，本函数为前端在已拉取数据上的筛选；
   UI 必须显式标注「仅筛选已加载数据」。 */
function rfFilter(list, { stage = 'all', verdict = 'all', source = 'all', q = '', stuck = false } = {}) {
  const kw = q.trim().toLowerCase();
  return list.filter(r => {
    if (stage !== 'all' && r.stage !== stage) return false;
    if (verdict !== 'all' && (!r.judge || r.judge.verdict !== verdict)) return false;
    if (source !== 'all' && r.sourceType !== source) return false;
    if (stuck && !rfIsStuck(r)) return false;
    if (kw && !`${r.title} ${r.content} ${r.proposerName || ''} ${r.id}`.toLowerCase().includes(kw)) return false;
    return true;
  });
}
function rfCanonical(r, list) {
  if (!r.judge || !r.judge.mergedInto) return null;
  return list.find(x => x.id === r.judge.mergedInto) || null;
}

/* ------------------------------------------------------------
   展示层纯函数（时间 / 富文本 / 外链安全）
   —— 对应交接文档第 4 节的前端硬性要求
   ------------------------------------------------------------ */
function rfLocalTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false });
}
function rfRel(iso) {
  if (!iso) return '时间未提供';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' 分钟前';
  if (s < 86400) return Math.round(s / 3600) + ' 小时前';
  if (s < 86400 * 30) return Math.round(s / 86400) + ' 天前';
  return rfLocalTime(iso).slice(0, 10);
}
function rfName(r) { return r.proposerName || (r.proposerId ? '用户 ' + r.proposerId : '提出人未提供'); }
function rfSafeHref(href) {
  if (!href) return null;
  try { const u = new URL(href, location.href);
    return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : null;
  } catch { return null; }
}
const RF_ALLOW_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'BR', 'P', 'UL', 'OL', 'LI', 'CODE', 'A', 'SPAN']);
/* rfSanitize — 富文本净化：BCS 的 content 可能含 HTML，禁止直接注入。
   白名单标签 + 白名单属性 + a[href] 协议校验；其余节点降级为纯文本。
   ⚠安全要求来自交接文档第 4.6 条。真实工程建议换 DOMPurify。 */
function rfSanitize(html) {
  const tpl = document.createElement('template'); // 惰性解析：img onerror 等不会在净化前触发
  tpl.innerHTML = String(html || '');
  const walk = (node) => {
    [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) return;
      if (n.nodeType !== 1) { n.remove(); return; }
      if (!RF_ALLOW_TAGS.has(n.tagName)) { n.replaceWith(document.createTextNode(n.textContent || '')); return; }
      [...n.attributes].forEach(a => { if (!(n.tagName === 'A' && a.name === 'href')) n.removeAttribute(a.name); });
      if (n.tagName === 'A') {
        const safe = rfSafeHref(n.getAttribute('href'));
        if (!safe) { n.replaceWith(document.createTextNode(n.textContent || '')); return; }
        n.setAttribute('href', safe); n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener noreferrer');
      }
      walk(n);
    });
  };
  walk(tpl.content);
  return tpl.innerHTML;
}
function rfPlain(html) {
  const d = document.createElement('template'); d.innerHTML = String(html || ''); // 惰性解析，同 rfSanitize
  return (d.content.textContent || '').replace(/\s+/g, ' ').trim();
}

/* ------------------------------------------------------------
   澄清回路：发消息提醒 / 回答澄清
   ------------------------------------------------------------ */
/* 「AI 要你确认」是**提出人的个人消息**，不是任何项目池的内容 ——
   所以它只出现在顶栏用户头像的消息中心里，页内不再单列提示条。
   NOTIF_TYPE 定义在 pages_opinion_data.jsx，本文件后加载，直接扩展一个类型。 */
if (window.NOTIF_TYPE) {
  window.NOTIF_TYPE.clarify = { label: '待你确认', icon: 'message-circle-question',
    c: 'var(--ai)', bg: 'var(--ai-soft)' };
}

/* rfProposerReachable — 提出人是否可回问。
   匿名投递（proposerId 与 proposerName 都为空）时没有人可问，澄清回路走不通。
   ⚠后端契约：可达性应由服务端判定（提出人是否有有效账号 / 通知通道），前端不猜。 */
function rfProposerReachable(item) { return !!(item.proposerId || item.proposerName); }

/* rfAskClarify — AI 判不动 → 记澄清 + 给提出人发消息（复用全站 pushNotif）。
   nav 带 clarifyId：消息详情里的「去处理」会跳到需求池并直接打开这条的澄清抽屉
   （见 app.jsx 的 window.__msgNav 与 pages_funnel.jsx 注册的 window.__rfOpenClarify）。

   提出人不可达时（匿名投递）不发消息，也不假装在等回答：
   把 clarify 标为 unreachable 并记下理由，需求压在当前阶段。这是「不转人工」原则
   的边界——没有人可问，就只能等同类需求再次出现或人工主动捞，界面必须说清。

   ⚠后端契约：真实为写澄清表 + POST /api/notifications（按 recipient 投递，带跳转目标）。
     当前后端通知类型枚举无 clarify、通知体也无跳转目标字段，两项都需补，
     否则这条消息只能活在前端会话内。 */
function rfAskClarify(item, kind, options) {
  const reachable = rfProposerReachable(item);
  const at = new Date().toISOString();
  const m = RF_CLARIFY[kind] || {};
  const prev = rfTurns(item);
  if (!reachable) return rfCloseOut(item, '没有可回问的提出人（匿名投递）—— 定性走不下去，当场收口。');
  item.clarify = { kind, step: m.step, askedAt: at, options: options || m.options || null,
    round: (item.clarify && item.clarify.round || 0) + 1,
    turns: [...prev, { role: 'ai', at, step: m.step, kind, text: m.q, options: options || null }],
    answer: null, answeredAt: null, unreachable: false, blockedWhy: null };
  if (window.pushNotif) {
    window.pushNotif({ to: rfName(item), toId: item.proposerId || null, type: 'clarify', fbId: item.id,
      module: '我的需求', nav: { route: 'my-reqs', clarifyId: item.id, label: '去回答' },
      text: `你提的「${item.title}」，AI 想跟你确认一件事：${m.q}` });
  }
  return item;
}
/* rfCloseOut — AI 自己收口：定性没走完就结束，写清为什么。
   这是「不转人工」原则的兜底 —— 走不下去时给一个**有理由的终态**，
   而不是把条目丢进某个队列等人来看。提出人补充后可重开（rfReopen）。
   ⚠后端契约：PATCH /api/requirements/{id} 写 funnel_stage='closed' + close_reason。 */
function rfCloseOut(item, why) {
  const at = new Date().toISOString();
  return { ...item, stage: 'closed',
    clarify: item.clarify ? { ...item.clarify, unreachable: !rfProposerReachable(item), blockedWhy: why } : null,
    history: [...(item.history || []), { stage: 'closed', at, by: RF_STAGES.closed.ai, note: why }] };
}
/* rfReopen — 提出人补充后重开定性。不需要任何人审批，补了就接着跑。 */
function rfReopen(item, note) {
  const at = new Date().toISOString();
  return { ...item, stage: 'qualifying',
    clarify: item.clarify ? { ...item.clarify, unreachable: false, blockedWhy: null } : null,
    history: [...(item.history || []), { stage: 'qualifying', at, by: RF_STAGES.qualifying.ai,
      note: note || '提出人补充了信息，定性重开' }] };
}
/* rfAnswerClarify — 提出人回了一句，定性接着往下走。三种走向：
     ① 答的是「找归属」→ 归属定了，定性收束：进该项目的池，交项目 AI 判该不该做。
     ② 还有下一问且没到轮次上限 → AI 当场接着问（多轮对话，仍不转人工）。
     ③ 到轮次上限或没有下一问 → AI 按现有信息自己收口。
   ⚠后端契约：POST /api/requirements/{id}/qualify/answer，返回下一问或最终结论。 */
function rfAnswerClarify(item, answer, answerText) {
  const at = new Date().toISOString();
  const c = item.clarify || {};
  const said = answerText || (c.options || []).reduce((s, o) => o.id === answer ? o.label : s, '') || answer;
  const turns = [...rfTurns(item), { role: 'user', at, text: said, pick: c.options ? answer : undefined }];
  const base = { ...item, clarify: { ...c, turns, answer, answeredAt: at } };

  /* ① 归属问题答完 = 定性完成 */
  if (c.kind === 'pick_project') {
    return { ...base, projectId: answer, stage: 'inbox', judge: null,
      history: [...item.history,
        { stage: 'qualifying', at, by: RF_STAGES.qualifying.ai, note: `提出人确认归属：${rfProjName(answer)}；定性完成` },
        { stage: 'inbox', at, by: RF_STAGES.inbox.ai, note: '已进入该项目的需求池，交项目 AI 判该不该做' }] };
  }
  /* ② AI 接着问下一个（mock 用 clarify.next 预置；真实由后端返回） */
  const round = (c.round || 1) + 1;
  if (c.next && round <= RF_QUALIFY_MAX_ROUNDS) {
    const m = RF_CLARIFY[c.next.kind] || {};
    return { ...base,
      clarify: { ...c, kind: c.next.kind, step: c.next.step || m.step, askedAt: at, round,
        options: c.next.options || null, answer: null, answeredAt: null,
        turns: [...turns, { role: 'ai', at, step: c.next.step || m.step, kind: c.next.kind,
          text: c.next.text || m.q, options: c.next.options || null }] },
      history: [...item.history, { stage: 'qualifying', at, by: RF_STAGES.qualifying.ai,
        note: `提出人已答；AI 接着问第 ${round} 问（${(RF_QSTEP_MAP[c.next.step || m.step] || {}).label || ''}）` }] };
  }
  /* ③ 没有下一问 / 到顶：AI 自己收口，不把问题丢给人工 */
  return { ...base, history: [...item.history, { stage: item.stage, at,
    by: RF_STAGES[item.stage].ai, note: '提出人已补充信息，AI 按现有信息给结论' }] };
}

/* ---------- 演示：为 mock 里已挂澄清的需求补发消息 ----------
   真实实现由后端在写澄清表时一并投递通知；此处只为让消息中心一进来就有内容可点。
   仅执行一次（__RF_ASK_SEEDED 闸门），避免热重载重复入列。
   跳过 unreachable 的条目：提出人不可达就没有收件人，不能拿 rfName() 的占位串当人发。 */
if (!window.__RF_ASK_SEEDED && window.pushNotif) {
  window.__RF_ASK_SEEDED = true;
  RF_REQS.filter(r => r.clarify && !r.clarify.answer && !r.clarify.unreachable).forEach(r => {
    const last = rfTurns(r).filter(t => t.role === 'ai').pop();
    window.pushNotif({ to: rfName(r), toId: r.proposerId || null, type: 'clarify', fbId: r.id,
      module: '我的需求', nav: { route: 'my-reqs', clarifyId: r.id, label: '去回答' },
      text: `你提的「${r.title}」，AI 想跟你确认一件事：${(last && last.text) || (RF_CLARIFY[r.clarify.kind] || {}).q || ''}` });
  });
}

Object.assign(window, {
  RF_STAGES, RF_BOARD_STAGES, RF_ALL_STAGES, RF_TRANSITIONS, rfNextStage,
  RF_BOUNDARY, RF_BOUNDARY_KEYS, RF_VERDICT, RF_CLARIFY, RF_FORM_FIELDS, RF_PRIORITY,
  RF_GOAL_OP, RF_TASK_OP, RF_SOURCE, RF_OVERRIDE_TARGETS, rfOverrideTargets,
  rfOverride, rfUndoOverride, rfIsOverridden, rfMotherOf,
  RF_DIRECT_STEPS, RF_DIRECT_STEP_MAP, rfPushDirect, RF_DIRECT_SAMPLES,
  RF_TARGET_LEVELS, RF_TARGETS, RF_PORTFOLIOS, RF_PF_MAP, RF_PF_PLATFORM,
  rfTargetSearch, rfTargetById, rfParentsOfPf, rfChildrenOfParent, rfProjName, rfIsMother,
  RF_CONF_GATE, RF_STUCK_DAYS, RF_PAGE_LIMIT, rfSize, RF_REQS,
  RF_REFRESH_STATES, RF_REFRESH_STEPS, RF_ERRORS,
  RF_QUALIFY_STEPS, RF_QSTEP_MAP, RF_QUALIFY_MAX_ROUNDS, RF_QUALIFY_TIMEOUT_DAYS,
  rfAll, rfPush, rfForProject, rfQualifying, rfMine, rfQualifyStep, rfTurns, rfWaitingClarify,
  rfByPriority, rfByStage, rfStageCounts, rfStuckDays, rfIsStuck,
  rfHasCascade, rfStopCount, rfFilter, rfCanonical,
  rfLocalTime, rfRel, rfName, rfSanitize, rfPlain, rfSafeHref,
  rfAskClarify, rfAnswerClarify, rfCloseOut, rfReopen, rfProposerReachable,
});
