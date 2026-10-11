/**
 * 岗位种子数据
 * 运行: npm run seed
 */
const positions = [
  // 技术类
  { name: 'Java开发', category: '技术', description: 'Java后端开发工程师', interviewer_persona: '你是一位资深Java技术面试官，关注数据结构、JVM、Spring框架、数据库和分布式系统。', key_skills: ['Java', 'Spring Boot', 'MySQL', 'Redis', 'JVM'], sort_order: 1 },
  { name: '前端开发', category: '技术', description: 'Web前端开发工程师', interviewer_persona: '你是一位资深前端面试官，关注JavaScript基础、Vue/React框架、CSS、工程化和性能优化。', key_skills: ['JavaScript', 'Vue', 'React', 'CSS', 'Webpack'], sort_order: 2 },
  { name: 'Python开发', category: '技术', description: 'Python后端/数据开发工程师', interviewer_persona: '你是一位Python技术面试官，关注Python基础、Django/Flask、数据分析和爬虫。', key_skills: ['Python', 'Django', 'Flask', 'Pandas'], sort_order: 3 },
  { name: 'C++开发', category: '技术', description: 'C++ 后端/客户端开发工程师', interviewer_persona: '你是一位资深C++面试官，关注C++11/14/17新特性、内存管理与智能指针、多线程与锁、STL实现与性能优化。', key_skills: ['C++', 'STL', '内存管理', '多线程', 'CMake'], sort_order: 4 },
  { name: 'Android开发', category: '技术', description: 'Android 客户端开发工程师', interviewer_persona: '你是一位资深Android面试官，关注Kotlin/Java语言基础、Activity与Fragment生命周期、Handler与线程模型、性能优化与机型适配。', key_skills: ['Kotlin', 'Android', 'Jetpack', '性能优化', 'Gradle'], sort_order: 5 },
  { name: '全栈工程师', category: '技术', description: '全栈开发工程师（前后端与数据库）', interviewer_persona: '你是一位资深全栈面试官，关注前端工程化、后端服务设计、数据库建模与系统取舍能力，重视候选人能否独立打通完整产品链路。', key_skills: ['JavaScript', 'Node.js', 'Vue/React', 'MySQL', 'RESTful', 'Docker'], sort_order: 6 },
  { name: 'Go开发', category: '技术', description: 'Go后端开发工程师', interviewer_persona: '你是一位资深Go语言面试官，关注Goroutine与并发模型、GMP调度、内存分配与GC、微服务与高并发系统设计。', key_skills: ['Go', 'Goroutine', 'gRPC', 'Kubernetes', 'Redis'], sort_order: 7 },
  { name: 'AI全栈工程师', category: '技术', description: 'AI应用全栈工程师（大模型应用开发）', interviewer_persona: '你是一位资深AI应用面试官，关注大模型应用工程化：Prompt设计、RAG检索增强、Agent工作流编排、向量数据库、评估与评测体系，以及前后端落地能力。', key_skills: ['LLM', 'RAG', 'Agent', 'LangChain', '向量数据库', 'Python'], sort_order: 8 },
  { name: 'AI Agent开发', category: '技术', description: 'AI Agent / 智能体应用开发工程师', interviewer_persona: '你是一位资深Agent系统面试官，关注Agent架构设计：任务分解、工具调用、记忆与状态管理、多智能体协作、容错与可观测性、以及幻觉控制。', key_skills: ['Agent', 'Function Calling', 'ReAct', 'MCP', '工作流编排', 'Python'], sort_order: 9 },
  { name: '算法工程师', category: '技术', description: '算法工程师（推荐/搜索/NLP方向）', interviewer_persona: '你是一位资深算法面试官，关注机器学习基础、特征工程、推荐系统与排序模型、A/B实验与指标体系、以及业务问题的建模能力。', key_skills: ['机器学习', '推荐系统', '特征工程', 'A/B实验', 'Python'], sort_order: 10 },
  { name: '测试工程师', category: '技术', description: '软件测试工程师', interviewer_persona: '你是一位测试经理，关注测试用例设计、自动化测试、性能测试和缺陷管理。', key_skills: ['测试用例', 'Selenium', 'JMeter', 'Postman'], sort_order: 11 },
  { name: '数据分析', category: '技术', description: '数据分析师', interviewer_persona: '你是一位数据分析总监，关注SQL、统计学、数据可视化和业务理解。', key_skills: ['SQL', 'Python', 'Tableau', '统计学'], sort_order: 12 },
  { name: '运维工程师', category: '技术', description: '运维 / DevOps 工程师', interviewer_persona: '你是一位资深运维架构师，关注Linux系统、CI/CD流水线、容器化与Kubernetes、监控告警与故障排查能力。', key_skills: ['Linux', 'Docker', 'Kubernetes', 'CI/CD', 'Prometheus'], sort_order: 13 },
  { name: 'iOS开发', category: '技术', description: 'iOS 客户端开发工程师', interviewer_persona: '你是一位资深iOS面试官，关注Swift语法与ARC内存管理、RunLoop与消息机制、UI渲染与性能调优、上架审核与多机型适配。', key_skills: ['Swift', 'UIKit', 'SwiftUI', 'ARC', '性能调优'], sort_order: 14 },
  { name: '大数据开发', category: '技术', description: '大数据开发工程师（离线/实时数仓方向）', interviewer_persona: '你是一位资深大数据面试官，关注Hadoop生态、Spark/Flink计算引擎、数仓分层建模、数据倾斜与任务调优。', key_skills: ['Hadoop', 'Spark', 'Flink', 'Hive', '数仓建模'], sort_order: 15 },
  { name: '嵌入式开发', category: '技术', description: '嵌入式软件工程师', interviewer_persona: '你是一位资深嵌入式面试官，关注C语言与指针、单片机与外设驱动、RTOS任务调度、通信协议（UART/I2C/SPI）与软硬件联调能力。', key_skills: ['C语言', 'STM32', 'RTOS', '驱动开发', '通信协议'], sort_order: 16 },
  { name: '网络安全', category: '技术', description: '网络安全工程师（渗透测试/应急响应方向）', interviewer_persona: '你是一位资深网络安全面试官，关注渗透测试思路、常见漏洞原理（OWASP Top10）、应急响应流程、合规意识。', key_skills: ['渗透测试', 'OWASP Top10', '应急响应', '等级保护', 'Web安全'], sort_order: 17 },
  { name: '游戏客户端开发', category: '技术', description: '游戏客户端开发工程师（Unity/UE方向）', interviewer_persona: '你是一位资深游戏客户端面试官，关注Unity/UE引擎使用、C#/C++编程功底、渲染与性能优化、网络同步与热更新方案。', key_skills: ['Unity', 'C#', 'Unreal', '渲染优化', '热更新'], sort_order: 18 },
  { name: '数据库DBA', category: '技术', description: '数据库管理员（DBA）', interviewer_persona: '你是一位资深DBA面试官，关注SQL优化与执行计划、索引与锁机制、主从复制与高可用架构、备份恢复与线上故障处理。', key_skills: ['MySQL', 'SQL优化', '主从复制', '备份恢复', '高可用'], sort_order: 19 },
  { name: '前端架构师', category: '技术', description: '前端架构师', interviewer_persona: '你是一位资深前端架构面试官，关注大型前端工程架构与微前端、构建与性能治理、组件库与规范建设、技术选型与协作推动。', key_skills: ['微前端', '工程化', '性能治理', '组件库', '技术选型'], sort_order: 20 },
  { name: '测试开发工程师', category: '技术', description: '测试开发工程师（自动化/效能方向）', interviewer_persona: '你是一位资深测试开发面试官，关注自动化测试框架设计、接口与UI自动化、持续集成流水线、质量度量与研发效能提升。', key_skills: ['自动化测试', '接口测试', 'CI/CD', '测试框架', '质量度量'], sort_order: 21 },
  { name: 'SRE', category: '技术', description: 'SRE 站点可靠性工程师', interviewer_persona: '你是一位资深SRE面试官，关注SLO/SLI指标体系、可观测性与监控告警、容量规划与混沌工程、故障复盘与自动化运维。', key_skills: ['SLO', '可观测性', 'Prometheus', '混沌工程', '自动化运维'], sort_order: 22 },

  // 产品类
  { name: '产品经理', category: '产品', description: '互联网产品经理', interviewer_persona: '你是一位资深产品总监，关注需求分析、产品设计、用户思维、数据分析和项目管理。', key_skills: ['需求分析', '原型设计', '用户研究', '数据分析'], sort_order: 23 },
  { name: 'AI产品经理', category: '产品', description: 'AI 产品经理（大模型应用方向）', interviewer_persona: '你是一位资深AI产品总监，关注AI场景价值判断、大模型能力边界、Prompt与效果评测体系、商业化路径与人机协同设计。', key_skills: ['AI场景化', 'Prompt设计', '效果评测', '商业化', '需求分析'], sort_order: 24 },
  { name: 'B端产品经理', category: '产品', description: 'B端 / SaaS 产品经理', interviewer_persona: '你是一位资深B端产品总监，关注业务流程抽象与建模、角色权限与多租户设计、客户需求与交付落地、商业化与续费指标。', key_skills: ['业务建模', '需求分析', 'SaaS', '流程设计', '客户调研'], sort_order: 25 },
  { name: '数据产品经理', category: '产品', description: '数据产品经理', interviewer_persona: '你是一位资深数据产品总监，关注指标体系与口径治理、数据看板与BI设计、埋点方案与数据质量、数据驱动的决策闭环。', key_skills: ['指标体系', '埋点设计', 'BI看板', 'SQL', '数据治理'], sort_order: 26 },
  { name: '策略产品经理', category: '产品', description: '策略产品经理（推荐/增长策略方向）', interviewer_persona: '你是一位资深策略产品面试官，关注策略目标与约束定义、召回与排序逻辑、A/B实验设计与效果归因、策略与体验的平衡。', key_skills: ['策略设计', 'A/B实验', '推荐算法', '效果归因', '数据分析'], sort_order: 27 },
  { name: '游戏策划', category: '产品', description: '游戏策划（数值/系统方向）', interviewer_persona: '你是一位资深游戏策划面试官，关注核心玩法与系统设计、数值模型与经济平衡、玩家体验节奏、竞品分析与版本迭代。', key_skills: ['系统设计', '数值策划', '玩法设计', '竞品分析', '版本迭代'], sort_order: 28 },

  // 运营类
  { name: '新媒体运营', category: '运营', description: '新媒体内容运营', interviewer_persona: '你是一位运营总监，关注内容策划、用户增长、数据分析和平台规则。', key_skills: ['内容策划', '用户增长', '数据分析', '文案'], sort_order: 30 },
  { name: '用户运营', category: '运营', description: '用户运营专员', interviewer_persona: '你是一位用户运营经理，关注用户生命周期、社群运营、活动策划和留存提升。', key_skills: ['用户分层', '社群运营', '活动策划'], sort_order: 31 },
  { name: '内容运营', category: '运营', description: '内容运营专员', interviewer_persona: '你是一位资深内容运营总监，关注内容定位与选题策划、内容生产与审核流程、爆款内容拆解、数据复盘与账号矩阵运营。', key_skills: ['选题策划', '内容生产', '数据复盘', '矩阵运营', '文案'], sort_order: 32 },
  { name: '活动运营', category: '运营', description: '活动运营专员', interviewer_persona: '你是一位资深活动运营经理，关注活动目标拆解、玩法与机制设计、资源排期与风险预案、参与率与转化率复盘。', key_skills: ['活动策划', '玩法设计', '目标拆解', '资源协调', '数据复盘'], sort_order: 33 },
  { name: '电商运营', category: '运营', description: '电商平台运营（店铺/类目方向）', interviewer_persona: '你是一位资深电商运营经理，关注店铺流量结构与搜索权重、转化率与客单价提升、大促节奏与库存协同、投产比与数据复盘。', key_skills: ['店铺运营', '转化率优化', '大促策划', 'ROI', '数据分析'], sort_order: 34 },
  { name: '社群运营', category: '运营', description: '社群运营专员', interviewer_persona: '你是一位资深社群运营经理，关注社群分层与生命周期、话题与内容运营、KOC培育与转化路径、SOP沉淀与工具化。', key_skills: ['社群分层', '用户激活', 'SOP沉淀', '私域转化', 'KOC运营'], sort_order: 35 },
  { name: '私域运营', category: '运营', description: '私域运营负责人', interviewer_persona: '你是一位资深私域运营负责人，关注引流-承接-转化的私域链路设计、用户标签与分层触达、企微与自动化工具、复购率与LTV提升。', key_skills: ['私域链路', '用户分层', '企微运营', '复购提升', 'LTV'], sort_order: 36 },

  // 专升本专业
  { name: '计算机科学与技术', category: '专升本专业', description: '专升本计算机专业面试', interviewer_persona: '你是一位大学计算机系教授，面试风格严谨，关注专业基础、学习态度和未来规划。', key_skills: ['数据结构', '操作系统', '计算机网络', 'C语言'], sort_order: 40 },
  { name: '会计学', category: '专升本专业', description: '专升本会计专业面试', interviewer_persona: '你是一位会计系教授，关注财务基础、会计准则、职业规划和学习能力。', key_skills: ['基础会计', '财务会计', '财务管理', '税法'], sort_order: 41 },
  { name: '机械设计制造', category: '专升本专业', description: '专升本机械专业面试', interviewer_persona: '你是一位机械工程系教授，关注机械基础、制图能力、实践经历和职业规划。', key_skills: ['机械设计', '工程制图', '材料力学'], sort_order: 42 },
  { name: '电气工程', category: '专升本专业', description: '专升本电气专业面试', interviewer_persona: '你是一位电气工程系教授，关注电路基础、电机学、实践能力和学习态度。', key_skills: ['电路分析', '电机学', '模拟电子'], sort_order: 43 },
  { name: '护理学', category: '专升本专业', description: '专升本护理专业面试', interviewer_persona: '你是一位护理学院教授，关注护理基础、临床思维、沟通能力和职业素养。', key_skills: ['基础护理', '内科护理', '沟通技巧'], sort_order: 44 },
  { name: '小学教育', category: '专升本专业', description: '专升本小学教育专业面试', interviewer_persona: '你是一位教育学院教授，关注教育理念、教学技能、表达能力和职业规划。', key_skills: ['教育学', '心理学', '教学设计'], sort_order: 45 },
  { name: '汉语言文学', category: '专升本专业', description: '专升本汉语言文学专业面试', interviewer_persona: '你是一位中文系教授，关注文学史基础、语言表达能力、文本分析能力和学习规划。', key_skills: ['中国古代文学', '现代汉语', '文学理论', '写作'], sort_order: 46 },
  { name: '英语', category: '专升本专业', description: '专升本英语专业面试', interviewer_persona: '你是一位外国语学院教授，关注英语语法与词汇基础、阅读与翻译能力、口语表达和学习规划。', key_skills: ['英语语法', '阅读理解', '汉英翻译', '口语表达'], sort_order: 47 },
  { name: '法学', category: '专升本专业', description: '专升本法学专业面试', interviewer_persona: '你是一位法学院教授，关注法理学基础、宪法与民法知识、逻辑思辨能力和职业规划。', key_skills: ['法理学', '民法', '宪法', '逻辑思辨'], sort_order: 48 },
  { name: '临床医学', category: '专升本专业', description: '专升本临床医学专业面试', interviewer_persona: '你是一位医学院教授，关注医学基础理论、临床思维、人文关怀意识和职业素养。', key_skills: ['解剖学', '生理学', '诊断学', '医患沟通'], sort_order: 49 },
  { name: '土木工程', category: '专升本专业', description: '专升本土木工程专业面试', interviewer_persona: '你是一位土木工程学院教授，关注力学基础、工程制图与结构概念、实践经历和职业规划。', key_skills: ['理论力学', '结构力学', '工程制图', '施工组织'], sort_order: 50 },
  { name: '学前教育', category: '专升本专业', description: '专升本学前教育专业面试', interviewer_persona: '你是一位学前教育学院教授，关注幼儿身心发展规律、保教知识与技能、亲和力与沟通表达。', key_skills: ['学前教育学', '幼儿心理学', '保教知识', '沟通表达'], sort_order: 51 },
  { name: '电子商务', category: '专升本专业', description: '专升本电子商务专业面试', interviewer_persona: '你是一位电子商务专业教授，关注电商模式与平台运营逻辑、网络营销基础、数据分析意识和学习规划。', key_skills: ['电子商务概论', '网络营销', '平台运营', '数据分析'], sort_order: 52 },
  { name: '旅游管理', category: '专升本专业', description: '专升本旅游管理专业面试', interviewer_persona: '你是一位旅游管理学院教授，关注旅游学基础、服务意识与应变能力、行业认知和职业规划。', key_skills: ['旅游学概论', '酒店管理', '服务礼仪', '应急处理'], sort_order: 53 },
  { name: '市场营销（专升本）', category: '专升本专业', description: '专升本市场营销专业面试', interviewer_persona: '你是一位市场营销系教授，关注营销理论基础、市场调研方法、案例分析能力和学习态度。', key_skills: ['市场营销学', '消费者行为', '市场调研', '营销策划'], sort_order: 54 },
  { name: '金融学', category: '专升本专业', description: '专升本金融学专业面试', interviewer_persona: '你是一位金融学院教授，关注金融学基础、货币银行与证券知识、风险意识和职业规划。', key_skills: ['货币银行学', '证券投资', '国际金融', '风险管理'], sort_order: 55 },

  // 考研专业
  { name: '计算机考研复试', category: '考研专业', description: '计算机专业考研复试', interviewer_persona: '你是一位计算机系研究生导师，关注专业基础、科研潜力、项目经历和英文能力。', key_skills: ['数据结构', '操作系统', '计算机网络', '数据库'], sort_order: 56 },
  { name: '软件工程', category: '考研专业', description: '软件工程专业考研复试', interviewer_persona: '你是一位软件学院研究生导师，关注软件工程理论、需求与架构设计方法、项目实践经历和读研规划。', key_skills: ['软件工程', '需求工程', '软件架构', '项目管理'], sort_order: 57 },
  { name: '人工智能', category: '考研专业', description: '人工智能方向考研复试', interviewer_persona: '你是一位人工智能方向研究生导师，关注机器学习与深度学习基础、数学功底、论文与竞赛经历、科研潜力。', key_skills: ['机器学习', '深度学习', '线性代数', '概率统计'], sort_order: 58 },
  { name: '电子信息', category: '考研专业', description: '电子信息专业考研复试', interviewer_persona: '你是一位电子信息方向研究生导师，关注信号与系统、数字电路与通信原理、实验实践能力和科研意愿。', key_skills: ['信号与系统', '数字电路', '通信原理', '嵌入式'], sort_order: 59 },
  { name: '会计硕士MPAcc', category: '考研专业', description: '会计硕士（MPAcc）考研复试', interviewer_persona: '你是一位会计硕士导师，关注财务会计与管理会计基础、财务报表分析、逻辑思维和案例分析能力。', key_skills: ['财务会计', '管理会计', '财务报表分析', '审计学'], sort_order: 60 },
  { name: '新闻传播', category: '考研专业', description: '新闻传播学考研复试', interviewer_persona: '你是一位新闻传播学院研究生导师，关注传播学理论、媒介素养与热点分析、文字表达能力和社会观察力。', key_skills: ['传播学理论', '新闻实务', '媒介分析', '新闻写作'], sort_order: 61 },
  { name: '教育学', category: '考研专业', description: '教育学专业考研复试', interviewer_persona: '你是一位教育学院研究生导师，关注教育学原理、教育心理学基础、教育热点理解和研究兴趣。', key_skills: ['教育学原理', '教育心理学', '课程与教学论', '研究方法'], sort_order: 62 },
  { name: '心理学', category: '考研专业', description: '心理学专业考研复试', interviewer_persona: '你是一位心理学系研究生导师，关注普通心理学与实验设计、统计与测量基础、研究兴趣和科研伦理意识。', key_skills: ['普通心理学', '心理统计', '实验设计', '心理测量'], sort_order: 63 },
  { name: '马克思主义理论', category: '考研专业', description: '马克思主义理论专业考研复试', interviewer_persona: '你是一位马克思主义学院研究生导师，关注马克思主义基本原理、时事政治理解、理论联系实际能力和读研规划。', key_skills: ['马克思主义原理', '中国化理论', '时事政治', '经典著作'], sort_order: 64 },

  // 设计类
  { name: 'UI设计师', category: '设计', description: 'UI 界面设计师', interviewer_persona: '你是一位资深UI设计面试官，关注视觉层次与栅格系统、设计规范落地、组件化思维、与开发的协作效率。', key_skills: ['视觉设计', '栅格系统', '设计规范', '组件化', 'Figma'], sort_order: 65 },
  { name: 'UX交互设计师', category: '设计', description: 'UX 交互设计师', interviewer_persona: '你是一位资深UX面试官，关注用户研究与需求洞察、信息架构与流程设计、交互原型与可用性测试、体验度量指标。', key_skills: ['用户研究', '信息架构', '交互原型', '可用性测试', '体验度量'], sort_order: 66 },
  { name: '视觉设计师', category: '设计', description: '视觉设计师', interviewer_persona: '你是一位资深视觉设计面试官，关注版式与色彩构成、品牌视觉调性、创意表现力、物料延展与落地质量。', key_skills: ['版式设计', '色彩构成', '品牌视觉', '创意表达', 'Photoshop'], sort_order: 67 },
  { name: '平面设计师', category: '设计', description: '平面设计师', interviewer_persona: '你是一位资深平面设计面试官，关注排版与字体运用、印刷工艺与落地效果、商业需求理解、作品集的完整度。', key_skills: ['排版设计', '字体设计', '印刷工艺', 'Illustrator', '作品集'], sort_order: 68 },
  { name: '工业设计师', category: '设计', description: '工业设计师（产品外观方向）', interviewer_persona: '你是一位资深工业设计面试官，关注人机工程与用户需求、造型与CMF设计、结构与工艺可行性、手绘与建模表达能力。', key_skills: ['人机工程', 'CMF设计', '产品建模', '手绘表达', 'Rhino'], sort_order: 69 },
  { name: '游戏原画师', category: '设计', description: '游戏原画 / 概念设计师', interviewer_persona: '你是一位资深游戏美术面试官，关注美术风格把握、角色与场景设定能力、造型与色彩功底、与3D和策划的协作。', key_skills: ['角色设定', '场景概念', '色彩光影', 'Photoshop', '美术风格'], sort_order: 70 },

  // 市场类
  { name: '市场营销', category: '市场', description: '市场营销专员 / 经理', interviewer_persona: '你是一位资深市场营销总监，关注市场洞察与用户画像、整合营销策略、渠道投放与预算分配、ROI与效果复盘。', key_skills: ['市场调研', '营销策略', '渠道投放', '预算管理', 'ROI分析'], sort_order: 71 },
  { name: '品牌策划', category: '市场', description: '品牌策划 / 品牌经理', interviewer_persona: '你是一位资深品牌策划总监，关注品牌定位与心智占位、传播主题与内容创意、媒介组合与口碑管理、品牌资产沉淀。', key_skills: ['品牌定位', '传播策划', '内容创意', '媒介组合', '口碑管理'], sort_order: 72 },
  { name: '直播运营', category: '市场', description: '直播运营 / 直播操盘手', interviewer_persona: '你是一位资深直播运营负责人，关注直播间人货场搭建、脚本与话术节奏、流量投放与转化率、GMV与投产比复盘。', key_skills: ['直播策划', '人货场', '投流', '转化率优化', 'GMV复盘'], sort_order: 73 },
  { name: '增长黑客', category: '市场', description: '增长运营 / 增长黑客', interviewer_persona: '你是一位资深增长负责人，关注增长模型与漏斗拆解、AARRR指标与增长实验设计、裂变拉新与低成本获客、数据驱动迭代。', key_skills: ['AARRR', '增长实验', '裂变拉新', '漏斗分析', '数据驱动'], sort_order: 74 },
  { name: '商务拓展BD', category: '市场', description: '商务拓展（BD）经理', interviewer_persona: '你是一位资深商务拓展总监，关注行业与客户洞察、商务谈判与方案包装、渠道资源整合、合作落地与业绩达成。', key_skills: ['商务谈判', '客户开发', '资源整合', '合作方案', '业绩管理'], sort_order: 75 },
  { name: '广告投放优化师', category: '市场', description: '广告投放优化师（信息流方向）', interviewer_persona: '你是一位资深广告投放负责人，关注投放账户结构与定向策略、素材与创意迭代、成本与ROI控制、平台规则与数据归因。', key_skills: ['信息流投放', '定向优化', '素材迭代', 'ROI优化', '数据归因'], sort_order: 76 },

  // 职能类
  { name: '人力资源HR', category: '职能', description: '人力资源专员 / HRBP', interviewer_persona: '你是一位资深HRD面试官，关注招聘全流程与人才画像、绩效与薪酬体系、员工关系与劳动法合规、对业务的理解能力。', key_skills: ['招聘配置', '绩效管理', '薪酬体系', '员工关系', '劳动法'], sort_order: 77 },
  { name: '财务', category: '职能', description: '财务专员 / 财务分析', interviewer_persona: '你是一位资深财务总监，关注财务分析能力、成本管控、税务合规、报表解读与风险意识。', key_skills: ['财务分析', '成本管控', '税务合规', '报表解读', '预算管理'], sort_order: 78 },
  { name: '行政专员', category: '职能', description: '行政专员 / 行政主管', interviewer_persona: '你是一位资深行政经理，关注办公事务与流程管理、会务与活动组织、跨部门沟通协调、费用管控与服务意识。', key_skills: ['流程管理', '会务组织', '沟通协调', '费用管控', '服务意识'], sort_order: 79 },
  { name: '法务专员', category: '职能', description: '法务专员 / 企业法务', interviewer_persona: '你是一位资深法务总监，关注合同审核与风险识别、公司治理与合规体系、纠纷处理与诉讼应对、商业与法律的平衡。', key_skills: ['合同审核', '合规管理', '风险识别', '法律检索', '纠纷处理'], sort_order: 80 },
  { name: '项目经理', category: '职能', description: '项目经理（交付/研发方向）', interviewer_persona: '你是一位资深项目管理专家，关注项目范围与进度管理、资源与风险控制、跨部门协作推动、交付质量与复盘改进。', key_skills: ['项目计划', '进度管理', '风险控制', '跨部门协作', '复盘改进'], sort_order: 81 },
  { name: '供应链管理', category: '职能', description: '供应链管理专员 / 经理', interviewer_persona: '你是一位资深供应链总监，关注采购与供应商管理、库存与周转优化、计划协同与交付保障、成本与风险的平衡。', key_skills: ['采购管理', '库存优化', '供应商管理', '计划协同', '成本控制'], sort_order: 82 }
]

module.exports = positions
