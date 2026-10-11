/**
 * 岗位高频题库种子数据（开发文档 §2.4.2）
 *
 * 组织方式：
 *   COMMON_JOB       —— 求职类岗位通用题（自我介绍 / HR问题 / 反问）
 *   COMMON_ACADEMIC  —— 升学类专业通用题（专升本、考研复试）
 *   SPECIFIC         —— 各岗位专属题（专业知识 / 项目经历 / 情景题）
 *                       = 本文件内置（22 个原有岗位）
 *                       + _questions-tech.js（11 个技术新岗位）
 *                       + _questions-nontech.js（26 个非技术新岗位）
 *
 * 最终每个岗位可用题量 = 通用题 + 专属题，均不少于 20 道。
 *
 * question_type 取值：自我介绍 | 项目经历 | 专业知识 | 情景题 | HR问题 | 反问
 * difficulty 取值：easy | medium | hard
 * frequency：1-5，数字越大表示出现频率越高
 *
 * ===== v31 拆分说明（为什么要分成三个文件）=====
 * 岗位库从 22 扩到 78 个后，新增 56 个岗位的专属题量很大（534 道）。
 * 全部塞进本文件会让单文件超过 100KB、难以 review，也不利于多人并行维护。
 * 因此新岗位的题按「技术 / 非技术」拆到两个独立文件，本文件只保留原有 22 个岗位
 * 的题库 + 通用题 + 组装逻辑，并用下面的 spread 合并成统一的 SPECIFIC。
 *
 * ⚠️ 新增岗位时：把题加到对应分类的文件里，不要直接写进本文件的 SPECIFIC 字面量
 *   （那样会在 spread 时被覆盖，或造成同名键的静默覆盖）。
 */
const { SPECIFIC_TECH } = require('./_questions-tech')
const { SPECIFIC_NONTECH } = require('./_questions-nontech')
const { SPECIFIC_MISC } = require('./_questions-misc')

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
// ===================== 专属题：原有 22 个岗位 =====================
const SPECIFIC_BASE = {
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

  '全栈工程师': [
    { question: '你独立完成过一个完整产品吗？从需求到上线分别承担了哪些角色？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['全栈经历'] },
    { question: '前后端各选一个你最熟的技术栈，说说你做技术选型时的考量。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['技术选型'] },
    { question: '设计一个博客系统的数据库表结构，文章、标签、评论各怎么建？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['数据库建模'] },
    { question: '什么是 RESTful？PUT 和 PATCH 的语义区别是什么？', question_type: '专业知识', difficulty: 'easy', frequency: 4, tags: ['接口设计'] },
    { question: '接口版本升级时，如何做到对老客户端向下兼容？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['接口设计'] },
    { question: 'JWT 和 Session-Cookie 认证各有什么优缺点？分布式环境下怎么选？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['认证'] },
    { question: '前端如何处理大列表的渲染性能？虚拟列表的核心原理是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['性能优化'] },
    { question: '首屏加载慢，你会从前端和后端哪些环节排查和优化？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['性能优化'] },
    { question: '如何设计一个支持断点续传的大文件上传方案？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['工程实现'] },
    { question: '你了解的跨域解决方案有哪些？CORS 预检请求什么时候触发？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['网络'] },
    { question: '为什么需要 Docker？它解决了什么环境问题？', question_type: '专业知识', difficulty: 'easy', frequency: 4, tags: ['部署'] },
    { question: '你的 CI/CD 流程是怎样的？从提交代码到生产环境经历哪些步骤？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['工程化'] },
    { question: '你怎么看待"全栈但不精"的说法？你是怎么平衡广度和深度的？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['自我认知'] },
    { question: '需求做到一半产品要改方向，已经写的代码怎么办？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['取舍'] },
    { question: '你一个人负责整个项目，上线前一天发现严重 bug，你的处理流程？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['应急'] },
    { question: '前端说接口慢、后端说是前端渲染问题，你作为全栈怎么定位？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['排障'] },
    { question: '让你两周内从零做一个内部工具，你会怎么规划？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['规划'] },
    { question: '你觉得全栈工程师最大的优势是什么？最大的短板又是什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 3, tags: ['自我认知'] },
    { question: '介绍一个你做过的有挑战性的项目，最难的地方在哪里？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你平时怎么跟进新技术？会用到生产环境吗？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['学习'] }
  ],

  'Go开发': [
    { question: 'Goroutine 和线程的区别是什么？为什么说 Goroutine 更轻量？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['并发'] },
    { question: '请讲讲 Go 的 GMP 调度模型，G、M、P 各自的职责是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['调度'] },
    { question: 'channel 分有缓冲和无缓冲，它们在使用上有什么区别和陷阱？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['并发'] },
    { question: '向已关闭的 channel 发送数据会怎样？读呢？怎么优雅关闭 channel？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['并发'] },
    { question: 'sync.Mutex 和 sync.RWMutex 的区别？什么场景用 RWMutex 更合适？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['并发'] },
    { question: 'Go 的逃逸分析是什么？一个变量什么时候会从栈逃逸到堆上？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['内存'] },
    { question: '说说 Go 的垃圾回收机制，三色标记和写屏障解决了什么问题？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['GC'] },
    { question: 'interface 的底层结构是怎样的？nil interface 和 nil 值有什么区别？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['语言基础'] },
    { question: 'Go 1.22 之后 for 循环的循环变量有什么变化？之前的经典坑是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['语言基础'] },
    { question: 'context 在 Go 工程里通常用来做什么？怎么避免滥用？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['工程化'] },
    { question: '用 Go 实现一个高并发场景下的限流器，你会怎么做？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['高并发'] },
    { question: 'gRPC 相比 HTTP/JSON 有什么优势？什么项目适合用 gRPC？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['微服务'] },
    { question: '微服务拆分后，一个请求要跨多个服务，你怎么做链路追踪？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['可观测性'] },
    { question: '你用 Go 做过的最有挑战的项目是什么？瓶颈在哪里、怎么解决的？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '服务突然出现大量超时，你的排查思路是什么？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['排障'] },
    { question: '要扛住十倍流量增长，你会从哪些方面做改造？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['架构'] },
    { question: '上线后发现内存占用持续上涨，疑似泄漏，你怎么定位？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['排障'] },
    { question: '团队里有人坚持用 Java、有人坚持用 Go，你怎么看技术栈之争？', question_type: '情景题', difficulty: 'medium', frequency: 3, tags: ['协作'] },
    { question: '为什么选择 Go 而不是其他语言？它的短板你又是怎么应对的？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['技术选型'] },
    { question: '你平时怎么跟进 Go 语言的新版本特性？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['学习'] }
  ],

  'AI全栈工程师': [
    { question: '做一个大模型应用，你会怎么从需求开始做技术选型和架构设计？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['架构'] },
    { question: '什么是 RAG？它解决了大模型的什么问题？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['RAG'] },
    { question: 'RAG 的检索质量不理想，你会从哪些环节优化？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['RAG'] },
    { question: '向量检索和全文检索各适合什么场景？为什么要做混合检索？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['RAG'] },
    { question: '什么是文档切分（chunking）？切分粒度对效果有什么影响？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['RAG'] },
    { question: 'Prompt 工程里，你用过哪些技巧提升输出稳定性？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Prompt'] },
    { question: '什么是 Few-shot 和 Chain-of-Thought？各在什么场景下有效？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Prompt'] },
    { question: '大模型有幻觉，你在工程上怎么尽量控制？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['幻觉控制'] },
    { question: 'Function Calling 和传统的正则解析相比，优势在哪里？怎么用更稳？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Agent'] },
    { question: '你会怎么评估一个大模型应用的效果？评测指标怎么定？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['评测'] },
    { question: 'token 成本怎么控制？有哪些实际的降本手段？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['成本'] },
    { question: '流式输出（SSE）在大模型应用里为什么重要？前后端怎么配合？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['工程化'] },
    { question: '一个 AI 功能上线后效果不及预期，你的排查和迭代思路？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['迭代'] },
    { question: '业务方问"这个能不能用 AI 做"，你怎么判断值不值得做？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['场景判断'] },
    { question: '模型升级（比如换新一代）后效果反而变差，你怎么排查？', question_type: '情景题', difficulty: 'hard', frequency: 3, tags: ['排障'] },
    { question: '你觉得 AI 应用工程师和传统全栈工程师最大的区别是什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['自我认知'] },
    { question: '介绍一个你做过的 AI 应用项目，最终的效果用什么指标衡量？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你平时怎么跟进大模型领域的新进展？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['学习'] },
    { question: '如果让你给公司设计一个内部知识库问答系统，你会怎么做？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['架构设计'] },
    { question: '为什么很多 AI 应用 demo 很好、上线却翻车？你怎么避免？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['行业理解'] }
  ],

  'AI Agent开发': [
    { question: '请讲讲你对 Agent 的理解：它和一个普通的 LLM 调用有什么本质区别？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Agent基础'] },
    { question: 'ReAct 模式的核心思想是什么？它解决了什么问题？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Agent架构'] },
    { question: '任务分解（task decomposition）一般有哪些策略？你怎么选？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['Agent架构'] },
    { question: '一个复杂任务，你会选择单 Agent 还是多 Agent 协作？判断依据是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['多Agent'] },
    { question: 'Agent 的"记忆"怎么设计？短期记忆和长期记忆分别怎么实现？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['记忆'] },
    { question: '工具调用失败了，Agent 应该怎么处理？重试还是换方案？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['容错'] },
    { question: '什么是 MCP 协议？它解决了 Agent 生态的什么问题？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['生态'] },
    { question: 'Agent 执行陷入死循环或者反复调用同一工具，你怎么检测和打破？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['容错'] },
    { question: 'Agent 的每一步你怎么做可观测性？出了问题怎么回放定位？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['可观测性'] },
    { question: '工作流编排（DAG）和自由 Agent 相比，各有什么优缺点？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['架构对比'] },
    { question: 'Human-in-the-loop（人机协同）在什么场景下是必需的？怎么设计介入点？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['人机协同'] },
    { question: '你做过一个完整的 Agent 应用吗？它的核心链路是什么？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '一个 Agent 上线后经常给出错误操作，你的排查流程是什么？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['排障'] },
    { question: '业务场景里，哪些任务其实不适合做成 Agent？你怎么判断？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['场景判断'] },
    { question: 'Agent 执行一个长任务中途失败了，怎么做到可恢复继续？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['容错'] },
    { question: '怎么评估一个 Agent 的整体表现？只用成功率够吗？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['评测'] },
    { question: '你觉得当前 Agent 技术最大的瓶颈是什么？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['行业理解'] },
    { question: '为什么选择做 Agent 方向？你觉得自己适合吗？', question_type: 'HR问题', difficulty: 'medium', frequency: 3, tags: ['职业规划'] },
    { question: '你平时怎么跟进 Agent 领域的新框架和新论文？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['学习'] },
    { question: '如果让你设计一个自动写周报的 Agent，你会怎么拆解任务？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['架构设计'] }
  ],

  '算法工程师': [
    { question: '请讲讲偏差与方差的权衡，以及它对模型选择意味着什么。', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['机器学习基础'] },
    { question: '过拟合有哪些常用解决手段？分别在什么情况下有效？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['机器学习基础'] },
    { question: 'L1 正则和 L2 正则的区别？为什么 L1 能产生稀疏解？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['机器学习基础'] },
    { question: '推荐系统的召回、粗排、精排三段式架构分别解决什么问题？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['推荐系统'] },
    { question: 'CTR 预估常用哪些模型？从 LR 到深度模型的演进动力是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['推荐系统'] },
    { question: '什么是特征穿越（feature leakage）？怎么避免？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['特征工程'] },
    { question: '类别特征做 embedding 和做 one-hot 各有什么适用场景？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['特征工程'] },
    { question: 'A/B 实验的分流策略怎么做？如何保证实验组和对照组可比？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['实验'] },
    { question: '线上指标涨了但离线指标没动，可能是什么原因？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['实验'] },
    { question: '冷启动用户或新内容，推荐策略怎么做？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['推荐系统'] },
    { question: '如何评估一个排序模型的好坏？AUC、NDCG、GAUC 各看重什么？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['评估'] },
    { question: '你做过最有成就感的模型优化是什么？提升了多少、怎么做到的？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '一个模型上线后效果持续下降，你的排查思路？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['排障'] },
    { question: '数据量不够的时候，你怎么训练一个还不错的模型？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['方法论'] },
    { question: '业务指标和模型指标冲突时（比如短期收入 vs 长期留存），你怎么选？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['业务理解'] },
    { question: '产品要上一个新策略，但实验做不了，你怎么评估效果？', question_type: '情景题', difficulty: 'hard', frequency: 3, tags: ['评估'] },
    { question: '你平时怎么跟进算法领域的前沿？会复现论文吗？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['学习'] },
    { question: '你觉得算法工程师最重要的能力是什么？是建模还是工程？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['自我认知'] },
    { question: '介绍一个你做过的影响业务决策的分析或模型项目。', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['项目'] },
    { question: '如果让你从零搭建一个内容推荐系统，你会怎么规划第一阶段？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['架构设计'] }
  ],

  '运维工程师': [
    { question: '说说你对 Linux 启动流程的理解，从 BIOS 到系统服务就绪经历了什么？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['Linux'] },
    { question: '一个进程 CPU 占用 100%，你怎么定位是哪个线程、哪段代码？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['排障'] },
    { question: '磁盘空间没满但写入失败，可能是什么原因？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Linux'] },
    { question: 'TCP 连接过多出现大量 TIME_WAIT，怎么分析和处理？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['网络'] },
    { question: '你了解的容器网络方案有哪些？它们各自解决什么问题？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['容器'] },
    { question: 'Kubernetes 里一个 Pod 一直 CrashLoopBackOff，你怎么排查？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['K8s'] },
    { question: '为什么需要 Service 和 Ingress？它们分别在哪一层工作？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['K8s'] },
    { question: '滚动更新和蓝绿发布各适合什么场景？回滚怎么做？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['发布'] },
    { question: '你的监控体系怎么设计的？哪些指标是必须覆盖的？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['监控'] },
    { question: '告警风暴（大量告警同时来）时，你怎么快速分级处理？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['告警'] },
    { question: '一次完整的 CI/CD 流水线你会怎么设计？包含哪些质量门禁？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['CI/CD'] },
    { question: '基础设施即代码（IaC）带来什么好处？你用过哪些工具？', question_type: '专业知识', difficulty: 'easy', frequency: 3, tags: ['IaC'] },
    { question: '讲一次你处理过的线上故障：从发现到恢复的完整过程。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['故障复盘'] },
    { question: '半夜被告警叫醒，你的处理流程和事后复盘怎么做？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['应急'] },
    { question: '要做一次零停机迁移，你会怎么规划？风险点在哪？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['迁移'] },
    { question: '安全部门要求收敛所有服务器的公网入口，你怎么落地？', question_type: '情景题', difficulty: 'hard', frequency: 3, tags: ['安全'] },
    { question: '你怎么理解 SRE 和传统运维的区别？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['职业理解'] },
    { question: '运维工作经常被当作"背锅"的角色，你怎么看？', question_type: 'HR问题', difficulty: 'medium', frequency: 3, tags: ['职业理解'] },
    { question: '你做过的最有成就感的稳定性建设是什么？', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['项目'] },
    { question: '你平时怎么保持对新工具和新技术栈的敏感度？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['学习'] }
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

  'AI产品经理': [
    { question: '你如何判断一个业务场景值不值得用大模型来做？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['场景判断'] },
    { question: '大模型擅长什么、不擅长什么？你怎么向非技术同事解释它的能力边界？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['能力边界'] },
    { question: 'AI 产品的需求文档和传统产品有什么不同？你要额外定义哪些东西？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['文档'] },
    { question: '怎么给一个 AI 功能定成功指标？准确率够吗？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['指标'] },
    { question: '你会怎么搭建一套 AI 功能的评测体系？人工评还是模型评？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['评测'] },
    { question: '什么是 Prompt 工程？产品经理需要自己写 Prompt 吗？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Prompt'] },
    { question: 'AI 功能效果不稳定（时好时坏），你怎么管理和引导用户预期？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['预期管理'] },
    { question: '生成内容有幻觉或合规风险，你在产品设计上怎么防？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['合规'] },
    { question: 'AI 功能的 token 成本很高，你怎么在产品层做成本控制？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['成本'] },
    { question: '你怎么看 AI 产品的人机协同设计？哪些环节必须留给人？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['人机协同'] },
    { question: 'Copilot 类产品和全自动类产品，各自适合什么场景？', question_type: '专业知识', difficulty: 'medium', frequency: 3, tags: ['产品形态'] },
    { question: '讲一个你做过的 AI 功能：从发现场景到上线的完整过程。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '一个 AI 功能上线后效果不及预期，你会砍掉还是继续迭代？依据是什么？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['决策'] },
    { question: '老板看了新闻非要上某个 AI 功能，但场景明显不成立，你怎么应对？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['沟通'] },
    { question: '用户反馈"AI 回答得不如以前好"，你怎么定位是产品问题还是模型问题？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['排障'] },
    { question: '算法说这个场景做不了，但业务方坚持要做，你怎么推动？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['协作'] },
    { question: '你怎么看"AI 产品经理"和传统产品经理的核心能力差异？', question_type: 'HR问题', difficulty: 'medium', frequency: 4, tags: ['自我认知'] },
    { question: '你最近体验过哪个 AI 产品？它好在哪里、差在哪里？', question_type: 'HR问题', difficulty: 'easy', frequency: 4, tags: ['行业敏感度'] },
    { question: '如果让你给公司设计一个内部 AI 助手，你会怎么定义第一期范围？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['规划'] },
    { question: '你平时怎么跟进大模型能力和产品的最新进展？', question_type: 'HR问题', difficulty: 'easy', frequency: 3, tags: ['学习'] }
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

/* 升学类专业（使用学术通用题 COMMON_ACADEMIC）
 *
 * ⚠️ 这是一个**按岗位名硬编码的白名单**：不在名单里的升学类岗位会拿到
 * COMMON_JOB（求职类通用题），出现「专升本考生被问『为什么选择我们公司』」
 * 这种明显不对口的题 —— 用户一眼就能看出题库没做适配。
 *
 * v31：岗位库扩到 78 个后，这里必须同步补齐，否则新增的专升本/考研专业
 * 全部落错题库。判断依据是岗位的 category（专升本专业 / 考研专业），
 * 下面按 category 逐个列出，与 positions.js 中的分类保持一致。
 *
 * 📌 后续维护：**新增升学类专业时，必须同时把岗位名加到这里**。
 *    忘记加不会报错（静默用错题库），所以这里列全并保持分组注释便于对照。 */
const ACADEMIC_POSITIONS = new Set([
  // —— 专升本专业 ——
  '计算机科学与技术', '会计学', '机械设计制造', '电气工程', '护理学', '小学教育',
  '汉语言文学', '英语', '法学', '临床医学', '土木工程', '学前教育',
  '电子商务', '旅游管理', '市场营销（专升本）', '金融学',
  // —— 考研专业 ——
  '计算机考研复试', '软件工程', '人工智能', '电子信息', '会计硕士MPAcc',
  '新闻传播', '教育学', '心理学', '马克思主义理论'
])

/* ===================== 专属题合并 =====================
 * 三个来源合并成统一的 SPECIFIC：本文件原有 22 个 + 技术新岗位 + 非技术新岗位。
 *
 * 冲突检测是**刻意加的**：JS 对象展开时同名键会静默覆盖（后者胜），
 * 如果新文件里不小心写了一个已存在的岗位名（例如「市场营销」与
 * 「市场营销（专升本）」这种极易混淆的命名），题库会被悄悄换掉而不报错 ——
 * 排查时完全看不出问题。这里一旦发现重名就直接抛错，让它在 npm run seed 时
 * 立刻暴露，而不是等用户面试时才发现题目不对。 */
/* ===================== 岗位名别名归一 =====================
 * 题库按岗位名索引，而岗位名是**人工维护的字符串** —— 出题时写的名字与
 * positions.js 里的正式名不一致，就会出现「题库里明明有题，但用户面试时
 * 一题都没用上」的静默失效（不报错、只是回落到通用题）。
 *
 * v31 实测到两处：题库写 'SRE运维专家' / '财务专员'，
 * 而岗位库里的正式名是 'SRE' / '财务'。
 * 这里用别名表把两边接上，**不改题库文件里的键**（那些键本身没错，
 * 只是与岗位库的叫法不同；改键会让别名表与题库两处都要维护）。
 *
 * ⚠️ 新增岗位时若发现「专属题没生效」，先来这里和下面两个题库文件核对叫法。 */
const POSITION_ALIASES = {
  'SRE运维专家': 'SRE',
  '财务专员': '财务'
}

/** 把题库里的键按别名表重命名，使键与岗位库的正式名对齐 */
const applyAliases = (dict) => {
  const out = {}
  for (const [k, v] of Object.entries(dict)) {
    const target = POSITION_ALIASES[k] || k
    // 别名撞上已有键时保留已有（说明正式名已被显式定义），并交由下方冲突检测暴露
    if (!Object.prototype.hasOwnProperty.call(out, target)) out[target] = v
  }
  return out
}

const SPECIFIC = {
  ...SPECIFIC_BASE,
  ...applyAliases(SPECIFIC_TECH),
  ...applyAliases(SPECIFIC_NONTECH),
  ...applyAliases(SPECIFIC_MISC)
}

const duplicateKeys = Object.keys(SPECIFIC_BASE).filter(
  (k) => Object.prototype.hasOwnProperty.call(SPECIFIC_TECH, k)
    || Object.prototype.hasOwnProperty.call(SPECIFIC_NONTECH, k)
    || Object.prototype.hasOwnProperty.call(SPECIFIC_MISC, k)
)
if (duplicateKeys.length > 0) {
  throw new Error(
    `题库存在重复岗位键（会被静默覆盖，请改名或合并）：${duplicateKeys.join('、')}`
  )
}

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
