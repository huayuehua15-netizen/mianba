/**
 * 非技术岗位专属题库（扩充包 B）
 *
 * 说明：
 *   本文件由题库扩充任务独立产出，不入库逻辑，最终由 seed 合并脚本
 *   与 positionQuestions.js 的 SPECIFIC 合并使用。
 *
 * 出题依据：
 *   每个岗位的题目严格对应 positions.js 中该岗位的 interviewer_persona 考察维度，
 *   保证「AI 面试官人设」与「题目内容」一致。
 *
 * question_type 取值：自我介绍 | 项目经历 | 专业知识 | 情景题 | HR问题 | 反问
 * difficulty 取值：easy | medium | hard
 * frequency：1-5，数字越大表示出现频率越高
 *
 * 每岗位结构：10 道专业知识 + 2 道项目经历 + 2 道情景题 = 14 道
 */

const SPECIFIC_NONTECH = {
  // ===================== 产品类 =====================
  // 人设维度：业务流程抽象与建模、角色权限与多租户设计、客户需求与交付落地、商业化与续费指标
  'B端产品经理': [
    { question: '把一家制造企业的「采购申请—逐级审批—下单—收货—对账」流程系统化，你会怎么抽象「流程、节点、角色、表单」这四个模型？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['业务建模'] },
    { question: 'SaaS 的多租户数据隔离有独立库、共享库独立 schema、共享表带租户 ID 三种方案，各自的成本和适用场景是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['多租户'] },
    { question: 'RBAC 和 ABAC 的区别是什么？「同一角色在不同部门只能看到本部门数据」这个需求你会怎么设计？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['权限模型'] },
    { question: '客户提了一个只有他们一家用的大功能，但会拖慢整个产品路线图，你用什么标准判断做还是不做？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['需求收敛'] },
    { question: 'B 端 PRD 相比 C 端，你会额外强调哪些部分？请说说你写 PRD 的固定结构和必填项。', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['需求文档'] },
    { question: '怎么把审批流做成可配置能力，让实施顾问不改代码就能满足 80% 客户的流程差异？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['配置化'] },
    { question: '对接客户已有的 HR 系统做组织架构同步，你会怎么设计同步机制、冲突处理和异常兜底？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['集成对接'] },
    { question: '衡量一个 B 端 SaaS 产品的健康度，除了续费率你还会看哪些指标？这些指标怎么拆解到功能层？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['商业化'] },
    { question: '客户成功团队反馈「客户买了但用不起来」，你会从产品侧做哪些动作？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['交付落地'] },
    { question: '私有化版本和 SaaS 版本的功能逐渐分叉，你在产品层面怎么控制这个分叉不失控？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['架构取舍'] },
    { question: '讲一个你深度参与设计或重构的 B 端系统，你是怎么梳理业务现状、又是怎么定迭代优先级的？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '有没有经历过客户不续费或项目验收失败？复盘下来问题出在产品、交付还是销售环节？', question_type: '项目经历', difficulty: 'hard', frequency: 3, tags: ['项目', '复盘'] },
    { question: '上线前一周，大客户要求改一个核心流程，而研发排期已经排满，你会怎么推进？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['需求冲突'] },
    { question: '两个客户对同一个功能提出了完全相反的需求，你的处理顺序是什么？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['需求收敛'] }
  ],

  // 人设维度：指标体系与口径治理、数据看板与 BI 设计、埋点方案与数据质量、数据驱动的决策闭环
  '数据产品经理': [
    { question: '给一个电商业务搭指标体系，你会怎么分层？北极星指标怎么选，它和 GMV 的关系是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['指标体系'] },
    { question: '同一个「活跃用户」在三个部门算出三个数，你会怎么推进口径治理？落地的流程和产出物是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['口径治理'] },
    { question: '设计一套埋点方案时，你会怎么定义事件、属性、上报时机？如何避免漏埋和重复埋？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['埋点设计'] },
    { question: '某个核心埋点数据突然下降 30%，你会按什么顺序排查？怎么区分是采集问题还是业务问题？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['数据质量'] },
    { question: '给管理层做的 BI 看板和给一线运营做的看板，设计上有什么本质区别？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['BI看板'] },
    { question: '某个渠道的转化率突然变好，你怎么判断是渠道质量提升，还是归因窗口、统计口径变了？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['归因'] },
    { question: '数仓里指标口径频繁变更，你会怎么管理指标字典和变更评审流程？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['数据治理'] },
    { question: '数据产品怎么支撑 A/B 实验？分流、显著性判断、指标监控你会怎么设计？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['AB实验'] },
    { question: '怎么判断一个数据看板是真的被用起来了，而不是上线即废弃？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['决策闭环'] },
    { question: '用 SQL 求「每个用户首次下单后 7 天内的复购率」，你的思路是什么？跨天和去重怎么处理？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['SQL'] },
    { question: '讲一个你主导的数据产品（看板体系、埋点方案或标签平台），它解决了什么决策问题？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你做的数据产品上线后，有哪个业务指标真的被改变了？怎么证明确实是数据产品起的作用？', question_type: '项目经历', difficulty: 'hard', frequency: 3, tags: ['项目', '效果评估'] },
    { question: '业务方要一个「实时大屏」，但你判断投入产出很低，你会怎么沟通并给出替代方案？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['需求博弈'] },
    { question: '上线前一天发现核心埋点方案漏了关键属性，你会怎么决策？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['风险决策'] }
  ],

  // 人设维度：策略目标与约束定义、召回与排序逻辑、A/B 实验设计与效果归因、策略与体验的平衡
  '策略产品经理': [
    { question: '给一个内容社区做 Feed 策略，你怎么定义目标函数？点击、时长、互动这三个信号怎么权衡？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['策略目标'] },
    { question: '推荐链路的召回、粗排、精排、重排各解决什么问题？重排阶段你会做哪些事？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['召回排序'] },
    { question: 'A/B 实验怎么做分流和显著性判断？流量不足时你会用什么替代方案？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['AB实验'] },
    { question: '策略上线后核心指标涨了，你怎么归因是策略带来的，而不是大盘周期或同期活动带来的？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['效果归因'] },
    { question: '新用户冷启动和长尾内容冷启动，你的策略思路分别是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['冷启动'] },
    { question: '策略要同时兼顾效率指标和生态健康，你会怎么设置约束条件防止策略跑偏？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['约束定义'] },
    { question: '推荐太准会让用户陷入信息茧房，太散又会掉时长，你会怎么找平衡点？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['体验平衡'] },
    { question: '如果要做一套反刷量策略，你会怎么定义正负样本，又怎么控制误伤正常用户？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['风控策略'] },
    { question: '策略效果没法直接量化时（比如内容质量），你会怎么建评估集和人工标注标准？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['评估集'] },
    { question: '一个策略连续三轮实验都没效果，你会怎么判断是策略本身有问题还是假设有问题？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['策略迭代'] },
    { question: '讲一个你负责的策略项目，从问题定义、方案设计到上线评估的完整过程是怎么走的？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次你的策略上线后指标反而掉了的经历，你是怎么定位和止损的？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '实验组核心指标显著为正，但业务方反馈用户投诉变多了，你会怎么决策？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['体验与指标'] },
    { question: '老板要求一周内把某个业务指标提升 20%，你会怎么把它拆解成可执行的策略动作？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['目标拆解'] }
  ],

  // 人设维度：核心玩法与系统设计、数值模型与经济平衡、玩家体验节奏、竞品分析与版本迭代
  '游戏策划': [
    { question: '设计一条 1-60 级的成长曲线，你会用什么函数？为什么要严格控制每个阶段的升级耗时？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['数值策划'] },
    { question: '游戏内金币的产出和回收怎么设计才不至于通胀？你会长期监控哪些指标？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['经济平衡'] },
    { question: '设计一个装备强化系统，你会怎么设置成功率、失败惩罚和保底机制？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['系统设计'] },
    { question: '给你一个核心玩法，你怎么判断它是「有深度」还是「只是复杂」？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['玩法设计'] },
    { question: '新手前 10 分钟你会怎么安排爽点、教学和目标感？请给出一个具体的节奏设计。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['体验节奏'] },
    { question: '战斗数值里的 DPS、血量和治疗量怎么配比？你怎么避免数值膨胀？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['战斗数值'] },
    { question: '分析一款竞品，你会从哪几个维度拆解？怎么把结论转化成自己项目的设计决策？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['竞品分析'] },
    { question: '一个版本的核心目标怎么定？上线后你会用哪些数据判断版本是否达成目标？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['版本迭代'] },
    { question: '怎么设计付费点才能既有收入又不破坏体验？请举一个你认可的设计并说明原理。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['付费设计'] },
    { question: '设计一个新手关卡，你会怎么控制难度曲线、引导强度和失败容忍度？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['关卡设计'] },
    { question: '讲一个你参与设计的系统或玩法，说明设计目标、上线数据和后续迭代。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你设计的玩法被玩家骂过吗？事后你是怎么复盘并修改的？', question_type: '项目经历', difficulty: 'hard', frequency: 3, tags: ['项目', '复盘'] },
    { question: '上线后发现某个道具被玩家组合出预期外的效果，直接破坏了平衡，你怎么处理？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['平衡性'] },
    { question: '老板要求加一个你判断会明显破坏体验的付费点，你怎么应对？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['设计坚持'] }
  ],

  // ===================== 设计类 =====================
  // 人设维度：视觉层次与栅格系统、设计规范落地、组件化思维、与开发的协作效率
  'UI设计师': [
    { question: '移动端列表页的留白与信息密度如何平衡？你会用什么栅格规范，间距按几个基准值定？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['栅格系统'] },
    { question: '一个详情页里标题、正文、辅助信息、主操作按钮同时出现，你靠什么手段建立视觉层次？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['视觉层次'] },
    { question: '怎么搭一套设计规范（色彩、字阶、间距、圆角、阴影）？在 Figma 里你会怎么组织变量和样式？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['设计规范'] },
    { question: '做组件化设计时，你怎么定义变体（variant）和状态？哪些属性应该做成可配置的？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['组件化'] },
    { question: 'iOS 和 Android 的切图与标注规范有什么区别？多倍图、@3x 与 dp/sp 换算你怎么处理？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['切图标注'] },
    { question: '设计走查时你一般检查哪些项目？发现像素级偏差你怎么和开发沟通？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['设计走查'] },
    { question: '同一套设计稿怎么适配小屏、大屏和折叠屏？你会用拉伸、栅格还是分层布局策略？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['多端适配'] },
    { question: '界面的可读性和无障碍设计你会关注哪些点？对比度和点击热区你按什么标准执行？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['可用性'] },
    { question: '产品迭代半年后 UI 开始走样，你会怎么建立机制防止视觉回归？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['一致性'] },
    { question: '怎么用 Design Token 把设计变量和前端代码打通？你在这个过程中踩过什么坑？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['协作效率'] },
    { question: '讲一个你主导的界面改版，你具体改了什么，上线后数据有什么变化？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次你的设计被开发判定「实现不了」的经历，最后是怎么解决的？', question_type: '项目经历', difficulty: 'hard', frequency: 3, tags: ['项目', '协作'] },
    { question: '开发说你的设计稿实现成本太高，要求砍掉一半视觉效果，你怎么办？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['协作'] },
    { question: '产品要求一屏内塞进更多信息，但会牺牲呼吸感，你如何兼顾？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['设计取舍'] }
  ],

  // 人设维度：用户研究与需求洞察、信息架构与流程设计、交互原型与可用性测试、体验度量指标
  'UX交互设计师': [
    { question: '给一个功能超过 200 个的后台系统做信息架构，你会用什么方法分类，又怎么验证分类是否合理？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['信息架构'] },
    { question: '做一次用户访谈，你怎么设计访谈提纲？如何避免诱导性提问？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['用户研究'] },
    { question: '一个注册流程的转化率很低，你会怎么画用户旅程图并定位到具体流失节点？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['流程设计'] },
    { question: '可用性测试你会找多少样本、设计什么任务？怎么判定一个问题是真问题而不是个例？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['可用性测试'] },
    { question: 'HEART 或 SUS 这类体验度量框架你怎么用？会挑哪些指标落到实际项目里？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['体验度量'] },
    { question: '交互稿里你会标注哪些内容，才能让开发看完不用再来问你？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['交互稿'] },
    { question: '空状态、加载态、异常态、极限态，你在设计交互时会怎么系统性地覆盖？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['边界设计'] },
    { question: '用户说他想要 A，但真实需求可能是 B，你怎么区分？请举一个你遇到的例子。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['需求洞察'] },
    { question: '一个 B 端流程要 8 步操作，业务方要求压到 3 步，你会怎么拆解可行性？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['流程优化'] },
    { question: '方案上线前没法做用户测试时，你会用什么办法验证交互设计的合理性？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['设计验证'] },
    { question: '讲一个你通过用户研究改变了产品方案的项目，研究结论是怎么影响最终决策的？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次你的交互方案上线后数据反而变差的经历，你是怎么复盘的？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '业务方坚持要加一个全屏弹窗引导，但历史数据显示用户会直接关掉，你怎么处理？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['方案说服'] },
    { question: '可用性测试里 5 个用户都卡在同一个步骤，但开发说这不是 bug，你怎么办？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['跨职能推动'] }
  ],

  // 人设维度：版式与色彩构成、品牌视觉调性、创意表现力、物料延展与落地质量
  '视觉设计师': [
    { question: '一张活动主视觉海报，你会怎么规划版心、视觉动线和信息层级？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['版式设计'] },
    { question: '怎么为品牌建立一套色彩体系？主色、辅助色、中性色的使用比例你会怎么定？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['色彩构成'] },
    { question: '同一个品牌做「年轻化」和「高端化」两套视觉，差异会落在哪些具体的设计变量上？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['品牌调性'] },
    { question: 'KV（主视觉）从概念到落地，你的工作流程是什么？怎么保证它能延展到多个场景？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['KV设计'] },
    { question: '一套 KV 怎么延展到线上线下十几种物料？你会先锁定哪些约束条件？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['物料延展'] },
    { question: '客户说「要高级感」，你会怎么把它翻译成可执行的设计语言？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['需求翻译'] },
    { question: '中英混排时，字体、字号、字重你会怎么处理？标点挤压和行距怎么定？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['字体排印'] },
    { question: '多个设计师协作同一套视觉时，怎么保证风格不跑偏？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['风格统一'] },
    { question: '设计稿很好看，但印刷或上线后效果明显变差，常见原因有哪些？你怎么提前预防？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['落地质量'] },
    { question: '你怎么看当下的视觉设计趋势？会怎么判断哪些趋势适合用在商业项目里？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['设计趋势'] },
    { question: '讲一个你完整的视觉项目，从需求理解、创意方向到最终交付，你做了哪些取舍？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你的创意被客户否掉过吗？你是怎么调整方案并最终说服对方的？', question_type: '项目经历', difficulty: 'hard', frequency: 3, tags: ['项目', '沟通'] },
    { question: '三个部门同时要物料且都说很急，你资源有限，怎么排期和沟通？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['排期协调'] },
    { question: '客户要求把 Logo 放大到占画面三分之一，你判断会破坏版式，怎么沟通？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['专业坚持'] }
  ],

  // 人设维度：排版与字体运用、印刷工艺与落地效果、商业需求理解、作品集的完整度
  '平面设计师': [
    { question: '一张 A4 单页信息量很大，你会怎么建立网格和字号层级来保证可读性？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['排版设计'] },
    { question: '标题选思源黑体还是思源宋体，你依据什么判断？字间距和字偶距你按什么标准调？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['字体运用'] },
    { question: '印刷前你要检查哪些项目？出血、色彩模式、专色、叠印分别怎么处理？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['印前检查'] },
    { question: '同样的稿子在屏幕上很好，印出来偏暗偏灰，可能有哪些原因？你怎么解决？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['落色控制'] },
    { question: 'UV、烫金、击凸、覆膜这些工艺分别适合什么场景？成本和效果怎么权衡？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['印刷工艺'] },
    { question: '网格系统（栏宽、基线网格）在实际排版里怎么用？举一个你调整过的例子。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['网格系统'] },
    { question: 'Logo 字或标题字需要重做时，你会怎么调整笔画粗细、重心和字面比例？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['字体设计'] },
    { question: '同一品牌的画册、包装、海报，怎么在排版上保持一致又各不相同？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['品牌一致性'] },
    { question: '和印厂对接时你会确认哪些关键信息？出过什么问题，后来怎么避免？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['印前沟通'] },
    { question: '你的作品集是怎么组织的？你会怎么讲一个项目的完整过程？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['作品集'] },
    { question: '讲一个你负责的印刷类项目，从设计到成品印出来，中间解决了什么问题？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次印刷事故或交付延期，原因是什么？你后来建立了什么检查习惯？', question_type: '项目经历', difficulty: 'hard', frequency: 3, tags: ['项目', '复盘'] },
    { question: '客户要求用网上找的图片做商业物料，你会怎么处理？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['合规风险'] },
    { question: '客户反复要求「字放大一点、颜色亮一点」，和你的排版原则冲突，你怎么推进？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['客户沟通'] }
  ],

  // 人设维度：人机工程与用户需求、造型与 CMF 设计、结构与工艺可行性、手绘与建模表达
  '工业设计师': [
    { question: '设计一款手持产品，你会依据哪些人机数据来确定握持尺寸、按键位置和重量分布？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['人机工程'] },
    { question: 'CMF 方案怎么在成本、工艺和耐用性之间平衡？请举一个你做过或深入研究过的例子。', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['CMF设计'] },
    { question: '造型阶段你会怎么考虑拔模角、分模线、壁厚和装配关系？怎么避免设计出来不可量产？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['结构工艺'] },
    { question: '方案探索阶段你怎么用手绘推敲造型？一般画多少轮，每轮重点看什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['手绘表达'] },
    { question: 'Rhino 建模时你怎么控制曲面质量和连续性？什么情况下必须做到 Class A 曲面？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['产品建模'] },
    { question: '怎么把用户需求转换成设计语言？你会用哪些调研方法？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['用户需求'] },
    { question: '一个方案外观明显更好但成本增加 30%，你怎么和产品、供应链一起做决策？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['成本权衡'] },
    { question: '渲染图怎么做出真实感？材质、灯光和场景你会怎么设置？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['建模渲染'] },
    { question: '常见塑料、金属、硅胶的成型工艺和表面处理差异是什么？你会怎么选？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['材料工艺'] },
    { question: '从概念到量产，工业设计一般经历哪几个阶段？每个阶段的交付物是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['开发流程'] },
    { question: '讲一个你从概念走到打样或量产的产品，其中最大的设计妥协是什么？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你的方案在结构或工艺评审时被推翻过吗？你是怎么调整的？', question_type: '项目经历', difficulty: 'hard', frequency: 3, tags: ['项目', '复盘'] },
    { question: '结构工程师说你的造型必须改，否则模具做不出来，你会怎么推进？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['跨职能协作'] },
    { question: '项目要求两周内出一个外观方案并完成打样，你会怎么安排节奏？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['排期压缩'] }
  ],

  // 人设维度：美术风格把握、角色与场景设定、造型与色彩功底、与 3D 和策划的协作
  '游戏原画师': [
    { question: '拿到一个新项目，你怎么快速定位它的美术风格并建立可用的参考库？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['美术风格'] },
    { question: '设计一个主角，你会从世界观、性格到剪影怎么推导？三者怎么落到具体造型上？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['角色设定'] },
    { question: '角色剪影的可辨识度你怎么保证？在体型和色彩上你会怎么做区分？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['剪影设计'] },
    { question: '场景概念图要兼顾气氛和可用性，你怎么给 3D 和关卡留出可落地的信息？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['场景概念'] },
    { question: '一张角色图的光影和色彩关系，你会怎么组织主光、补光和环境光？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['色彩光影'] },
    { question: '给一个角色做三视图和设定稿时，你会标注哪些内容供 3D 使用？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['设定规范'] },
    { question: '原画和 3D 实际实现差距大时，你会怎么优化交付内容来减少返工？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['与3D协作'] },
    { question: '策划给的文字设定很抽象，你怎么和他对齐视觉方向？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['与策划协作'] },
    { question: '宣传图、设定图、UI 立绘这些不同用途的原画，你在尺寸和精度上怎么规划？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['规格规划'] },
    { question: '一个方案被主美或策划反复否，你会怎么提高一次通过率？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['迭代效率'] },
    { question: '讲一个你最满意的角色或场景作品，说明从需求到成图的完整推导过程。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次你的设定在 3D 落地时被打回或大改的经历，你是怎么处理的？', question_type: '项目经历', difficulty: 'hard', frequency: 3, tags: ['项目', '协作'] },
    { question: '临上线前策划要求改主角造型，但 3D 已经做完，你会怎么应对？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['变更应对'] },
    { question: '美术参考里有好几套互相冲突的风格图，你怎么收敛出统一方向？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['方向收敛'] }
  ],

  // ===================== 运营类 =====================
  // 人设维度：内容定位与选题策划、内容生产与审核流程、爆款内容拆解、数据复盘与账号矩阵运营
  '内容运营': [
    { question: '给你一个账号，你怎么从 0 建立选题库？选题来源和筛选标准分别是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['选题策划'] },
    { question: '拆解一篇你认可的爆款内容，你会从哪几个维度拆？怎么把结论复用到自己的账号？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['爆款拆解'] },
    { question: '一篇内容阅读量很高但涨粉为零，你会怎么复盘问题出在哪？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['数据复盘'] },
    { question: '怎么给一个账号做内容定位？人设、垂类和差异化你分别怎么定？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['内容定位'] },
    { question: '做账号矩阵时，怎么避免各账号内容互相打架，同时形成协同？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['矩阵运营'] },
    { question: '内容从选题、撰写到发布审核，你会怎么设流程和把控质量？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['生产流程'] },
    { question: '同一篇内容，你会怎么设计不同平台的标题和封面？衡量好坏的标准是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['标题封面'] },
    { question: '公众号、小红书、抖音、视频号的分发逻辑差异是什么？内容要怎么改写？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['平台规则'] },
    { question: '一篇内容爆了之后，你会怎么把它做成可复制的系列？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['爆款复制'] },
    { question: '内容怎么承接转化成线索或商品？你会怎么设计内容的转化路径？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['内容转化'] },
    { question: '讲一个你从 0 做起来的账号或栏目，从定位到数据结果是怎么实现的？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次你判断失误的选题，数据很差，事后总结出了什么规律？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '热点事件突然出现，但和你的账号定位只有一半相关，你做不做？怎么决定？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['热点决策'] },
    { question: '作者交稿质量不达标但发布时间很紧，你会怎么处理？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['质量把关'] }
  ],

  // 人设维度：活动目标拆解、玩法与机制设计、资源排期与风险预案、参与率与转化率复盘
  '活动运营': [
    { question: '老板说「做一个拉新活动」，你会怎么把它拆成可衡量的目标和过程指标？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['目标拆解'] },
    { question: '设计一个促活跃的活动机制，你怎么防薅羊毛，又保证参与门槛不过高？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['机制设计'] },
    { question: '一个活动的 ROI 怎么测算？成本项和收益项分别包含哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['ROI测算'] },
    { question: '一个活动上线后转化率只有预期的一半，你会按什么顺序排查？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['数据复盘'] },
    { question: '抽奖、任务、拼团、打卡这几种玩法分别适合什么目标？你怎么选？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['玩法设计'] },
    { question: '大促类活动可能遇到哪些风险？你会提前准备哪些预案？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['风险预案'] },
    { question: '活动要联动产品、研发、设计、市场四个团队，你怎么做排期和跟进？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['资源排期'] },
    { question: '活动曝光很高但参与率很低，你会从哪几个环节定位问题？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['参与率'] },
    { question: '活动规则怎么写才能减少用户投诉和客服压力？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['规则设计'] },
    { question: '一个 7 天的活动，你会怎么安排预热、爆发和收尾的节奏？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['节奏设计'] },
    { question: '讲一个你操盘的活动，说明目标、机制设计和最终的数据结果。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次活动效果不达预期的经历，你复盘出了什么可复用的经验？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '活动上线半天发现规则有漏洞，已经有用户因此获益，你怎么处理？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['线上事故'] },
    { question: '预算被临时砍掉一半，活动还做不做？你会怎么调整方案？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['资源变化'] }
  ],

  // 人设维度：店铺流量结构与搜索权重、转化率与客单价提升、大促节奏与库存协同、投产比与数据复盘
  '电商运营': [
    { question: '一个店铺的流量结构你怎么看？免费流量、付费流量、私域各占多少算健康？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['流量结构'] },
    { question: '商品搜索排名受哪些因素影响？你会怎么优化一个滞销链接的搜索曝光？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['搜索权重'] },
    { question: '一个详情页的转化率只有同行一半，你会按什么顺序拆解并优化？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['转化率优化'] },
    { question: '怎么在不影响转化的前提下提升客单价？你会用哪些具体手段？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['客单价'] },
    { question: '大促前一个月你会做什么准备？备货、页面、投放、客服怎么协同？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['大促策划'] },
    { question: '付费投放的 ROI 一直在下降，你会从哪些维度定位原因？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['ROI分析'] },
    { question: '爆款缺货和滞销压货同时存在，你会怎么协调供应链和运营？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['库存协同'] },
    { question: '怎么判断一个新品值不值得主推？你会看哪些数据？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['选品'] },
    { question: '差评率和退款率偏高，你会怎么处理当前问题并做长期预防？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['口碑管理'] },
    { question: '站内的短视频、直播和图文内容，怎么和搜索流量互相配合？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['内容协同'] },
    { question: '讲一个你负责的店铺或类目，说明你做了哪些动作、核心数据怎么变化的。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次大促没达成目标的经历，问题主要出在哪个环节？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '大促当天爆款突然断货，但流量还在不断进来，你会怎么应对？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['应急处理'] },
    { question: '老板要求这个月 GMV 翻倍但预算不变，你怎么拆解可行性？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['目标拆解'] }
  ],

  // 人设维度：社群分层与生命周期、话题与内容运营、KOC 培育与转化路径、SOP 沉淀与工具化
  '社群运营': [
    { question: '一个 500 人的社群，你会怎么给成员分层？每层的运营动作有什么不同？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['社群分层'] },
    { question: '社群建立一周后消息量骤减，你会按什么顺序诊断并重新激活？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['活跃度'] },
    { question: '社群的生命周期一般分几个阶段？每个阶段的关键指标是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['生命周期'] },
    { question: '社群每天发什么？你会怎么设计一周的内容排期和话题节奏？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['内容运营'] },
    { question: '怎么从社群里筛选和培养 KOC？你会给他们什么激励？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['KOC运营'] },
    { question: '怎么衡量一个社群的健康度？除了活跃度你还会看哪些指标？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['留存'] },
    { question: '把社群运营做成 SOP，你会先标准化哪些环节？怎么保证执行不走样？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['SOP沉淀'] },
    { question: '社群规模化到几十个群时，你会怎么用工具和分工解决人力瓶颈？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['工具化'] },
    { question: '社群里的转化链路你怎么设计？怎么避免「一推销就掉人」？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['转化路径'] },
    { question: '用户退群前通常有哪些信号？你会怎么做预警和挽回？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['流失预警'] },
    { question: '讲一个你从 0 搭建或成功盘活的社群，说明分层策略和最终数据。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次社群里出现负面情绪甚至公关风险，你是怎么处理的？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '危机处理'] },
    { question: '社群里有人公开质疑产品，并号召大家一起退群，你怎么应对？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['危机处理'] },
    { question: '公司要求社群本月完成销售指标，但群活跃度正在下降，你会怎么做？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['指标压力'] }
  ],

  // 人设维度：引流-承接-转化的私域链路设计、用户标签与分层触达、企微与自动化工具、复购率与 LTV 提升
  '私域运营': [
    { question: '从公域引流到私域承接再到成交，整条链路你会怎么设计？每一步的转化指标是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['私域链路'] },
    { question: '用户标签和分层体系怎么建？不同层级的触达频率和内容怎么定？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['分层触达'] },
    { question: '企业微信和个人微信在运营上的差异是什么？好友添加路径和欢迎语你会怎么设计？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['企微运营'] },
    { question: '私域 SOP 怎么用自动化工具落地？你会设计哪些自动化触达节点？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['自动化'] },
    { question: '怎么提升私域用户的复购率和 LTV？你会从哪几个杠杆入手？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['LTV'] },
    { question: '引流诱饵怎么设计？怎么同时控制引流成本和质量？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['引流'] },
    { question: '私域运营有哪些合规与风控红线？你会怎么设计流程避免账号被限制？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['风控合规'] },
    { question: '朋友圈、1v1、社群、直播这四种触达方式，你会怎么组合排期？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['触达组合'] },
    { question: '私域的关键指标有哪些？你会怎么搭一张私域运营看板？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['数据指标'] },
    { question: '私域里的朋友圈和干货内容怎么设计，才不显得像广告？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['内容设计'] },
    { question: '讲一个你负责的私域项目，说明链路设计、工具选型和最终数据结果。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次私域转化率长期上不去的经历，你最后从哪个环节突破的？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '加了几万好友但转化极低，你会按什么顺序排查问题？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['转化诊断'] },
    { question: '老板要求一周内在私域卖出 100 万，你判断不现实，怎么沟通和拆解？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['目标沟通'] }
  ],

  // ===================== 市场类 =====================
  // 人设维度：市场洞察与用户画像、整合营销策略、渠道投放与预算分配、ROI 与效果复盘
  '市场营销': [
    { question: '给一个新品做市场调研，你会设计哪些调研动作？怎么保证样本和结论可用？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['市场调研'] },
    { question: '用户画像怎么做才不只是「25-35 岁女性」这种废话？你会怎么落到策略上？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['用户画像'] },
    { question: '100 万预算要分到多个渠道，你会怎么分配？依据什么动态调整？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['预算分配'] },
    { question: '营销活动的 ROI 怎么算？不同渠道归因口径不一致时你怎么处理？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['ROI分析'] },
    { question: '一次整合营销战役，你会怎么安排节奏和媒介组合？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['整合营销'] },
    { question: '信息流、搜索、社媒、线下各渠道的特点是什么？分别适配什么营销目标？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['渠道投放'] },
    { question: '竞品突然降价并大规模投放，你会怎么分析并给出应对方案？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['竞争分析'] },
    { question: '同一波营销内容，怎么针对不同渠道做适配？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['内容适配'] },
    { question: '营销活动数据好看但销售没涨，你会怎么定位断点？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['效果复盘'] },
    { question: '怎么从数据里发现一个用户洞察，并把它转化成可执行的营销策略？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['数据洞察'] },
    { question: '讲一个你主导的营销项目，说明目标、策略、预算分配和最终结果。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次投放亏损的经历，你复盘出了什么规律？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '新品上市首月要求同时做到声量和销量，你会怎么规划？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['双目标'] },
    { question: '预算被削减 40% 但 KPI 不变，你会怎么调整策略？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['资源约束'] }
  ],

  // 人设维度：品牌定位与心智占位、传播主题与内容创意、媒介组合与口碑管理、品牌资产沉淀
  '品牌策划': [
    { question: '怎么给一个没什么差异化的品类做品牌定位？你会用哪些分析框架，又怎么验证定位成立？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['品牌定位'] },
    { question: '年度传播主题怎么定？怎么保证它既能支撑定位，又能拆到每个季度落地？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['传播主题'] },
    { question: '怎么衡量一个品牌在用户心智里的位置有没有发生变化？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['心智占位'] },
    { question: '一个品牌 campaign 的创意，从洞察到落地的推导链条是怎样的？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['内容创意'] },
    { question: '媒介组合怎么定？预算有限时你会砍掉哪一部分，为什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['媒介组合'] },
    { question: '品牌出现负面舆情，你会怎么分级处理和对外回应？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['口碑管理'] },
    { question: '品牌资产包含哪些部分？你会怎么沉淀和管理它们？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['品牌资产'] },
    { question: '品牌调性怎么落到视觉、文案和体验上，避免各渠道各说各话？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['调性一致性'] },
    { question: '品牌联名怎么选合作方？怎么判断一次联名是赚声量还是伤品牌？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['联名'] },
    { question: '怎么做用户共创，让品牌内容更可信？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['用户共创'] },
    { question: '讲一个你参与的品牌项目，说明定位逻辑、创意执行和效果评估方式。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次品牌传播效果不及预期的经历，问题出在策略还是执行？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '品牌定位清晰但销量一直不涨，老板要改定位，你怎么判断该不该改？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['定位坚持'] },
    { question: '几个部门对传播主题意见不一，你怎么收敛并推动拍板？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['跨部门推动'] }
  ],

  // 人设维度：行业与客户洞察、商务谈判与方案包装、渠道资源整合、合作落地与业绩达成
  '商务拓展BD': [
    { question: '拿到一个陌生行业，你会怎么快速摸清它的客户结构和决策链？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['客户洞察'] },
    { question: '合作谈判中对方一直压价，你有哪些非价格筹码可以用？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['商务谈判'] },
    { question: '怎么把一个标准产品包装成客户愿意买单的合作方案？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['方案包装'] },
    { question: '没有预算的情况下，怎么用资源置换拿到合作？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['资源置换'] },
    { question: '对接客户时，怎么找到真正的决策人并有效推进？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['决策链'] },
    { question: '拓展渠道合作时，你怎么设计分润机制和考核方式？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['渠道拓展'] },
    { question: 'BD 的业绩指标怎么拆解到季度和周？你会怎么管理自己的合作管道（pipeline）？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['业绩管理'] },
    { question: '竞争对手已经先签下了你的目标客户，你还有机会吗？会怎么切入？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['竞争抢单'] },
    { question: '合作谈成之后经常落地不了，你会怎么推动执行？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['合作落地'] },
    { question: '合作方关系怎么维护？你会怎么设计定期沟通机制？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['关系维护'] },
    { question: '讲一个你独立谈成并落地的合作，说明过程、谈判关键点和最终结果。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次谈了很久最后黄掉的合作，复盘原因是什么？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '客户要求先免费试用三个月再决定，但公司政策不允许，你怎么推进？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['谈判僵局'] },
    { question: '月底差一单完成业绩，但那一单利润很低，你签不签？怎么决策？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['业绩决策'] }
  ],

  // 人设维度：增长模型与漏斗拆解、AARRR 指标与增长实验设计、裂变拉新与低成本获客、数据驱动迭代
  '增长黑客': [
    { question: '产品注册转化率偏低，你会怎么用漏斗拆解定位到具体环节？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['漏斗分析'] },
    { question: '怎么为一个产品建增长模型？你会怎么找到当前的北极星指标和增长杠杆？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['增长模型'] },
    { question: '增长实验怎么做设计和显著性判断？样本量不足时你有什么替代方案？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['增长实验'] },
    { question: '设计一个裂变活动，你怎么算 K 因子？病毒系数不足时你会调哪个变量？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['裂变拉新'] },
    { question: '新用户次日留存很低，你会从哪几个方向设计实验？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['留存'] },
    { question: '怎么降低获客成本？渠道、素材、落地页这三块你会先动哪个？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['低成本获客'] },
    { question: '想验证「新手引导能不能提升留存」，你会怎么设计实验组和对照组？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['实验设计'] },
    { question: 'AARRR 里的 Activation 你会怎么定义？用什么行为作为关键激活动作？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['AARRR'] },
    { question: '增长到一定规模后停滞，你会怎么判断是渠道天花板还是产品瓶颈？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['增长瓶颈'] },
    { question: '增长团队日常看的数据看板和核心指标有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['数据驱动'] },
    { question: '讲一个你做过的最成功的增长实验，说明假设、实验设计和结果。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次失败的实验，你从中学到了什么关于用户的理解？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '老板要求三个月内 DAU 翻倍，但预算只够现在的水平，你怎么拆？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['目标拆解'] },
    { question: '某个渠道量很大但留存极差，你会继续投还是停掉？怎么判断？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['渠道决策'] }
  ],

  // 人设维度：直播间人货场搭建、脚本与话术节奏、流量投放与转化率、GMV 与投产比复盘
  '直播运营': [
    { question: '开一个新直播间，人、货、场三个维度你会先确定什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['人货场'] },
    { question: '一场 4 小时直播的脚本怎么排？憋单、逼单、过款的节奏你会怎么设计？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['脚本设计'] },
    { question: '直播 ROI 怎么算？投流 ROI 为负时你会先动哪个变量？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['投产比'] },
    { question: '直播间的自然流量和付费流量怎么配比？怎么用付费撬动自然流量？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['流量投放'] },
    { question: '直播间转化率低，你会从哪几个环节逐一排查？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['转化率优化'] },
    { question: '直播货盘怎么组？引流款、利润款、形象款怎么搭配？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['货盘设计'] },
    { question: '主播话术怎么设计？怎么解决用户「只看不下单」的问题？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['话术设计'] },
    { question: '一场直播结束你会看哪些数据？怎么定位是流量问题还是转化问题？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['GMV复盘'] },
    { question: '直播团队（主播、助播、中控、场控）的分工和配合你会怎么定？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['团队分工'] },
    { question: '直播有哪些常见的违规和封禁风险？你会怎么规避？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['平台规则'] },
    { question: '讲一场你操盘的直播，说明排品、脚本、投流策略和最终 GMV。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次直播翻车或数据惨淡的经历，你是怎么复盘的？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '直播进行中在线人数突然暴跌，你会怎么应急调整？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['应急处理'] },
    { question: '库存只够卖 100 件，但流量正在放大，你会怎么控制节奏？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['库存协同'] }
  ],

  // ===================== 职能类 =====================
  // 人设维度：招聘全流程与人才画像、绩效与薪酬体系、员工关系与劳动法合规、对业务的理解能力
  '人力资源HR': [
    { question: '接到一个「急招且难招」的岗位，你会怎么定人才画像并设计寻访路径？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['人才画像'] },
    { question: '完整招聘流程中，你会在哪些环节设卡？怎么提升 offer 接受率？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['招聘流程'] },
    { question: '结构化面试和行为面试（STAR）的题目你会怎么设计？怎么降低面试官的主观偏差？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['面试评估'] },
    { question: 'KPI 和 OKR 分别适合什么团队？你会怎么设计一个业务团队的考核方案？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['绩效管理'] },
    { question: '怎么判断一个岗位的薪酬是否有竞争力？内部公平和外部竞争怎么平衡？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['薪酬体系'] },
    { question: '试用期解除、协商解除、经济补偿分别适用什么条件？常见风险点有哪些？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['劳动法'] },
    { question: '员工投诉直属上级的管理方式，你会怎么处理？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['员工关系'] },
    { question: 'HRBP 怎么才算真的懂业务？你会通过什么方式建立业务理解？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['业务理解'] },
    { question: '核心员工提出离职，你会怎么做挽留和事后复盘？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['人才保留'] },
    { question: '人才盘点和继任者计划你会怎么落地？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['人才梯队'] },
    { question: '讲一个你独立完成的招聘项目（批量招聘或关键岗位），最终结果如何？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次你处理过的员工关系或劳动争议事件，你的处理思路是什么？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '员工关系'] },
    { question: '业务负责人要求你一周内辞退一名绩效差的员工，但证据不足，你怎么做？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['合规决策'] },
    { question: 'offer 已发，但候选人反复加价，你会怎么处理？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['谈判'] }
  ],

  // 人设维度：财务分析能力、成本管控、税务合规、报表解读与风险意识
  '财务专员': [
    { question: '拿到一份利润表，你会怎么快速判断这家公司的经营质量？关注哪几个比率？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['报表解读'] },
    { question: '收入在涨但经营现金流持续为负，你会从哪些科目去找原因？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['财务分析'] },
    { question: '制造业的成本怎么拆解？你会从哪些环节找降本空间？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['成本管控'] },
    { question: '增值税进项与销项不匹配可能有哪些原因？你会怎么排查和规范？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['税务合规'] },
    { question: '年度预算怎么编制？业务部门报上来的预算明显虚高，你怎么审核？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['预算管理'] },
    { question: '收入确认的条件是什么？项目制业务的收入你会怎么分期确认？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['收入确认'] },
    { question: '应收账款账龄结构恶化，你会怎么分析并推动回款？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['应收管理'] },
    { question: '存货周转率下降可能有哪些原因？怎么区分是经营问题还是账务处理问题？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['存货分析'] },
    { question: '费用报销和付款流程你会设置哪些控制点来防止舞弊？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['内控'] },
    { question: '三张报表之间的勾稽关系怎么理解？请举一个你实际核对过的例子。', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['报表勾稽'] },
    { question: '讲一个你参与过的财务分析或降本项目，说明你的分析逻辑和落地结果。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次你发现数据异常或财务风险的经历，你是怎么核查并处理到底的？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '风险识别'] },
    { question: '业务部门要求先付款后补合同，你会怎么处理？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['合规底线'] },
    { question: '月末关账时发现账实不符，你会按什么顺序排查？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['关账排查'] }
  ],

  // 人设维度：办公事务与流程管理、会务与活动组织、跨部门沟通协调、费用管控与服务意识
  '行政专员': [
    { question: '员工从入职到离职涉及的行政事务，你会怎么梳理流程并标准化？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['流程管理'] },
    { question: '组织一场 200 人的线下年会，你会怎么排期和分工？关键节点有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['会务组织'] },
    { question: '行政费用怎么管控？你会从哪些类目入手，怎么做到既省钱又不降体验？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['费用管控'] },
    { question: '办公采购和供应商管理你会怎么做？怎么防止价格虚高和吃回扣？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['采购管理'] },
    { question: '两个部门为会议室或办公位资源起冲突，你会怎么协调？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['沟通协调'] },
    { question: '行政制度怎么落地才不被员工吐槽？你会怎么做宣导和反馈收集？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['制度落地'] },
    { question: '办公场所突发停电、火情或员工突发疾病，你的应急流程是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['应急处理'] },
    { question: '怎么衡量行政工作的服务质量？你会用什么指标？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['服务意识'] },
    { question: '固定资产管理你会怎么建台账和盘点机制？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['资产管理'] },
    { question: '差旅和商务接待的标准怎么定？超标申请你会怎么处理？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['标准管理'] },
    { question: '讲一个你独立组织的大型会议或活动，遇到的最大问题是什么，怎么解决的？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次行政工作中的失误（比如漏订、订错），你后来建立了什么防错机制？', question_type: '项目经历', difficulty: 'hard', frequency: 3, tags: ['项目', '复盘'] },
    { question: '重要客户来访当天，会议室被其他部门占用且对方不肯让，你怎么处理？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['应急协调'] },
    { question: '多位领导同时交办紧急事项，而你只有一个人，怎么安排？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['优先级管理'] }
  ],

  // 人设维度：合同审核与风险识别、公司治理与合规体系、纠纷处理与诉讼应对、商业与法律的平衡
  '法务专员': [
    { question: '拿到一份对方提供的采购合同，你会按什么顺序审？重点看哪些条款？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['合同审核'] },
    { question: '合同里的违约责任、争议解决、知识产权归属条款，你会怎么设计才更有利于我方？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['风险识别'] },
    { question: '公司要建合规体系，你会从哪些方面入手？怎么真正落地到业务部门？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['合规体系'] },
    { question: '客户拖欠货款，你会怎么设计催收和诉讼的推进节奏？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['纠纷处理'] },
    { question: '员工离职引发竞业限制纠纷，你会怎么处理？需要准备哪些证据？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['劳动争议'] },
    { question: '面对一个不熟悉领域的法律问题，你会怎么检索并形成一份可用的法律意见？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['法律检索'] },
    { question: '业务部门说合同审得太严会影响签单，你怎么平衡风控和效率？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['商业与法律'] },
    { question: '公司的商标和著作权应该怎么做保护布局？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['知识产权'] },
    { question: '一个案子要不要起诉，你会从哪些维度做评估？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['诉讼评估'] },
    { question: '个人信息保护法下，产品收集和使用用户数据要注意哪些合规点？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['数据合规'] },
    { question: '讲一个你主导的合同谈判或风险处置，说明你的法律方案和最终业务结果。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次你预警过但业务仍然踩坑的风险，事后你怎么改进机制？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '业务已经对客户做出了超出合同范围的承诺，客户现在要求履约，你怎么处理？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['风险处置'] },
    { question: '合同明天就要签，但里面有一个高风险条款对方不肯改，你怎么推进？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['紧急决策'] }
  ],

  // 人设维度：项目范围与进度管理、资源与风险控制、跨部门协作推动、交付质量与复盘改进
  '项目经理': [
    { question: '接手一个三个月交付的项目，你会怎么拆 WBS、估工期、定里程碑？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['项目计划'] },
    { question: '项目进行中需求不断加，你会怎么控制范围蔓延？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['范围管理'] },
    { question: '项目风险管理你怎么做？请说说你的风险登记表和应对策略。', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['风险控制'] },
    { question: '关键路径上的任务延期了三天，你会怎么调整后续计划？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['进度管理'] },
    { question: '跨部门协作时，对方团队总把自己的事排在后面，你怎么推动？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['跨部门协作'] },
    { question: '项目例会上大家报喜不报忧，你怎么获取真实进展？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['沟通机制'] },
    { question: '进度和质量发生冲突时，你会怎么决策并向干系人交代？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['质量与进度'] },
    { question: '怎么做干系人管理？你会用什么方式对齐各方期望？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['干系人管理'] },
    { question: '项目复盘怎么做才不是走过场？最终产出物是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['复盘改进'] },
    { question: '瀑布和敏捷分别适合什么项目？你实际用哪种方式管理过项目？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['方法论'] },
    { question: '讲一个你交付过的最复杂的项目，说明你怎么管范围、进度和风险。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次项目延期或失败的经历，根因是什么，你后来改了什么做法？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '项目上线前一天发现一个严重缺陷，业务方坚持按期上线，你怎么决策？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['上线决策'] },
    { question: '两个项目同时都需要同一个核心开发资源，你怎么协调？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['资源冲突'] }
  ],

  // 人设维度：采购与供应商管理、库存与周转优化、计划协同与交付保障、成本与风险的平衡
  '供应链管理': [
    { question: '一个新物料的采购流程你会怎么设计？供应商怎么筛选和评估？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['采购管理'] },
    { question: '库存周转率偏低，你会从哪些维度分析并优化？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['库存优化'] },
    { question: '销售预测不准，导致缺货和积压同时存在，你会怎么改善计划协同？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['计划协同'] },
    { question: '核心供应商突然涨价或断供，你会怎么应对？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['供应商管理'] },
    { question: '客户要求交期从 30 天缩短到 15 天，你会怎么评估可行性并推动？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['交付保障'] },
    { question: '采购降本有哪些手段？怎么避免降本之后质量出问题？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['成本控制'] },
    { question: '安全库存怎么计算？影响安全库存的关键因素有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['安全库存'] },
    { question: '供应链风险你怎么识别和储备预案？请举一个实际例子。', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['风险预案'] },
    { question: '物流方式和仓储布局怎么优化成本和时效的平衡？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['物流优化'] },
    { question: '供应商绩效考核你会设哪些指标？考核不合格的供应商怎么处理？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['绩效管理'] },
    { question: '讲一个你主导的供应链优化项目，说明分析逻辑和可量化的结果。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '说一次严重的缺货或断供事件，你怎么处理的，事后怎么预防？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '复盘'] },
    { question: '旺季前核心物料供应商通知交期延长一个月，你怎么保障交付？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['供应危机'] },
    { question: '老板要求库存降低 30% 但不能影响交付，你怎么拆解可行性？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['目标拆解'] }
  ]
}

module.exports = { SPECIFIC_NONTECH }
