/**
 * 岗位高频题库种子数据 —— 升学类 + 市场类岗位专属题（C 组，独立文件）
 *
 * 本文件只提供 18 个岗位的**专属题**，最终由 positionQuestions.js / runSeed 合并使用
 * （通用题 COMMON_JOB / COMMON_ACADEMIC 由 positionQuestions.js 提供，此处不重复）。
 *
 * 覆盖岗位（task-5 所列 19 个岗位中，第 19 个「市场营销（专升本）」由 Lead 单独处理，
 * 不在本文件内，故此处为 18 个键）：
 *   专升本专业（9）：汉语言文学 / 英语 / 法学 / 临床医学 / 土木工程 /
 *                   学前教育 / 电子商务 / 旅游管理 / 金融学
 *   考研专业（9）：  软件工程 / 人工智能 / 电子信息 / 会计硕士MPAcc /
 *                   新闻传播 / 教育学 / 心理学 / 马克思主义理论
 *   市场类（1）：    广告投放优化师
 *
 * 编写原则：
 *   1. 命题严格对齐 positions.js 中各岗位的 interviewer_persona 与 key_skills，
 *      保证「面试官人设」和「题目考察点」一致。
 *   2. 升学类岗位考**真实学科知识**，不写「你怎么看待 XX」「你觉得 XX 重要吗」
 *      这类空泛题；题干必须落到可追问的具体知识点或真实实践。
 *   3. 每个升学类岗位 14 道（10 专业知识 + 2 项目/实践经历 + 1 情景题 + 1 升学动机/HR）；
 *      广告投放优化师为 16 道（11 专业知识 + 2 项目经历 + 2 情景题 + 1 HR）。
 *
 * question_type 取值：自我介绍 | 项目经历 | 专业知识 | 情景题 | HR问题 | 反问
 * difficulty 取值：easy | medium | hard
 * frequency：1-5，数字越大表示出现频率越高
 */

const SPECIFIC_MISC = {
  // ===================== 专升本：汉语言文学 =====================
  // 人设：中文系教授，关注文学史基础、语言表达能力、文本分析能力和学习规划
  '汉语言文学': [
    { question: '古代汉语中的词类活用有哪些类型？请各举一例说明。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['古代汉语', '词类活用'] },
    { question: '什么是「六书」？请用「本、末、休、上、江、考」这些字说明其中涉及了哪些造字法。', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['文字学', '六书'] },
    { question: '《诗经》的「六义」指什么？「风、雅、颂」是按什么标准划分的？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['古代文学', '诗经'] },
    { question: '汉字的形体演变大致经历了哪些阶段？「隶变」对汉字形体产生了什么影响？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['文字学', '隶变'] },
    { question: '什么是古今字、异体字和通假字？请各举一例并说明它们的区别。', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['古代汉语', '用字'] },
    { question: '请分析「春风又绿江南岸」中「绿」字的词性、用法和表达效果。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['文本分析', '炼字'] },
    { question: '简述李白与杜甫诗歌风格的主要差异，并结合具体作品说明。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['古代文学', '唐诗'] },
    { question: '鲁迅《阿Q正传》中「精神胜利法」的内涵是什么？这一形象体现了怎样的国民性批判？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['现当代文学', '鲁迅'] },
    { question: '什么是文学典型？它与文学意境有什么区别？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['文学理论'] },
    { question: '现代汉语中「把」字句有哪些使用条件？请从语义和句法两个角度说明。', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['现代汉语', '语法'] },
    { question: '你读过哪些现当代文学作品？请就其中一部谈谈你对人物塑造的理解。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['阅读积累', '作品分析'] },
    { question: '专科阶段你写过哪些文章，或参加过哪些与文字相关的实践（征文、公众号、校刊、教学实习）？请具体说说你负责的部分。', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['写作实践'] },
    { question: '如果老师指出你对某部作品的理解存在明显偏差，你会怎么回应？', question_type: '情景题', difficulty: 'medium', frequency: 3, tags: ['应变', '学术态度'] },
    { question: '你为什么要从专科升到汉语言文学本科？希望补上哪方面的短板？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['升学动机'] },
  ],

  // ===================== 专升本：英语 =====================
  // 人设：外国语学院教授，关注英语语法与词汇基础、阅读与翻译能力、口语表达和学习规划
  '英语': [
    { question: '英语定语从句中 that 和 which 在使用上有哪些区别？请举例说明。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['语法', '定语从句'] },
    { question: '虚拟语气在与现在事实相反、与过去事实相反两种情况下分别是如何构成的？请各举一例。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['语法', '虚拟语气'] },
    { question: '英语中「时」和「体」是两个不同的语法范畴，请以现在完成时和一般过去时为例说明区别。', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['语法', '时体'] },
    { question: '请区分 affect 与 effect、adapt 与 adopt、principal 与 principle，说明词性和含义并各造一个句子。', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['词汇', '易混词'] },
    { question: '汉英翻译中「词类转换」是常见技巧，请举例说明名词转动词、形容词转副词的处理方式。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['翻译技巧'] },
    { question: '请把「这座桥的建成极大地方便了两岸居民的出行」译成英语，并说明你为什么选择这样的句式。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['汉英翻译'] },
    { question: '英语中的连读、弱读和失去爆破分别指什么？它们对听力理解有什么影响？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['语音', '听力'] },
    { question: '阅读中遇到长难句你会怎么拆解？请以「非谓语动词 + 后置定语」的结构为例说明分析方法。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['阅读理解', '长难句'] },
    { question: '什么是语篇中的「主位」和「述位」？它们在衔接与连贯中起什么作用？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['语篇分析'] },
    { question: '请用英语简要介绍你专科阶段所学的专业，并说明它与你报考英语专业的关系。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['口语表达'] },
    { question: '专科阶段你做过哪些与英语相关的实践（英语角、翻译实践、教学实习、演讲或写作竞赛）？请具体说明你的角色和收获。', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['实践经历'] },
    { question: '请介绍一本你读过的英文原著或一篇精读过的英文文章，说说它的语言特点和你的理解。', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['阅读积累'] },
    { question: '如果要求你即兴用英语就「AI 对英语学习的影响」说一分钟，你会怎么组织内容？', question_type: '情景题', difficulty: 'medium', frequency: 3, tags: ['即兴表达'] },
    { question: '你为什么要专升本报考英语专业？你认为自己目前的语言能力处于什么水平，短板在哪里？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['升学动机', '自我认知'] },
  ],

  // ===================== 专升本：法学 =====================
  // 人设：法学院教授，关注法理学基础、宪法与民法知识、逻辑思辨能力和职业规划
  '法学': [
    { question: '简述罪刑法定原则的含义与派生要求。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['刑法', '基本原则'] },
    { question: '合同法中要约与承诺如何区分？要约与要约邀请的界限在哪里？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['民法', '合同'] },
    { question: '法律规则与法律原则有什么区别？在案件裁判中二者分别如何适用？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['法理学'] },
    { question: '什么是法律关系？它的构成要素有哪些？请举例说明。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['法理学'] },
    { question: '民法的基本原则包括哪些？诚信原则在司法实践中如何发挥作用？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['民法', '基本原则'] },
    { question: '简述正当防卫与紧急避险的区别，并说明防卫过当的认定标准。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['刑法'] },
    { question: '什么是善意取得？它需要满足哪些构成要件？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['物权', '善意取得'] },
    { question: '法律解释的方法有哪些？当文义解释与目的解释的结论冲突时应当如何处理？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['法理学', '法律解释'] },
    { question: '我国宪法的基本原则有哪些？「国家尊重和保障人权」条款的意义是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['宪法'] },
    { question: '请分析：甲将乙托付保管的手机擅自卖给不知情的丙，乙能否向丙要回手机？法律依据是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['案例分析', '物权'] },
    { question: '专科阶段你参加过哪些法律实践（模拟法庭、法律援助、法院或律所实习、普法宣传）？请具体说明你做了什么。', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['实践经历'] },
    { question: '你有没有系统读过某部法律或深入分析过某个案例？请说明你的分析思路和结论。', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['案例分析'] },
    { question: '当事人情绪激动，坚持认为「欠债还钱天经地义，法院就该直接判他还」，你会怎么用法律语言向他解释诉讼程序？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['职业素养', '沟通'] },
    { question: '你为什么选择专升本读法学？未来打算考研、参加法考还是从事法律实务？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['职业规划'] },
  ],

  // ===================== 专升本：临床医学 =====================
  // 人设：医学院教授，关注医学基础理论、临床思维、人文关怀意识和职业素养
  '临床医学': [
    { question: '休克的分类有哪些？早期识别的关键指标是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['急诊医学', '休克'] },
    { question: '正常成人的生命体征包括哪几项？各自的正常范围是多少？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['诊断学'] },
    { question: '心脏的传导系统由哪些结构组成？兴奋传导的顺序是怎样的？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['解剖学', '循环系统'] },
    { question: '简述左心衰竭与右心衰竭在临床表现上的主要区别。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['内科学', '心力衰竭'] },
    { question: '什么是酸碱平衡紊乱？代谢性酸中毒时血气分析会出现哪些典型变化？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['生理学', '酸碱平衡'] },
    { question: '无菌操作的基本原则有哪些？手术区皮肤消毒的范围和顺序是怎样的？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['外科学', '无菌术'] },
    { question: '急性阑尾炎的典型症状和体征有哪些？为什么会出现转移性右下腹痛？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['外科学', '急腹症'] },
    { question: '血糖的调节机制是什么？胰岛素和胰高血糖素分别起什么作用？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['生理学', '内分泌'] },
    { question: '意识障碍如何分级？格拉斯哥昏迷评分从哪三个方面进行评估？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['诊断学', '神经系统'] },
    { question: '患者突发胸痛，作为接诊医生你会从哪些方面进行鉴别诊断？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['临床思维', '鉴别诊断'] },
    { question: '专科阶段的见习或实习中，你参与过哪些临床操作（换药、静脉穿刺、导尿、病历书写）？请具体说明一次经历。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['临床实践'] },
    { question: '你跟随带教老师处理过的印象最深的病例是什么？你从中观察和思考到了什么？', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['临床实践', '病例'] },
    { question: '如果患者家属因治疗效果不理想而情绪激动地质问你，你会如何沟通？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['医患沟通', '人文关怀'] },
    { question: '医学专业学习周期长、强度大，你为什么选择专升本继续读临床医学？对未来的执业规划是什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['升学动机', '职业规划'] },
  ],

  // ===================== 专升本：土木工程 =====================
  // 人设：土木工程学院教授，关注力学基础、工程制图与结构概念、实践经历和职业规划
  '土木工程': [
    { question: '钢筋混凝土梁的受弯破坏经历哪几个阶段？各阶段的受力特征是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['结构力学', '受弯构件'] },
    { question: '静定结构与超静定结构如何区分？超静定结构有哪些受力优点？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['结构力学'] },
    { question: '什么是应力、应变和弹性模量？胡克定律的适用条件是什么？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['材料力学'] },
    { question: '工程制图中三视图的投影规律是什么？剖面图与断面图的区别在哪里？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['工程制图'] },
    { question: '混凝土的强度等级是如何划分的？影响混凝土强度的主要因素有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['建筑材料'] },
    { question: '什么是结构的极限状态？承载能力极限状态与正常使用极限状态分别验算什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['结构设计'] },
    { question: '三铰拱与简支梁在受力上有何不同？什么是拱的合理拱轴线？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['结构力学', '拱'] },
    { question: '常见的建筑基础形式有哪些？如何根据地质条件选择基础方案？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['土力学', '基础工程'] },
    { question: '施工组织设计主要包括哪些内容？流水施工的时间参数有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['施工组织'] },
    { question: '什么是混凝土的蜂窝、麻面、露筋？它们的成因和防治措施分别是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['施工质量'] },
    { question: '你了解哪些结构设计或绘图软件（PKPM、YJK、AutoCAD、Revit、Midas）？用它完成过什么任务？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['软件工具'] },
    { question: '专科阶段你参加过哪些实习或课程设计（测量实习、施工实习、结构课程设计）？请说明你的具体工作。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['实践经历'] },
    { question: '如果在现场发现施工方未按图纸施工，而工长说「一直这么干没问题」，你会怎么处理？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['工程责任', '沟通'] },
    { question: '你为什么专升本报土木工程？未来想走设计、施工还是造价方向？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['升学动机', '职业规划'] },
  ],

  // ===================== 专升本：学前教育 =====================
  // 人设：学前教育学院教授，关注幼儿身心发展规律、保教知识与技能、亲和力与沟通表达
  '学前教育': [
    { question: '简述皮亚杰的认知发展阶段理论，前运算阶段幼儿的思维有哪些典型特点？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['幼儿心理学', '皮亚杰'] },
    { question: '为什么说游戏是幼儿园的基本活动？幼儿游戏可以分为哪些类型？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['学前教育学', '游戏'] },
    { question: '什么是最近发展区？维果茨基的理论对幼儿园教学有什么启示？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['教育心理学'] },
    { question: '幼儿园五大领域的教育内容分别是什么？各领域的目标取向有何不同？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['五大领域'] },
    { question: '什么是保教结合原则？在幼儿园一日生活中如何落实这一原则？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['保教知识'] },
    { question: '幼儿入园焦虑的表现和成因是什么？教师可以采取哪些缓解措施？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['幼儿心理学', '入园适应'] },
    { question: '如何为小班幼儿设计一节 15 分钟的教育活动？活动目标应当怎样撰写？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['教学设计'] },
    { question: '幼儿的攻击性行为有哪些表现？教师应如何分析和引导？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['幼儿心理学', '行为引导'] },
    { question: '幼儿常见传染病（手足口病、水痘）的预防与处置要点是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['卫生保健'] },
    { question: '幼儿园环境创设应遵循哪些原则？主题墙的创设如何体现幼儿的参与？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['环境创设'] },
    { question: '见习或实习中你组织过哪些活动（游戏、手工、故事、律动）？请具体描述一次完整的设计与实施过程。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['实践经历', '活动组织'] },
    { question: '弹唱、绘画、舞蹈、讲故事是幼儿教师的基本功，请说说你的技能训练情况和一次展示经历。', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['专业技能'] },
    { question: '如果幼儿在活动中突然流鼻血或摔倒受伤，你会怎么处理？家长质疑你的处理方式时又该怎么办？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['应急处理', '家园沟通'] },
    { question: '你为什么专升本读学前教育？你认为自己适合做幼儿教师吗，依据是什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['升学动机', '自我认知'] },
  ],

  // ===================== 专升本：电子商务 =====================
  // 人设：电子商务专业教授，关注电商模式与平台运营逻辑、网络营销基础、数据分析意识和学习规划
  '电子商务': [
    { question: 'B2B、B2C、C2C、O2O 四种电商模式各自的特点是什么？请各举一个代表平台。', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['电子商务概论', '商业模式'] },
    { question: '电商 GMV 由哪些因素构成？请写出拆解公式并说明各变量的含义。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['数据分析', 'GMV'] },
    { question: '什么是转化漏斗？从曝光到成交通常要经过哪些环节，各环节可以怎么优化？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['数据分析', '转化率'] },
    { question: '搜索电商与兴趣电商在流量分发逻辑上有何不同？各自的运营重点是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['平台运营'] },
    { question: '网络营销中 SEO 与 SEM 有什么区别？各自适合什么样的企业阶段？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['网络营销'] },
    { question: '什么是用户生命周期价值（LTV）？它与获客成本（CAC）之间应当满足什么关系？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['数据分析', '用户运营'] },
    { question: '复购率和客单价分别反映什么问题？提升复购常用的运营手段有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['运营指标'] },
    { question: '直播电商中的「人货场」如何理解？三者如何相互匹配？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['直播电商'] },
    { question: '什么是私域流量？与公域流量相比有哪些优势和运营难点？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['私域运营'] },
    { question: '请分析一个你熟悉的电商平台或店铺，它的商业模式和主要盈利点在哪里？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['案例分析'] },
    { question: '专科阶段你做过哪些电商相关实践（开店、客服、直播助理、社群运营、课程实训）？请说明你的角色和结果数据。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['实践经历'] },
    { question: '你用过哪些数据分析工具（Excel、生意参谋、抖音罗盘、Python）？用它得出过什么可落地的结论？', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['数据分析'] },
    { question: '如果店铺转化率突然下降，你会按什么顺序排查原因？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['问题排查'] },
    { question: '你为什么专升本读电子商务？未来想做运营、营销还是数据分析？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['升学动机', '职业规划'] },
  ],

  // ===================== 专升本：旅游管理 =====================
  // 人设：旅游管理学院教授，关注旅游学基础、服务意识与应变能力、行业认知和职业规划
  '旅游管理': [
    { question: '旅游活动的构成要素有哪些？旅游资源的开发应遵循哪些原则？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['旅游学概论'] },
    { question: '什么是旅游承载力？它主要受哪些因素影响？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['旅游学概论', '可持续'] },
    { question: '旅游产品有哪些不同于一般商品的特点？这些特点对营销提出了什么要求？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['旅游学概论'] },
    { question: '旅行社、OTA 平台与传统线下门店在产品销售上各有什么优劣？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['旅行社管理'] },
    { question: '酒店前厅、客房、餐饮三大部门的主要职责分别是什么？', question_type: '专业知识', difficulty: 'easy', frequency: 4, tags: ['酒店管理'] },
    { question: '导游服务的基本原则和规范流程是什么？地陪与全陪的职责有何不同？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['导游业务'] },
    { question: '旅游者投诉的常见原因有哪些？处理投诉的基本步骤和注意事项是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['服务管理'] },
    { question: '景区如何做好旺季客流调控？预约制和分时入园解决了什么问题？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['景区管理'] },
    { question: '什么是服务补救？为什么说它是提升游客满意度的关键环节？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['服务管理'] },
    { question: '请分析一个你熟悉的旅游目的地，它的核心吸引物和客源结构是怎样的？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['案例分析'] },
    { question: '专科阶段你参加过哪些旅游或酒店实习（前台、餐饮、导游、会展）？请描述一次具体经历和你的收获。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['实践经历'] },
    { question: '你有没有带团、讲解或组织活动的经验？遇到过什么突发情况，你是怎么处理的？', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['实践经历', '应变'] },
    { question: '如果团队游客在景区走失，或有人突发疾病，作为导游你会按什么顺序处理？', question_type: '情景题', difficulty: 'medium', frequency: 5, tags: ['应急处理'] },
    { question: '你为什么专升本读旅游管理？你了解这个行业的工作强度、淡旺季规律和收入结构吗？请说说你的判断依据。', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['升学动机', '行业认知'] },
  ],

  // ===================== 专升本：金融学 =====================
  // 人设：金融学院教授，关注金融学基础、货币银行与证券知识、风险意识和职业规划
  '金融学': [
    { question: '简述货币乘数的决定因素。', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['货币银行学', '货币乘数'] },
    { question: '利率上升对债券价格的影响机制是什么？久期在其中起什么作用？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['证券投资', '债券'] },
    { question: '中央银行的三大货币政策工具是什么？它们分别通过什么渠道影响货币供给？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['货币银行学', '货币政策'] },
    { question: '货币层次 M0、M1、M2 是如何划分的？M2 增速的变化说明了什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['货币银行学'] },
    { question: '股票与债券在收益来源和风险特征上有何区别？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['证券投资'] },
    { question: '什么是系统性风险与非系统性风险？为什么投资组合可以分散非系统性风险？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['风险管理'] },
    { question: '汇率变动受哪些因素影响？本币贬值对进出口和资本流动有何影响？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['国际金融'] },
    { question: '资本资产定价模型（CAPM）的基本形式是什么？贝塔系数代表什么含义？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['证券投资', 'CAPM'] },
    { question: '商业银行的主要业务和收入来源有哪些？资本充足率为什么重要？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['商业银行'] },
    { question: '信用风险、市场风险和操作风险分别指什么？各有哪些常见的计量或管理手段？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['风险管理'] },
    { question: '专科阶段你做过哪些金融相关实践（银行或券商实习、模拟炒股、理财课程实训）？请说明你负责的工作和结论。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['实践经历'] },
    { question: '你有没有关注过某个金融事件或政策（降准、LPR 调整、美联储加息）？请谈谈你的分析。', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['行业观察'] },
    { question: '如果一位风险承受能力很低的客户坚持要买高收益的股票型产品，你会怎么处理？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['适当性管理', '风险意识'] },
    { question: '你为什么专升本读金融学？未来想进银行、券商，还是继续考研？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['升学动机', '职业规划'] },
  ],

  // ===================== 考研：软件工程 =====================
  // 人设：软件学院研究生导师，关注软件工程理论、需求与架构设计方法、项目实践经历和读研规划
  '软件工程': [
    { question: '软件生命周期有哪些模型？敏捷与瀑布的本质区别是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['软件工程', '过程模型'] },
    { question: '什么是软件需求？功能需求与非功能需求如何区分，非功能需求为什么容易被忽略？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['需求工程'] },
    { question: '什么是软件架构？分层架构与微服务架构各自的优缺点是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['软件架构'] },
    { question: '高内聚、低耦合的具体含义是什么？在模块划分中如何判断一个设计是否合理？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['软件设计'] },
    { question: '什么是技术债务？它是怎么产生的，通常有哪些偿还策略？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['项目管理'] },
    { question: 'UML 中的用例图、类图、时序图分别描述系统的哪个侧面？各自在什么阶段使用？', question_type: '专业知识', difficulty: 'easy', frequency: 4, tags: ['建模', 'UML'] },
    { question: '软件测试中等价类划分与边界值分析的基本思想是什么？它们能解决什么问题？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['软件测试'] },
    { question: '什么是开闭原则？请结合策略模式说明如何在不修改原有代码的前提下扩展功能。', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['设计模式'] },
    { question: '软件项目的工作量估算有哪些方法（COCOMO、故事点、三点估算）？各自适用于什么场景？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['项目管理', '估算'] },
    { question: 'Git Flow 与主干开发（Trunk Based）在分支策略上有什么区别？团队该如何取舍？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['配置管理'] },
    { question: '介绍一个你参与开发的软件项目：你负责哪个模块，用了什么技术选型，遇到的最大设计难题是什么？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你的项目经历过需求变更吗？变更如何影响你的设计和进度，你是怎么应对的？', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['项目', '需求变更'] },
    { question: '项目进入集成阶段才发现两个模块接口不兼容，而工期只剩一周，你会怎么处理？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['项目管理', '应变'] },
    { question: '你为什么报考软件工程研究生？想研究哪个方向，读研期间的计划是什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 5, tags: ['读研规划'] },
  ],

  // ===================== 考研：人工智能 =====================
  // 人设：人工智能方向研究生导师，关注机器学习与深度学习基础、数学功底、论文与竞赛经历、科研潜力
  '人工智能': [
    { question: '解释过拟合的成因与常见缓解手段。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['机器学习', '过拟合'] },
    { question: '如何理解偏差与方差？它们与欠拟合、过拟合分别是什么关系？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['机器学习', '泛化'] },
    { question: '批量梯度下降、随机梯度下降与小批量梯度下降有什么区别？学习率过大会出现什么现象？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['优化'] },
    { question: '为什么分类任务常用交叉熵损失而回归任务常用均方误差？两者的梯度特性有何不同？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['损失函数'] },
    { question: '卷积神经网络中卷积核、池化层和感受野分别起什么作用？为什么卷积比全连接更适合图像？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['深度学习', 'CNN'] },
    { question: '什么是注意力机制？Transformer 相比 RNN 在并行计算和长距离依赖上有哪些优势？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['深度学习', 'Transformer'] },
    { question: '特征值分解与奇异值分解有什么区别？SVD 在主成分分析中是如何应用的？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['线性代数', '降维'] },
    { question: '什么是最大似然估计？它与贝叶斯估计在思想上的区别是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['概率统计'] },
    { question: '决策树如何选择划分特征？信息增益、信息增益率与基尼指数的区别是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['机器学习', '决策树'] },
    { question: '评价分类模型为什么不能只看准确率？精确率、召回率与 F1 分别适用于什么场景？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['模型评估'] },
    { question: '你复现过哪些论文，或参加过哪些竞赛（Kaggle、天池、数学建模）？请说明你负责的部分和最终结果。', question_type: '项目经历', difficulty: 'hard', frequency: 5, tags: ['科研经历', '竞赛'] },
    { question: '你读过哪些 AI 方向的论文？请选一篇谈谈你的理解，并说说它可能的局限。', question_type: '项目经历', difficulty: 'hard', frequency: 5, tags: ['论文阅读', '科研潜力'] },
    { question: '如果实验结果始终达不到论文报告的水平，你会按什么顺序排查原因？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['实验排查'] },
    { question: '你为什么选择人工智能方向读研？对哪个子方向最感兴趣，为什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 5, tags: ['读研规划', '研究方向'] },
  ],

  // ===================== 考研：电子信息 =====================
  // 人设：电子信息方向研究生导师，关注信号与系统、数字电路与通信原理、实验实践能力和科研意愿
  '电子信息': [
    { question: '简述傅里叶变换的物理意义。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['信号与系统', '傅里叶'] },
    { question: '采样定理的内容是什么？采样频率不足会产生什么现象，工程上如何避免？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['信号与系统', '采样'] },
    { question: '什么是线性时不变系统？它的两个基本性质如何体现在卷积运算中？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['信号与系统', 'LTI'] },
    { question: '拉普拉斯变换与傅里叶变换是什么关系？为什么分析系统稳定性时常用拉普拉斯变换？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['信号与系统', '复频域'] },
    { question: '组合逻辑电路与时序逻辑电路的区别是什么？触发器在其中起什么作用？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['数字电路'] },
    { question: '什么是卡诺图？用它对逻辑函数化简的基本原理是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['数字电路'] },
    { question: '模拟调制中 AM、FM、PM 有什么区别？各自的抗噪声能力如何？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['通信原理', '调制'] },
    { question: '香农公式说明了什么？信道容量与带宽、信噪比之间是什么关系？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['通信原理', '信息论'] },
    { question: '低通、高通、带通滤波器的频率特性分别是什么？巴特沃斯与切比雪夫滤波器有何区别？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['信号处理', '滤波器'] },
    { question: '什么是电磁兼容？PCB 设计中减少干扰的常见措施有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['电磁兼容', '硬件设计'] },
    { question: '你做过哪些电路或信号处理实验（模电、数电、单片机、DSP、通信）？请具体说明你的操作和结果。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['实验实践'] },
    { question: '你有没有用 MATLAB、Multisim 或 Python 做过仿真？当仿真与实测结果不一致时你是怎么分析的？', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['仿真实践'] },
    { question: '调试电路时示波器测得的波形与理论预期不符，你会按什么顺序排查？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['排障'] },
    { question: '你为什么报考电子信息专业研究生？想研究信号处理、通信还是嵌入式方向？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['读研规划', '研究方向'] },
  ],

  // ===================== 考研：会计硕士MPAcc =====================
  // 人设：会计硕士导师，关注财务会计与管理会计基础、财务报表分析、逻辑思维和案例分析能力
  '会计硕士MPAcc': [
    { question: '简述资产负债表与利润表的勾稽关系。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['财务报表'] },
    { question: '会计的基本假设有哪些？权责发生制与收付实现制的区别是什么？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['会计基础'] },
    { question: '什么是借贷记账法？「有借必有贷，借贷必相等」的内在依据是什么？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['会计基础'] },
    { question: '现金流量表分为哪几类活动？为什么会出现净利润为正而经营活动现金流为负的情况？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['财务报表', '现金流量'] },
    { question: '收入确认的「五步法」包括哪些步骤？它主要解决了什么问题？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['财务会计', '收入准则'] },
    { question: '变动成本法与完全成本法在利润计算上有什么差异？差异来自哪里？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['管理会计'] },
    { question: '什么是本量利分析？盈亏平衡点如何计算，它在经营决策中有什么作用？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['管理会计', '本量利'] },
    { question: '流动比率、速动比率和资产负债率分别反映什么？这些指标越高越好吗？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['财务报表分析'] },
    { question: '应收账款周转率下降可能说明哪些问题？使用该指标时要注意什么局限？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['财务报表分析'] },
    { question: '什么是审计重要性水平？重要性水平与所需审计证据的数量之间是什么关系？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['审计学'] },
    { question: '你有没有做过完整的财务报表分析案例？请说明你使用的分析框架和得出的结论。', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['案例分析'] },
    { question: '专科或本科阶段的会计实训、事务所实习中你做过哪些具体工作（填制凭证、编制报表、整理底稿）？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['实践经历'] },
    { question: '如果发现一笔已入账业务缺少原始凭证，而领导要求先结账，你会怎么处理？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['职业操守', '会计规范'] },
    { question: '你为什么报考 MPAcc？未来想做企业财务、事务所审计还是继续深造？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['读研规划', '职业规划'] },
  ],

  // ===================== 考研：新闻传播 =====================
  // 人设：新闻传播学院研究生导师，关注传播学理论、媒介素养与热点分析、文字表达能力和社会观察力
  '新闻传播': [
    { question: '议程设置理论的核心观点是什么？在新媒体环境下有哪些变化？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['传播学理论', '议程设置'] },
    { question: '沉默的螺旋理论如何解释舆论的形成？在网络时代这一理论还成立吗？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['传播学理论', '舆论'] },
    { question: '使用与满足理论的研究取向是什么？它与传统效果研究范式的根本区别在哪里？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['传播学理论'] },
    { question: '什么是拟态环境？它与李普曼提出的「刻板印象」有什么关系？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['传播学理论', '李普曼'] },
    { question: '新闻价值的构成要素有哪些？请结合一条近期新闻说明它为什么有新闻价值。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['新闻实务', '新闻价值'] },
    { question: '新闻真实与客观性原则的内涵是什么？在算法推荐环境下它们遇到了哪些挑战？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['新闻理论', '媒介伦理'] },
    { question: '什么是媒介融合？传统媒体转型的主要路径和现实困难有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['媒介融合'] },
    { question: '消息写作中的倒金字塔结构是什么？它为什么适合新闻传播？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['新闻写作'] },
    { question: '算法推荐带来的「信息茧房」与「回音室效应」分别指什么？可以如何缓解？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['媒介分析', '算法'] },
    { question: '什么是舆论监督？它与「正面宣传为主」的要求应当如何统一？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['新闻理论', '舆论监督'] },
    { question: '你有没有做过新闻采访或内容创作（校媒、公众号、短视频、媒体实习）？请讲一个你独立完成的作品。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['新闻实务', '作品'] },
    { question: '请选一个近期的传播现象或舆情事件，用传播学理论分析它的扩散机制。', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['热点分析', '理论应用'] },
    { question: '如果你采写的稿件被编辑大幅删改，或采访对象事后要求撤稿，你会怎么处理？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['新闻伦理', '沟通'] },
    { question: '你为什么报考新闻传播学研究生？希望研究哪个方向，为什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['读研规划', '研究方向'] },
  ],

  // ===================== 考研：教育学 =====================
  // 人设：教育学院研究生导师，关注教育学原理、教育心理学基础、教育热点理解和研究兴趣
  '教育学': [
    { question: '简述建构主义学习理论对教学的启示。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['学习理论', '建构主义'] },
    { question: '教育的本质属性是什么？教育与社会发展、人的发展分别是什么关系？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['教育学原理'] },
    { question: '行为主义、认知主义与建构主义在学习观上的根本分歧是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['学习理论'] },
    { question: '什么是最近发展区？它如何影响教学内容的难度设计？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['教育心理学', '维果茨基'] },
    { question: '课程的三级管理体制指什么？国家课程、地方课程与校本课程各自的定位是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['课程与教学论'] },
    { question: '什么是教育目的与培养目标？二者与教学目标之间是什么关系？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['教育学原理'] },
    { question: '教学过程中「教师主导」与「学生主体」如何统一？请举例说明。', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['教学论'] },
    { question: '教育研究中的问卷调查、访谈与课堂观察各有什么优缺点？如何保证研究的信度与效度？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['研究方法'] },
    { question: '什么是教育公平？教育机会均等包含哪几个层面的含义？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['教育社会学', '教育热点'] },
    { question: '「双减」政策的核心目标是什么？它对学校教学和校外培训分别提出了哪些要求？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['教育热点', '教育政策'] },
    { question: '你有没有参加过教育见习、支教或家教？请描述一次你设计并实施的完整教学活动。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['实践经历'] },
    { question: '你读过哪些教育学经典或研究文献？请选一本（篇）谈谈核心观点和你的评价。', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['文献阅读', '研究兴趣'] },
    { question: '如果发现班里一名学生成绩突然下滑但拒绝沟通，作为老师你会怎么介入？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['教育情境', '沟通'] },
    { question: '你为什么报考教育学研究生？想研究哪个方向，读研计划是什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 5, tags: ['读研规划', '研究兴趣'] },
  ],

  // ===================== 考研：心理学 =====================
  // 人设：心理学系研究生导师，关注普通心理学与实验设计、统计与测量基础、研究兴趣和科研伦理意识
  '心理学': [
    { question: '简述经典条件反射与操作性条件反射的区别。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['普通心理学', '学习'] },
    { question: '什么是工作记忆？它与短时记忆、长时记忆在容量和编码方式上有何不同？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['认知心理学', '记忆'] },
    { question: '感觉阈限与差别阈限分别指什么？韦伯定律的内容是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['普通心理学', '感知觉'] },
    { question: '皮亚杰认知发展阶段理论与埃里克森心理社会发展理论的核心差异是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['发展心理学'] },
    { question: '什么是信度与效度？两者之间是什么关系，分别有哪些常用估计方法？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['心理测量'] },
    { question: '假设检验中第一类错误与第二类错误分别是什么？它们与显著性水平有什么关系？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['心理统计'] },
    { question: '方差分析适用于什么研究设计？为什么比较三个及以上组均值不能用多次 t 检验？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['心理统计', '方差分析'] },
    { question: '你了解哪些心理学实验范式（Stroop、Go/No-go、IAT、启动范式）？请说明其中一个的逻辑。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['实验设计', '范式'] },
    { question: '实验中的自变量、因变量与额外变量分别如何处理？如何避免实验者效应和期望效应？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['实验设计'] },
    { question: '什么是认知失调理论？请举一个生活中的例子说明它的解释力。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['社会心理学'] },
    { question: '你参与过哪些心理学研究或调研项目？请说明研究问题、你负责的环节和主要结果。', question_type: '项目经历', difficulty: 'hard', frequency: 5, tags: ['科研经历'] },
    { question: '如果让你设计一个关于手机使用与注意力的研究，你会怎么设定假设、变量和被试方案？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['研究设计'] },
    { question: '被试在实验中途要求退出，或你发现数据存在异常值，你会怎么处理？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['科研伦理', '数据规范'] },
    { question: '你为什么报考心理学研究生？对认知、发展与教育、临床哪个方向更感兴趣？', question_type: 'HR问题', difficulty: 'medium', frequency: 5, tags: ['读研规划', '研究兴趣'] },
  ],

  // ===================== 考研：马克思主义理论 =====================
  // 人设：马克思主义学院研究生导师，关注马克思主义基本原理、时事政治理解、理论联系实际能力和读研规划
  '马克思主义理论': [
    { question: '如何理解实践是检验真理的唯一标准？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['马克思主义原理', '真理观'] },
    { question: '马克思主义哲学中物质与意识的辩证关系是什么？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['马克思主义原理', '唯物论'] },
    { question: '矛盾的普遍性与特殊性原理是什么？它为什么是「矛盾问题的精髓」？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['马克思主义原理', '辩证法'] },
    { question: '如何理解社会存在与社会意识的辩证关系？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['历史唯物主义'] },
    { question: '生产力与生产关系、经济基础与上层建筑的矛盾运动规律是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['历史唯物主义'] },
    { question: '为什么说人民群众是历史的创造者？这一原理在当代有什么现实意义？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['历史唯物主义'] },
    { question: '什么是商品二因素与劳动二重性？它们如何构成马克思劳动价值论的基础？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['政治经济学'] },
    { question: '剩余价值是如何产生的？绝对剩余价值与相对剩余价值的区别是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['政治经济学'] },
    { question: '如何理解「两个结合」，特别是「同中华优秀传统文化相结合」的深刻内涵？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['中国化理论', '时事政治'] },
    { question: '中国式现代化的中国特色体现在哪几个方面？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['中国化理论', '时事政治'] },
    { question: '你读过哪些马克思主义经典著作（《共产党宣言》《资本论》《实践论》等）？请谈谈你的理解。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['经典著作'] },
    { question: '你有没有参加过理论宣讲、社会调查或红色实践？请说明你的具体工作和收获。', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['社会实践'] },
    { question: '如果同学在讨论中提出「马克思主义已经过时了」，你会怎么回应？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['理论联系实际', '辨析'] },
    { question: '你为什么报考马克思主义理论专业？想研究哪个方向，读研期间如何规划？', question_type: 'HR问题', difficulty: 'medium', frequency: 5, tags: ['读研规划', '研究方向'] },
  ],

  // ===================== 市场：广告投放优化师 =====================
  // 人设：资深广告投放负责人，关注投放账户结构与定向策略、素材与创意迭代、成本与ROI控制、平台规则与数据归因
  '广告投放优化师': [
    { question: '信息流广告的账户结构一般怎么搭？计划、广告组、创意三个层级各自控制什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['账户结构'] },
    { question: '定向方式中，兴趣定向、行为定向与人群包（DMP）分别适合什么投放阶段？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['定向策略'] },
    { question: 'OCPM 与 CPC 出价的本质区别是什么？为什么效果类投放更常用 OCPM？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['出价策略'] },
    { question: '广告冷启动期通常怎么度过？模型学习期数据波动大，你会怎么判断该不该调价或关停？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['冷启动', '模型学习'] },
    { question: 'CTR、CVR、CPM、CPA、ROI 之间是什么换算关系？请写出关键公式。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['核心指标'] },
    { question: 'ROI 不达标时，你会从哪些维度拆解问题？出价、素材、落地页、定向分别怎么排查？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['ROI优化', '问题排查'] },
    { question: '素材测试应该怎么设计？一次测几条、跑多少量、用什么指标判定胜负？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['素材测试'] },
    { question: '素材衰退的表现是什么？如何判断是素材疲劳还是人群被洗完了？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['素材迭代'] },
    { question: '归因窗口和归因模型（末次点击、线性、时间衰减）如何影响投放决策？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['数据归因'] },
    { question: '什么是「跑量」与「控成本」的矛盾？在预算有限时你会如何取舍？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['预算分配'] },
    { question: '多平台投放时，巨量、腾讯广告、快手的算法特点和人群差异是什么？预算怎么分配？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['平台策略'] },
    { question: '介绍一个你负责过的投放项目：预算规模多大，你做了什么优化，ROI 从多少提到多少？', question_type: '项目经历', difficulty: 'hard', frequency: 5, tags: ['项目'] },
    { question: '你做过哪些 A/B 测试或素材迭代的复盘？请说说数据结论和后续动作。', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['素材测试', '复盘'] },
    { question: '如果账户连续三天成本超标 50%，而客户要求当天必须放量，你会怎么处理？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['应变', '客户沟通'] },
    { question: '如果投放数据与客户后台的成交数据对不上，双方各执一词，你会怎么推进解决？', question_type: '情景题', difficulty: 'medium', frequency: 3, tags: ['数据归因', '沟通'] },
    { question: '你为什么选择做广告投放优化师？你认为这个岗位最核心的能力是什么？', question_type: 'HR问题', difficulty: 'easy', frequency: 4, tags: ['职业认知'] },
  ],

  /* 市场营销（专升本）
   * ⚠️ 命名注意：岗位库里另有一个**求职类**岗位就叫「市场营销」（市场分类），
   * 两者名字极易混淆。本键带「（专升本）」后缀，与 positions.js 的正式名严格一致。
   * 出题口径按专升本教授人设：营销理论基础 / 市场调研方法 / 案例分析 / 升学动机，
   * 不要写成求职类的「为什么选择我们公司」。
   * （Lead 补写：该岗位是题库覆盖的最后一个缺口，其余 77 个岗位由三批队友交付。） */
  '市场营销（专升本）': [
    { question: '请简述市场营销的核心概念，并说明它与「推销」「销售」的本质区别。', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['营销基础'] },
    { question: '4P 理论包含哪些要素？在今天的数字营销环境下，它有哪些局限？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['营销理论'] },
    { question: '什么是 STP 战略？请说明市场细分、目标市场选择与定位之间的关系。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['STP'] },
    { question: '消费者购买决策过程包含哪几个阶段？各阶段的营销着力点是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['消费者行为'] },
    { question: '影响消费者购买行为的主要因素有哪些？请结合一个具体品类说明。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['消费者行为'] },
    { question: '市场调研中，一手数据和二手数据有什么区别？各自常用的收集方法有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['市场调研'] },
    { question: '设计一份问卷时，有哪些常见错误会导致数据失真？你会如何避免？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['市场调研'] },
    { question: '什么是产品生命周期？不同阶段的营销策略重点分别是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['产品策略'] },
    { question: '请说明品牌资产的含义，以及品牌忠诚度对企业为什么重要。', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['品牌'] },
    { question: '如何看待「价格战」？除了降价，企业还有哪些应对竞争的手段？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['竞争策略'] },
    { question: '请举一个你印象深刻的企业营销案例，分析它成功或失败的原因。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['案例分析'] },
    { question: '你在专科阶段参加过哪些与营销相关的实践、竞赛或实习？你的具体贡献是什么？', question_type: '项目经历', difficulty: 'easy', frequency: 4, tags: ['实践经历'] },
    { question: '如果让你为一款新产品设计上市推广方案，你会按什么步骤推进？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['营销策划'] },
    { question: '你为什么选择专升本继续读市场营销？希望在本科阶段重点补强哪些能力？', question_type: 'HR问题', difficulty: 'easy', frequency: 5, tags: ['升学动机'] },
  ],
}

module.exports = { SPECIFIC_MISC }
