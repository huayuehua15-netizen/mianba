/**
 * 岗位高频题库种子数据（开发文档 §2.4.2）
 *
 * 组织方式：
 *   COMMON_JOB       —— 求职类岗位通用题（自我介绍 / HR问题 / 反问）
 *   COMMON_ACADEMIC  —— 升学类专业通用题（专升本、考研复试）
 *   SPECIFIC         —— 各岗位专属题（专业知识 / 项目经历 / 情景题）
 *
 * 最终每个岗位可用题量 = 通用题 + 专属题，均不少于 20 道。
 *
 * question_type 取值：自我介绍 | 项目经历 | 专业知识 | 情景题 | HR问题 | 反问
 * difficulty 取值：easy | medium | hard
 * frequency：1-5，数字越大表示出现频率越高
 */

// ===================== 通用题：求职类 =====================
const COMMON_JOB = [
  { question: '请用两三分钟做一下自我介绍，重点讲讲和这个岗位相关的经历。', question_type: '自我介绍', difficulty: 'easy', frequency: 5, tags: ['开场'] },
  { question: '你身上有哪三个特质，让你觉得自己适合这个岗位？请各举一个例子。', question_type: '自我介绍', difficulty: 'medium', frequency: 4, tags: ['自我认知'] },
  { question: '为什么选择我们公司？你对我们的业务了解多少？', question_type: 'HR问题', difficulty: 'medium', frequency: 5, tags: ['求职动机'] },
  { question: '你的职业规划是什么？未来三年想达到什么水平？', question_type: 'HR问题', difficulty: 'medium', frequency: 5, tags: ['职业规划'] },
  { question: '说说你最大的优点和最需要改进的地方，改进方面你目前做了什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 5, tags: ['自我认知'] },
  { question: '讲一次你失败或做错的经历，你从中学到了什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['抗压', '复盘'] },
  { question: '如果同时有多项任务都很紧急，你会怎么安排优先级？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['时间管理'] },
  { question: '你如何看待加班？如果项目上线前需要连续加班你怎么应对？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['价值观'] },
  { question: '和同事或上级意见不一致时，你通常怎么处理？请举一个真实例子。', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['沟通协作'] },
  { question: '你还有什么想问我的吗？', question_type: '反问', difficulty: 'easy', frequency: 5, tags: ['收尾'] },
  { question: '如果你入职，希望团队在前三个月给你什么支持？', question_type: '反问', difficulty: 'easy', frequency: 3, tags: ['收尾'] }
]

// ===================== 通用题：升学类 =====================
const COMMON_ACADEMIC = [
  { question: '请先做一下自我介绍，包括你的学习经历和为什么报考这个专业。', question_type: '自我介绍', difficulty: 'easy', frequency: 5, tags: ['开场'] },
  { question: '你在专科（本科）阶段最满意的一门课程是什么？为什么？', question_type: '自我介绍', difficulty: 'easy', frequency: 4, tags: ['学习经历'] },
  { question: '为什么选择继续升学而不是直接就业？', question_type: 'HR问题', difficulty: 'medium', frequency: 5, tags: ['升学动机'] },
  { question: '如果被录取，你的学习计划是什么？打算重点补哪些基础？', question_type: 'HR问题', difficulty: 'medium', frequency: 5, tags: ['学习规划'] },
  { question: '你觉得自己目前最薄弱的知识点是什么？打算怎么弥补？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['自我认知'] },
  { question: '说说你在学习中遇到的最大困难，你是怎么克服的？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['抗压'] },
  { question: '如果这次没有被录取，你有什么打算？', question_type: 'HR问题', difficulty: 'medium', frequency: 3, tags: ['规划'] },
  { question: '你参加过哪些实践、竞赛或社会活动？收获是什么？', question_type: '项目经历', difficulty: 'easy', frequency: 4, tags: ['实践经历'] },
  { question: '在小组作业中你通常承担什么角色？举例说明你的贡献。', question_type: '情景题', difficulty: 'medium', frequency: 3, tags: ['团队协作'] },
  { question: '你还有什么想向老师了解的吗？', question_type: '反问', difficulty: 'easy', frequency: 5, tags: ['收尾'] },
  { question: '你对本专业未来的发展方向有什么了解？', question_type: '反问', difficulty: 'medium', frequency: 3, tags: ['收尾'] }
]

// ===================== 各岗位专属题 =====================
const SPECIFIC = {
  'Java开发': [
    { question: '请说明 HashMap 的底层实现，JDK 8 相比 JDK 7 做了哪些优化？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['集合'] },
    { question: 'ConcurrentHashMap 是如何保证线程安全的？JDK 8 为什么放弃分段锁？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['并发'] },
    { question: '讲讲 JVM 的内存结构，以及一次完整的对象创建过程。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['JVM'] },
    { question: 'CMS 和 G1 垃圾回收器的区别是什么？各适合什么场景？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['JVM'] },
    { question: 'synchronized 和 ReentrantLock 有什么区别？分别在什么情况下使用？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['并发'] },
    { question: '线程池的核心参数有哪些？如果任务队列满了会发生什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['并发'] },
    { question: 'Spring 的 IOC 和 AOP 分别解决什么问题？AOP 的实现原理是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Spring'] },
    { question: 'Spring 事务在什么情况下会失效？请至少说出三种。', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['Spring'] },
    { question: 'MySQL 索引为什么用 B+ 树？什么情况下索引会失效？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['MySQL'] },
    { question: '请解释 MySQL 的四种隔离级别，以及 MVCC 是如何工作的。', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['MySQL'] },
    { question: 'Redis 有哪些数据结构？分别适用于什么业务场景？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Redis'] },
    { question: '缓存穿透、击穿、雪崩分别是什么？你会怎么解决？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Redis'] },
    { question: '如何设计一个分布式锁？Redis 实现方案有哪些坑？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['分布式'] },
    { question: '介绍一个你主导的项目，说明技术选型理由和你解决的最难的问题。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你的项目中 QPS 大概是多少？做过哪些性能优化，效果如何量化？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '性能'] },
    { question: '线上接口突然响应变慢，你的排查思路是什么？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['排障'] },
    { question: '生产环境出现 CPU 飙高到 100%，你会怎么定位？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['排障'] },
    { question: '如果需要你做一个秒杀系统，你会怎么设计防止超卖？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['系统设计'] },
    { question: '你平时通过什么渠道学习新技术？最近学了什么？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['学习能力'] }
  ],

  '前端开发': [
    { question: '说说 JavaScript 的事件循环机制，宏任务和微任务的执行顺序是怎样的？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['JS基础'] },
    { question: '闭包是什么？举一个实际项目中用到闭包的例子。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['JS基础'] },
    { question: '请解释原型链，以及 instanceof 的实现原理。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['JS基础'] },
    { question: 'Promise、async/await 的区别是什么？如何实现一个并发限制的请求池？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['异步'] },
    { question: 'Vue3 的响应式原理和 Vue2 有什么区别？为什么改用 Proxy？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Vue'] },
    { question: 'Vue 的 diff 算法做了哪些优化？key 的作用是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Vue'] },
    { question: 'React Hooks 的使用规则是什么？为什么不能在条件语句里调用？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['React'] },
    { question: '浏览器从输入 URL 到页面渲染完成经历了哪些过程？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['浏览器'] },
    { question: '重排和重绘有什么区别？如何减少重排？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['性能'] },
    { question: '如何实现垂直居中？请说出至少三种方案及其适用场景。', question_type: '专业知识', difficulty: 'easy', frequency: 4, tags: ['CSS'] },
    { question: '什么是跨域？有哪些解决方案，各自的优缺点是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['网络'] },
    { question: '请说明浏览器的缓存策略，强缓存和协商缓存分别怎么配置？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['网络'] },
    { question: 'Webpack 和 Vite 的构建原理有什么本质区别？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['工程化'] },
    { question: '介绍一个你负责的前端项目，你在里面做了哪些技术决策？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你做过哪些首屏性能优化？优化前后的指标是多少？', question_type: '项目经历', difficulty: 'hard', frequency: 5, tags: ['项目', '性能'] },
    { question: '页面在低端安卓机上卡顿，你会怎么定位和优化？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['排障'] },
    { question: '如果要做一个支持一万条数据的长列表，你会怎么实现？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['系统设计'] },
    { question: '产品临上线前提出改需求，你会怎么处理？', question_type: '情景题', difficulty: 'medium', frequency: 3, tags: ['协作'] },
    { question: '你如何保证自己写的组件可复用、易维护？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['工程化'] }
  ],

  'Python开发': [
    { question: 'Python 的 GIL 是什么？它对多线程有什么影响，怎么绕开？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Python基础'] },
    { question: '列表和元组、字典和集合的底层实现有什么区别？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Python基础'] },
    { question: '装饰器的原理是什么？请手写一个带参数的装饰器。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Python基础'] },
    { question: '生成器和迭代器有什么区别？yield 的执行流程是怎样的？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Python基础'] },
    { question: 'Python 的内存管理机制是怎样的？循环引用怎么处理？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['Python基础'] },
    { question: 'asyncio 的协程调度原理是什么？和多线程相比优势在哪？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['异步'] },
    { question: 'Django 的 ORM 会产生 N+1 查询问题吗？怎么优化？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Django'] },
    { question: 'Django 中间件的执行顺序是怎样的？你写过什么自定义中间件？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['Django'] },
    { question: 'Flask 的上下文机制是怎么工作的？为什么需要应用上下文？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['Flask'] },
    { question: '如何用 Pandas 处理一个千万行的 CSV？内存不够怎么办？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['数据处理'] },
    { question: '写爬虫时遇到反爬（验证码、IP 封禁）你会怎么应对？注意哪些合规边界？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['爬虫'] },
    { question: 'Celery 的工作原理是什么？任务失败怎么重试和补偿？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['异步任务'] },
    { question: '你怎么给 Python 项目写单元测试？覆盖率大概多少？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['测试'] },
    { question: '介绍一个你用 Python 完成的项目，说明它解决了什么实际问题。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你的脚本从跑一小时优化到几分钟，具体做了哪些事？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '性能'] },
    { question: '定时任务突然不执行了，你的排查步骤是什么？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['排障'] },
    { question: '需要在一天内交付一个数据清洗需求，但数据源格式很乱，你怎么做？', question_type: '情景题', difficulty: 'medium', frequency: 3, tags: ['执行力'] },
    { question: '如果让你设计一个支持每天亿级日志的采集系统，你的思路是什么？', question_type: '情景题', difficulty: 'hard', frequency: 3, tags: ['系统设计'] },
    { question: '你怎么保证 Python 代码的可读性和团队风格一致？', question_type: '专业知识', difficulty: 'easy', frequency: 3, tags: ['工程化'] }
  ],

  '测试工程师': [
    { question: '请说明一个完整的测试流程，从需求评审到上线你要做什么？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['流程'] },
    { question: '常见的测试用例设计方法有哪些？请用等价类和边界值设计一个登录框的用例。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['用例设计'] },
    { question: '什么是缺陷的生命周期？开发说"不是 bug"你怎么处理？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['缺陷管理'] },
    { question: '如何判定一个缺陷的严重程度和优先级？两者有什么区别？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['缺陷管理'] },
    { question: '冒烟测试、回归测试、验收测试的区别和执行时机是什么？', question_type: '专业知识', difficulty: 'easy', frequency: 4, tags: ['流程'] },
    { question: '你用过哪些接口测试工具？如何做接口的自动化断言？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['接口测试'] },
    { question: 'Selenium 中显式等待和隐式等待有什么区别？元素定位不稳定怎么解决？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['自动化'] },
    { question: 'PO 设计模式在 UI 自动化中解决了什么问题？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['自动化'] },
    { question: '性能测试中，并发数、TPS、响应时间之间是什么关系？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['性能测试'] },
    { question: '用 JMeter 做压测时，怎么判断系统的性能瓶颈在哪一层？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['性能测试'] },
    { question: '如何测试一个电商的优惠券功能？请列出你的用例维度。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['用例设计'] },
    { question: '你怎么做数据库层面的测试？SQL 你会写到什么程度？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['数据库'] },
    { question: '介绍一个你搭建或维护的自动化测试项目，覆盖率和收益如何？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你发现过的最有价值的一个线上隐患是什么？怎么发现的？', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['项目'] },
    { question: '版本明天上线，但还有 3 个未修复的中等缺陷，你会怎么表态？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['质量把关'] },
    { question: '测试时间被压缩一半，你如何保证核心质量？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['取舍'] },
    { question: '线上出现了一个测试环境未复现的问题，你怎么定位？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['排障'] },
    { question: '你如何看待测试工程师的职业发展？想往哪个方向走？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['规划'] },
    { question: '你会写代码吗？平时用什么语言做自动化？', question_type: '专业知识', difficulty: 'easy', frequency: 4, tags: ['技能'] }
  ],

  '数据分析': [
    { question: '请写一条 SQL：求每个部门薪资排名前三的员工。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['SQL'] },
    { question: 'SQL 中 window function 有哪些常用场景？row_number 和 rank 的区别？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['SQL'] },
    { question: 'left join 和 inner join 在数据量大时性能差异来自哪里？怎么优化？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['SQL'] },
    { question: '什么是 P 值？显著性水平 0.05 的实际含义是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['统计'] },
    { question: '如何设计一个 AB 实验？样本量怎么估算，怎么判断实验有效？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['实验设计'] },
    { question: '辛普森悖论是什么？在业务分析中会带来什么风险？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['统计'] },
    { question: '数据出现缺失值和异常值时，你的处理原则是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['数据清洗'] },
    { question: '什么是数据仓库的分层（ODS/DWD/DWS/ADS）？为什么要分层？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['数仓'] },
    { question: '如何搭建一套电商的核心指标体系？请给出你的框架。', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['指标体系'] },
    { question: '留存率、复购率、LTV 分别怎么定义和计算？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['业务指标'] },
    { question: '什么是 RFM 模型？你会怎么用它做用户分层？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['用户分析'] },
    { question: '做数据可视化时，你如何选择图表类型？有什么原则？', question_type: '专业知识', difficulty: 'easy', frequency: 3, tags: ['可视化'] },
    { question: '介绍一个你做过的分析项目，最终推动了什么业务决策？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你的分析结论有没有被业务方推翻过？后来怎么处理的？', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['项目'] },
    { question: '某个核心指标昨天突然下跌 20%，你的分析思路是什么？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['归因分析'] },
    { question: '业务方要一个"看看数据"的需求，需求很模糊，你怎么推进？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['沟通'] },
    { question: '如果两个数据源的同一指标口径不一致，你会怎么处理？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['数据治理'] },
    { question: '你平时用 Python 还是 SQL 更多？各用在什么环节？', question_type: '专业知识', difficulty: 'easy', frequency: 3, tags: ['技能'] },
    { question: '你怎么理解"数据分析师要懂业务"这句话？', question_type: 'HR问题', difficulty: 'medium', frequency: 3, tags: ['业务理解'] }
  ],

  '产品经理': [
    { question: '请介绍一个你最满意的产品设计，讲清楚问题、方案和结果。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你如何做需求优先级排序？用过哪些模型？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['需求管理'] },
    { question: '如何判断一个需求是真需求还是伪需求？举一个你砍掉的需求。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['需求分析'] },
    { question: '你会怎么做用户调研？定性和定量方法各在什么阶段用？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['用户研究'] },
    { question: '一份好的 PRD 应该包含哪些内容？你会怎么写异常流程？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['文档'] },
    { question: '什么是 MVP？你怎么定义一个功能的最小可用范围？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['方法论'] },
    { question: '如何为一个新功能设计数据指标，判断它上线后是否成功？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['数据驱动'] },
    { question: '你怎么看待 AARRR 模型？在你的产品里怎么落地？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['增长'] },
    { question: '请设计一个面向大学生的记账工具，说清核心场景和差异化。', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['产品设计'] },
    { question: '你如何评估一个功能的开发投入产出比（ROI）？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['决策'] },
    { question: '竞品做了一个我们没有的功能，老板要求马上跟进，你怎么应对？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['竞品'] },
    { question: '开发说方案做不了或工期不够，你会怎么推进？', question_type: '情景题', difficulty: 'medium', frequency: 5, tags: ['协作'] },
    { question: '功能上线后数据不升反降，你的下一步动作是什么？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['复盘'] },
    { question: '两个部门对同一个功能诉求冲突，你怎么决策并说服双方？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['协作'] },
    { question: '你怎么理解产品经理和项目经理的区别？', question_type: '专业知识', difficulty: 'easy', frequency: 3, tags: ['认知'] },
    { question: '你平时用什么方式了解行业动态？最近有什么产品让你印象深刻？', question_type: 'HR问题', difficulty: 'easy', frequency: 4, tags: ['行业敏感度'] },
    { question: '如果让你负责一条从 0 到 1 的业务线，你的前三件事是什么？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['规划'] },
    { question: '你怎么衡量自己作为产品经理的核心竞争力？', question_type: 'HR问题', difficulty: 'medium', frequency: 3, tags: ['自我认知'] },
    { question: '讲一次你被用户反馈打动或者改变判断的经历。', question_type: '项目经历', difficulty: 'medium', frequency: 3, tags: ['用户思维'] }
  ],

  '新媒体运营': [
    { question: '你运营过哪些平台？粉丝量和最好的一条内容数据是多少？', question_type: '项目经历', difficulty: 'easy', frequency: 5, tags: ['项目'] },
    { question: '一条爆款内容通常具备哪些要素？请拆解一个你分析过的案例。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['内容策划'] },
    { question: '小红书、抖音、公众号的内容逻辑差异在哪？同一素材怎么改编？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['平台规则'] },
    { question: '你怎么做选题？有没有一套可复用的选题库方法？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['内容策划'] },
    { question: '标题怎么写才能提高点击率？请给同一内容写三个不同角度的标题。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['文案'] },
    { question: '抖音的推荐机制大致是怎样的？完播率和互动率哪个更关键？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['平台规则'] },
    { question: '你会看哪些数据指标来判断一条内容是否成功？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['数据分析'] },
    { question: '如何策划一场涨粉活动？预算 5000 元你怎么分配？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['活动策划'] },
    { question: '私域和公域的运营逻辑有什么不同？怎么做导流？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['增长'] },
    { question: '你如何做竞品账号分析？会关注哪些维度？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['竞品'] },
    { question: '账号数据连续两周下滑，你会从哪几个方向排查？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['归因'] },
    { question: '内容被平台限流了，你会怎么处理和复盘？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['平台规则'] },
    { question: '评论区出现负面舆情，你的处理流程是什么？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['舆情'] },
    { question: '老板要求一个月涨粉一万，但预算很少，你怎么做？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['执行力'] },
    { question: '和内容创作者（KOL）合作时，你怎么谈条件和控稿？', question_type: '情景题', difficulty: 'medium', frequency: 3, tags: ['合作'] },
    { question: '你怎么保持内容的持续产出？灵感枯竭时怎么办？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['创作'] },
    { question: '你最近关注的内容趋势是什么？为什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['行业敏感度'] },
    { question: '你会用哪些工具做剪辑、排版和数据统计？', question_type: '专业知识', difficulty: 'easy', frequency: 3, tags: ['工具'] },
    { question: '如何写一条既符合平台规则又有转化的软广？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['文案'] }
  ],

  '用户运营': [
    { question: '请说明用户生命周期的几个阶段，每个阶段的运营重点是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['生命周期'] },
    { question: '你会怎么做用户分层？说说你用过的分层维度。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['用户分层'] },
    { question: 'RFM 模型怎么落地到实际的运营动作上？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['用户分层'] },
    { question: '如何提升新用户的次日留存？请给出至少三个具体手段。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['留存'] },
    { question: '什么是用户流失预警？你会用什么信号判断用户即将流失？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['流失'] },
    { question: '做召回活动时，短信、Push、私信各自的适用场景和转化差异？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['召回'] },
    { question: '如何设计一个用户成长体系（等级/积分/权益）？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['成长体系'] },
    { question: '社群从 0 到 500 人你会怎么搭建和维护活跃度？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['社群'] },
    { question: '你怎么衡量一场运营活动的效果？会看哪些指标？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['活动'] },
    { question: '如何做用户访谈？一次有效访谈应该问哪些问题？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['用户研究'] },
    { question: '介绍一个你负责的运营项目，核心指标提升了多少？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你做过效果最差的一次活动是什么？复盘出什么问题？', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['复盘'] },
    { question: '活动上线后参与率远低于预期，你当天会做什么？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['应变'] },
    { question: '社群里有人持续刷屏和拉人做广告，你怎么处理？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['社群'] },
    { question: '核心用户在群里公开抱怨产品，你会怎么回应？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['舆情'] },
    { question: '预算被砍一半但 KPI 不变，你怎么调整方案？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['取舍'] },
    { question: '你怎么和产品、市场部门协同推动一个需求落地？', question_type: '情景题', difficulty: 'medium', frequency: 3, tags: ['协作'] },
    { question: '你怎么理解"运营是花钱的还是赚钱的"？', question_type: 'HR问题', difficulty: 'medium', frequency: 3, tags: ['认知'] },
    { question: '你平时用什么工具做用户数据分析和自动化触达？', question_type: '专业知识', difficulty: 'easy', frequency: 3, tags: ['工具'] }
  ],

  '计算机科学与技术': [
    { question: '请说明数组和链表的区别，各自适合什么场景？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['数据结构'] },
    { question: '栈和队列的区别是什么？举一个实际应用例子。', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['数据结构'] },
    { question: '常见的排序算法有哪些？快速排序的时间复杂度和思想是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['算法'] },
    { question: '什么是二叉查找树？它的查找效率在什么情况下会退化？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['数据结构'] },
    { question: '进程和线程有什么区别？为什么线程切换开销更小？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['操作系统'] },
    { question: '什么是死锁？产生死锁的四个必要条件是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['操作系统'] },
    { question: '请说明 TCP 三次握手的过程，为什么不能是两次？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['计算机网络'] },
    { question: 'TCP 和 UDP 的区别是什么？分别用在什么场景？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['计算机网络'] },
    { question: 'OSI 七层模型和 TCP/IP 四层模型的对应关系是怎样的？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['计算机网络'] },
    { question: 'C 语言中指针和数组有什么关系？什么是野指针？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['C语言'] },
    { question: '面向对象的三大特性是什么？请各举一个例子说明。', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['编程基础'] },
    { question: '数据库的三大范式分别是什么？为什么有时要反范式设计？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['数据库'] },
    { question: '什么是数据库事务的 ACID 特性？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['数据库'] },
    { question: '你写过的最复杂的一个程序是什么？大概多少行代码，实现了什么？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['实践'] },
    { question: '你参加过程序设计竞赛或做过课程设计吗？说说你负责的部分。', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['实践'] },
    { question: '如果给你一个不熟悉的编程语言，你会怎么在一周内上手？', question_type: '情景题', difficulty: 'medium', frequency: 3, tags: ['学习能力'] },
    { question: '你对人工智能这个方向怎么看？想深入哪个领域？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['方向'] },
    { question: '本科阶段你打算做哪方面的毕业设计？', question_type: 'HR问题', difficulty: 'medium', frequency: 3, tags: ['规划'] }
  ],

  '会计学': [
    { question: '请说明会计的六大要素以及它们之间的关系。', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['基础会计'] },
    { question: '会计的基本假设有哪些？权责发生制的含义是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['基础会计'] },
    { question: '资产负债表、利润表、现金流量表分别反映什么信息？三者如何衔接？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['财务报表'] },
    { question: '什么是借贷记账法？请说明"有借必有贷、借贷必相等"的含义。', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['基础会计'] },
    { question: '固定资产的折旧方法有哪些？加速折旧对利润有什么影响？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['财务会计'] },
    { question: '存货的计价方法有哪几种？物价上涨时选择哪种方法利润更高？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['财务会计'] },
    { question: '什么是收入确认的五步法？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['会计准则'] },
    { question: '会计和财务管理有什么区别？', question_type: '专业知识', difficulty: 'easy', frequency: 4, tags: ['认知'] },
    { question: '增值税和企业所得税的计税基础有什么不同？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['税法'] },
    { question: '什么是净现值（NPV）和内部收益率（IRR）？投资决策中怎么用？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['财务管理'] },
    { question: '如何通过财务报表判断一家企业的偿债能力？会看哪些指标？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['财务分析'] },
    { question: '什么是内部控制？它对防范财务风险有什么作用？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['内控'] },
    { question: '如果发现账实不符，你会按什么步骤查找原因？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['实务'] },
    { question: '如果领导要求你做一笔不合规的账务处理，你会怎么做？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['职业道德'] },
    { question: '你有没有实习或做账的经历？具体做了哪些工作？', question_type: '项目经历', difficulty: 'easy', frequency: 5, tags: ['实践'] },
    { question: '你考过或打算考什么会计类证书？备考进度如何？', question_type: 'HR问题', difficulty: 'easy', frequency: 4, tags: ['规划'] },
    { question: '你怎么看待人工智能和财务机器人对会计行业的影响？', question_type: 'HR问题', difficulty: 'medium', frequency: 3, tags: ['行业认知'] },
    { question: '你觉得一名好会计最重要的素质是什么？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['职业素养'] }
  ],

  '机械设计制造': [
    { question: '请说明四大力学中材料力学研究的核心问题是什么。', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['材料力学'] },
    { question: '什么是应力和应变？它们之间的关系用什么定律描述？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['材料力学'] },
    { question: '常用的机械传动方式有哪些？齿轮传动和带传动各有什么优缺点？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['机械设计'] },
    { question: '什么是配合公差？基孔制和基轴制的区别是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['公差'] },
    { question: '三视图的投影规律是什么？请说明"长对正、高平齐、宽相等"。', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['工程制图'] },
    { question: '螺纹连接为什么需要防松？常用的防松方法有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['机械设计'] },
    { question: '轴承分为哪几类？滚动轴承和滑动轴承的选用依据是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['机械设计'] },
    { question: '常见的金属材料热处理工艺有哪些？淬火和回火的目的分别是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['材料'] },
    { question: '车、铣、刨、磨四种加工方式各适合什么场景？', question_type: '专业知识', difficulty: 'easy', frequency: 4, tags: ['制造工艺'] },
    { question: '什么是数控加工？G 代码大致包含哪些指令类型？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['数控'] },
    { question: '液压系统由哪几部分组成？为什么需要溢流阀？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['液压'] },
    { question: '你会用哪些三维建模软件？做过什么模型？', question_type: '专业知识', difficulty: 'easy', frequency: 4, tags: ['软件'] },
    { question: '设计一个零件时你会怎么考虑加工可行性和成本？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['设计思维'] },
    { question: '如果一批零件出现批量尺寸超差，你会怎么排查原因？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['质量'] },
    { question: '你参加过金工实习或机械竞赛吗？具体负责什么？', question_type: '项目经历', difficulty: 'easy', frequency: 5, tags: ['实践'] },
    { question: '你对智能制造、工业机器人这些方向有什么了解？', question_type: 'HR问题', difficulty: 'medium', frequency: 3, tags: ['行业认知'] },
    { question: '本科阶段你想深入哪个方向：设计、工艺还是控制？为什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['规划'] },
    { question: '你觉得机械工程师最重要的能力是什么？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['职业素养'] }
  ],

  '电气工程': [
    { question: '请说明基尔霍夫电流定律和电压定律的内容。', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['电路分析'] },
    { question: '什么是叠加定理？使用时有什么限制条件？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['电路分析'] },
    { question: '正弦交流电路中，有功功率、无功功率和视在功率的关系是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['电路分析'] },
    { question: '为什么要提高功率因数？常用什么方法补偿？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['电力'] },
    { question: '三相电路的星形和三角形接法有什么区别？线电压和相电压的关系？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['电路分析'] },
    { question: '变压器的工作原理是什么？为什么不能变换直流电？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['电机学'] },
    { question: '异步电动机为什么不能直接全压启动大功率负载？有哪些启动方式？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['电机学'] },
    { question: '二极管和三极管的基本工作特性是什么？三极管的三种工作状态？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['模拟电子'] },
    { question: '什么是运算放大器的"虚短"和"虚断"？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['模拟电子'] },
    { question: '整流电路有哪几种？单相桥式整流的输出电压平均值怎么计算？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['电力电子'] },
    { question: 'PLC 的工作原理是什么？和继电器控制相比有什么优势？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['自动化'] },
    { question: '什么是继电保护？它需要满足哪四个基本要求？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['电力系统'] },
    { question: '电气安全中，接地和接零的作用有什么不同？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['安全'] },
    { question: '如果一台电机运行时温度异常升高，你会怎么排查？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['排障'] },
    { question: '你做过电子设计或电路实验吗？具体做了什么？', question_type: '项目经历', difficulty: 'easy', frequency: 5, tags: ['实践'] },
    { question: '你对新能源、电力电子这些方向有什么了解和兴趣？', question_type: 'HR问题', difficulty: 'medium', frequency: 3, tags: ['行业认知'] },
    { question: '本科阶段你想重点学哪几门课？为什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['规划'] },
    { question: '你觉得电气工程师最需要具备什么素质？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['职业素养'] }
  ],

  '护理学': [
    { question: '请说明护理程序的五个步骤。', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['基础护理'] },
    { question: '成人的正常体温、脉搏、呼吸、血压范围分别是多少？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['基础护理'] },
    { question: '无菌技术操作的基本原则有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['基础护理'] },
    { question: '静脉输液时发生空气栓塞，你会立即怎么处理？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['急救'] },
    { question: '静脉输液常见并发症有哪些？如何预防液体渗漏？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['基础护理'] },
    { question: '压力性损伤分为几期？如何预防？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['基础护理'] },
    { question: '心肺复苏的操作要点是什么？按压深度和频率各是多少？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['急救'] },
    { question: '给药时的"三查八对"具体指什么？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['给药'] },
    { question: '什么是医院感染？手卫生的五个时刻是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['院感'] },
    { question: '糖尿病患者的饮食护理和健康宣教要点有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['内科护理'] },
    { question: '高血压患者的用药护理需要注意什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['内科护理'] },
    { question: '如何为卧床患者做基础护理，预防并发症？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['基础护理'] },
    { question: '患者及家属对治疗方案不满意并情绪激动，你会怎么沟通？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['沟通'] },
    { question: '如果你在操作中发现自己出了差错，你会怎么处理？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['职业道德'] },
    { question: '夜班时同时有多个患者呼叫，你怎么判断处理顺序？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['应变'] },
    { question: '你有临床实习经历吗？印象最深的一个病例是什么？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['实践'] },
    { question: '你为什么选择护理专业？你觉得自己适合吗？', question_type: 'HR问题', difficulty: 'easy', frequency: 5, tags: ['动机'] },
    { question: '护理工作强度大、情绪压力高，你怎么调节自己？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['抗压'] }
  ],

  '小学教育': [
    { question: '你认为一名好老师最重要的三个特质是什么？', question_type: 'HR问题', difficulty: 'easy', frequency: 5, tags: ['教育理念'] },
    { question: '请说明教育学中"因材施教"的含义，如何在课堂上落地？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['教育学'] },
    { question: '皮亚杰的认知发展阶段理论包括哪几个阶段？小学生处于哪个阶段？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['心理学'] },
    { question: '什么是最近发展区？对教学设计有什么启示？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['心理学'] },
    { question: '请说明一节完整的课应该包含哪些环节。', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['教学设计'] },
    { question: '如何设计教学目标？三维目标分别指什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['教学设计'] },
    { question: '常见的教学方法有哪些？讲授法和探究法各适合什么内容？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['教学方法'] },
    { question: '如何评价一节课的好坏？你会关注哪些方面？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['教学评价'] },
    { question: '小学生注意力容易分散，你有哪些吸引注意力的方法？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['课堂管理'] },
    { question: '什么是德育？小学阶段德育的主要途径有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['德育'] },
    { question: '如何和家长有效沟通？家长不配合怎么办？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['家校沟通'] },
    { question: '你怎么看待"双减"政策对小学教育的影响？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['政策'] },
    { question: '课堂上有学生故意捣乱影响秩序，你会怎么处理？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['课堂管理'] },
    { question: '两个学生打架，一方家长要求严惩另一方，你怎么处理？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['应变'] },
    { question: '一个学生成绩突然下滑且情绪低落，你会怎么介入？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['学生工作'] },
    { question: '你有过实习、支教或家教经历吗？收获了什么？', question_type: '项目经历', difficulty: 'easy', frequency: 5, tags: ['实践'] },
    { question: '请用三分钟试讲一个你熟悉的知识点。', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['试讲'] },
    { question: '你未来想成为什么样的老师？打算怎么提升自己？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['规划'] }
  ],

  '计算机考研复试': [
    { question: '请介绍你的本科毕业设计，你在其中承担的具体工作是什么？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['科研潜力'] },
    { question: '你读过哪些与目标方向相关的论文？讲讲其中一篇的核心思想。', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['科研潜力'] },
    { question: '请用英文简单介绍一下你自己和你的研究兴趣。', question_type: '自我介绍', difficulty: 'hard', frequency: 5, tags: ['英语'] },
    { question: '请说明红黑树和 AVL 树的区别，各自的适用场景。', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['数据结构'] },
    { question: '动态规划和贪心算法的本质区别是什么？请各举一例。', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['算法'] },
    { question: '请说明图的最短路径算法，Dijkstra 和 Floyd 的复杂度差异。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['算法'] },
    { question: '虚拟内存的作用是什么？页面置换算法有哪些？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['操作系统'] },
    { question: '进程间通信有哪几种方式？各自的优缺点是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['操作系统'] },
    { question: '什么是银行家算法？它解决什么问题？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['操作系统'] },
    { question: 'HTTP 和 HTTPS 的区别是什么？TLS 握手过程大致是怎样的？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['计算机网络'] },
    { question: 'TCP 如何实现可靠传输？拥塞控制有哪几个阶段？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['计算机网络'] },
    { question: '数据库索引的种类有哪些？聚簇索引和非聚簇索引有什么区别？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['数据库'] },
    { question: '什么是数据库的范式与反范式？实际设计中怎么权衡？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['数据库'] },
    { question: '编译原理中，词法分析和语法分析各做什么？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['编译原理'] },
    { question: '你希望跟哪位导师、做哪个方向？为什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 5, tags: ['方向'] },
    { question: '研究生三年你打算怎么规划？希望产出什么成果？', question_type: 'HR问题', difficulty: 'medium', frequency: 5, tags: ['规划'] },
    { question: '如果科研遇到长期没有进展，你会怎么调整？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['抗压'] },
    { question: '你怎么看待读研和直接工作的差异？为什么选择读研？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['动机'] }
  ]
}

// 升学类专业（使用学术通用题）
const ACADEMIC_POSITIONS = new Set([
  '计算机科学与技术', '会计学', '机械设计制造', '电气工程', '护理学', '小学教育', '计算机考研复试'
])

/**
 * 按岗位名构建完整题库
 * @param {string} positionName
 * @returns {Array} 题目数组（不含 position_id，由 runSeed 补全）
 */
const buildQuestionsForPosition = (positionName) => {
  const common = ACADEMIC_POSITIONS.has(positionName) ? COMMON_ACADEMIC : COMMON_JOB
  const specific = SPECIFIC[positionName] || []
  // 去掉可能存在的无效字段，保证与 Mongoose Schema 对齐
  return [...common, ...specific].map(q => ({
    question: q.question,
    question_type: q.question_type,
    difficulty: q.difficulty || 'medium',
    reference_answer: q.reference_answer || '',
    frequency: q.frequency || 3,
    tags: q.tags || []
  }))
}

module.exports = {
  COMMON_JOB,
  COMMON_ACADEMIC,
  SPECIFIC,
  ACADEMIC_POSITIONS,
  buildQuestionsForPosition
}
