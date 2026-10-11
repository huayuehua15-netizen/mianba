/**
 * 岗位高频题库种子数据 —— 技术类新岗位专属题（B 组，独立文件）
 *
 * 本文件只提供 11 个技术类新岗位的**专属题**，最终由 positionQuestions.js /
 * runSeed 合并使用（通用题 COMMON_JOB 由 positionQuestions.js 提供，此处不重复）。
 *
 * 覆盖岗位：
 *   C++开发 / Android开发 / iOS开发 / 大数据开发 / 嵌入式开发 / 网络安全 /
 *   游戏客户端开发 / 数据库DBA / 前端架构师 / 测试开发工程师 / SRE运维专家
 *
 * 编写原则（与现有题库保持一致）：
 *   1. 只写该岗位真实高频、可追问的题，题干必须落到具体技术点，
 *      避免「谈谈你对 XX 的理解」这类空泛表述。
 *   2. 与既有岗位（Java开发/前端开发/测试工程师/运维工程师 等）不重复；
 *      与「测试工程师」「运维工程师」相邻的岗位（测试开发工程师 / SRE运维专家）
 *      从工程化平台、SLO 体系等差异化角度命题。
 *   3. 每个岗位均包含 专业知识 + 项目经历 + 情景题 三类。
 *
 * question_type 取值：自我介绍 | 项目经历 | 专业知识 | 情景题 | HR问题 | 反问
 * difficulty 取值：easy | medium | hard
 * frequency：1-5，数字越大表示出现频率越高
 */

const SPECIFIC_TECH = {
  // ===================== C++开发 =====================
  'C++开发': [
    { question: 'C++ 程序运行时内存分为哪几个区域？栈和堆各存放什么，栈溢出通常是什么原因造成的？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['内存模型'] },
    { question: 'shared_ptr 的引用计数保存在哪里？循环引用是怎么产生的，weak_ptr 又是如何打破它的？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['智能指针'] },
    { question: '为什么基类的析构函数要声明为 virtual？如果基类析构函数不是虚函数，delete 一个基类指针会发生什么？', question_type: '专业知识', difficulty: 'easy', frequency: 5, tags: ['面向对象'] },
    { question: '虚函数表存放在内存的哪个区域？在构造函数和析构函数里调用虚函数分别会发生什么？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['面向对象'] },
    { question: '右值引用和 std::move 解决了什么问题？std::move 真的会移动对象吗？完美转发又是怎么实现的？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['现代C++'] },
    { question: 'RAII 的思想是什么？为什么它能保证异常安全，用它封装锁和文件句柄时要注意什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['RAII'] },
    { question: '什么是内存对齐？为什么需要对齐？如何用 alignas 和结构体成员顺序控制结构体大小？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['内存模型'] },
    { question: 'std::atomic 和互斥锁分别适合什么场景？relaxed、acquire、release 三种内存序各自保证什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['并发'] },
    { question: '从源文件到可执行文件经历了哪几步？静态库和动态库在链接和运行时有什么区别？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['编译链接'] },
    { question: '什么是内存泄漏和悬垂指针？你在项目里用什么工具定位（Valgrind、AddressSanitizer、Tcmalloc）？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['排障'] },
    { question: '模板在编译期展开会带来代码膨胀，你怎么权衡？模板特化和 SFINAE 分别解决什么问题？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['模板'] },
    { question: '介绍一个你用 C++ 写的核心模块，说一下它的内存管理和多线程模型是怎么设计的。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你的 C++ 服务做过哪些性能优化？延迟或吞吐从多少优化到多少，用了哪些手段（内存池、无锁队列、减少拷贝）？', question_type: '项目经历', difficulty: 'hard', frequency: 5, tags: ['项目', '性能'] },
    { question: '线上服务偶发 core dump 但无法稳定复现，你会怎么一步步定位？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['排障'] },
    { question: '一个运行多年的 C++ 服务内存持续缓慢增长，你怎么系统性排查是泄漏还是碎片？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['排障'] }
  ],

  // ===================== Android开发 =====================
  'Android开发': [
    { question: 'Handler、Looper、MessageQueue 三者的关系是什么？主线程的 Looper 是在哪里创建的？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Android基础'] },
    { question: '在子线程更新 UI 一定会崩溃吗？View.post 和 runOnUiThread 有什么区别，分别适用什么场景？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Android基础'] },
    { question: 'Activity 的四种启动模式分别解决什么问题？singleTask 和 singleInstance 的区别是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Activity'] },
    { question: 'Activity 与 Fragment 的生命周期对应关系是怎样的？屏幕旋转时数据怎么保存和恢复？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Activity'] },
    { question: 'Handler、单例、匿名内部类分别是怎么导致内存泄漏的？你用 LeakCanary 定位后一般怎么改？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['内存泄漏'] },
    { question: 'RecyclerView 有几级缓存？它和 ListView 的复用机制本质区别在哪？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['UI'] },
    { question: '一个页面滑动卡顿，你怎么判断是主线程耗时还是渲染问题？Choreographer 和 Perfetto 分别看什么？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['性能'] },
    { question: '冷启动优化你做了哪些事？启动耗时是按什么口径统计的（Application 到首帧）？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['性能'] },
    { question: 'Kotlin 协程的挂起是怎么实现的？结构化并发解决了传统线程模型的什么问题？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['Kotlin'] },
    { question: 'OkHttp 的拦截器链是怎么工作的？连接池复用需要满足什么条件？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['网络'] },
    { question: '组件化之后模块之间怎么通信？ARouter 或 SPI 方案各自的优缺点是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['架构'] },
    { question: '介绍一个你负责的 Android 项目，说明你的架构分层，以及你在性能上取得的量化收益。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你做过的最有成就感的一次稳定性治理是什么？崩溃率或 ANR 率从多少降到多少？', question_type: '项目经历', difficulty: 'hard', frequency: 5, tags: ['项目', '稳定性'] },
    { question: '线上崩溃率突然升高，但本地怎么都复现不了，你的定位路径是什么？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['排障'] },
    { question: '产品要求页面 1 秒内可见，但首屏接口就要 1.5 秒，你会怎么设计这个首屏？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['方案设计'] }
  ],

  // ===================== iOS开发 =====================
  'iOS开发': [
    { question: 'ARC 下引用计数具体保存在哪里？weak 指针是怎么在对象释放后自动置为 nil 的？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['内存管理'] },
    { question: 'strong、weak、copy、assign 修饰属性有什么区别？为什么 NSString 和 NSArray 属性要用 copy？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['内存管理'] },
    { question: 'block 有哪几种类型？它们分别在什么时机从栈转移到堆？__block 修饰符做了什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['block'] },
    { question: 'block 循环引用是怎么产生的？weakSelf 和 strongSelf 搭配使用是在解决什么问题？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['block'] },
    { question: 'objc_msgSend 的完整消息发送流程是什么？方法找不到时会依次进入哪几个补救阶段？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['Runtime'] },
    { question: 'Category 为什么不能添加实例变量？关联对象是在哪里存储、什么时候释放的？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Runtime'] },
    { question: '+load 和 +initialize 的调用时机和顺序有什么不同？为什么分类里的 +load 会影响启动耗时？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Runtime'] },
    { question: 'KVO 的底层实现原理是什么（isa-swizzling）？如何手动触发一次 KVO？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['KVO'] },
    { question: 'RunLoop 的组成和运行流程是怎样的？它和 NSTimer、AutoreleasePool、事件响应之间的关系是什么？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['RunLoop'] },
    { question: '哪些操作会触发离屏渲染？圆角、阴影、mask 分别怎么优化才不掉帧？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['渲染'] },
    { question: 'iOS 启动优化中 pre-main 阶段都做了什么？二进制重排和精简 +load 是怎么落地的？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['性能'] },
    { question: '介绍一个你主导的 iOS 项目，说清架构选型理由和最难攻克的技术点。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你做过哪些包体积或启动速度优化？优化前后的具体数字是多少？', question_type: '项目经历', difficulty: 'hard', frequency: 5, tags: ['项目', '性能'] },
    { question: '用户反馈某个页面偶现闪退，崩溃堆栈全部落在系统库里，你怎么定位？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['排障'] },
    { question: 'App 因为隐私权限或审核规则被拒，距离计划上线只剩三天，你怎么处理？', question_type: '情景题', difficulty: 'medium', frequency: 3, tags: ['应急'] }
  ],

  // ===================== 大数据开发 =====================
  '大数据开发': [
    { question: 'HDFS 的 NameNode 元数据保存在哪里？块大小为什么默认是 128MB 而不是更小？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['HDFS'] },
    { question: 'HDFS 的写入流程（pipeline）是怎样的？副本机制怎么保证数据一致性？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['HDFS'] },
    { question: '小文件问题是怎么产生的、有什么危害？你实际用过哪些治理手段？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['HDFS'] },
    { question: 'MapReduce 的 Shuffle 过程做了什么？Map 端和 Reduce 端各自的关键动作是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['MapReduce'] },
    { question: 'Hive 内部表和外部表的区别是什么？分区表和分桶表分别适合什么场景？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Hive'] },
    { question: 'Hive 数据倾斜的表现是什么？加盐、Map Join、两阶段聚合分别适合处理什么样的倾斜？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['Hive', '调优'] },
    { question: 'Spark 的宽依赖和窄依赖怎么区分？为什么宽依赖一定会触发 Shuffle？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Spark'] },
    { question: 'Spark 的 join 策略有哪些（Broadcast Hash Join、Sort Merge Join、Shuffle Hash Join）？分别在什么条件下被选中？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['Spark'] },
    { question: '数据仓库为什么要分层？ODS、DWD、DWS、ADS 各层的职责边界怎么划分？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['数仓'] },
    { question: '拉链表解决什么问题？它是怎么实现历史状态回溯和链尾修复的？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['数仓'] },
    { question: 'Flink 的 Checkpoint 和 Savepoint 有什么区别？端到端 Exactly-Once 靠什么保证？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['Flink'] },
    { question: '介绍一个你负责的离线数仓或实时链路，说明数据量、任务规模和你解决过的最大瓶颈。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你做过哪些任务 SLA 或计算成本的优化？收益是怎么量化的？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '成本'] },
    { question: '凌晨的核心报表任务从 1 小时变成了 4 小时，你怎么定位并先止损？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['排障'] },
    { question: '上游埋点字段突然变更导致下游任务全线失败，你会怎么处理并防止再次发生？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['数据质量'] }
  ],

  // ===================== 嵌入式开发 =====================
  '嵌入式开发': [
    { question: 'volatile 在嵌入式开发中解决什么问题？它能不能保证变量操作的原子性，为什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['C语言'] },
    { question: '中断服务函数（ISR）的编写有哪些约束？为什么不能在 ISR 里做耗时操作或者打印日志？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['中断'] },
    { question: '中断和主循环之间共享变量怎么做同步？临界区保护你会用哪些方式？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['中断'] },
    { question: 'FreeRTOS 的任务调度策略是怎样的？优先级反转是什么，互斥量的优先级继承怎么解决它？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['RTOS'] },
    { question: '怎么估算一个任务的栈大小？如何用高水位标记验证栈是否真的够用？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['RTOS'] },
    { question: '为什么嵌入式项目里要尽量避免频繁 malloc/free？堆碎片会带来什么后果？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['内存管理'] },
    { question: 'I2C 和 SPI 在速率、引脚、拓扑上有什么区别？通信不通时你怎么用逻辑分析仪定位？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['通信协议'] },
    { question: '看门狗的作用是什么？喂狗策略怎么设计才不会「狗被喂了但程序已经跑飞」？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['可靠性'] },
    { question: '固件 OTA 升级怎么设计才算安全？升级过程中断电了怎么保证设备不变砖？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['OTA'] },
    { question: 'MCU 有哪些低功耗模式？你怎么在唤醒频率、响应实时性和功耗之间做平衡？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['低功耗'] },
    { question: '在 RAM 只有几十 KB 的芯片上，你用什么方法压缩代码体积和内存占用？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['资源优化'] },
    { question: '介绍一个你独立完成的嵌入式项目，说清主控选型、外设方案和你踩过的最深的坑。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你遇到过最难定位的软硬件耦合问题是什么？最后是怎么找到根因的？', question_type: '项目经历', difficulty: 'hard', frequency: 5, tags: ['项目', '排障'] },
    { question: '设备在现场几小时偶发死机一次，实验室完全复现不了，你的排查方案是什么？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['排障'] },
    { question: '量产前发现某一批板子的通信失败率 5%，你怎么判断是硬件问题还是软件问题？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['排障'] }
  ],

  // ===================== 网络安全 =====================
  '网络安全': [
    { question: 'SQL 注入的原理是什么？预编译为什么能防住它，又在什么情况下会失效？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Web安全'] },
    { question: 'XSS 有哪几种类型？防御手段分别是什么？CSP 要怎么配置才真正有效？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Web安全'] },
    { question: 'CSRF 的攻击流程和防御方案是什么？SameSite Cookie 在其中起什么作用？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['Web安全'] },
    { question: 'SSRF 通常出现在哪些业务功能里？防御时为什么要禁止跳转并拦截内网地址段？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['Web安全'] },
    { question: '文件上传的完整防御链应该包含哪些环节？只校验后缀为什么不够？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Web安全'] },
    { question: '越权（水平越权和垂直越权）是怎么产生的？怎么设计一个统一的鉴权中间件来兜住它？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['访问控制'] },
    { question: '反序列化漏洞的原理是什么？Java 反序列化利用链为什么危害这么大？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['漏洞原理'] },
    { question: '对称加密和非对称加密的区别是什么？HTTPS 握手是怎么防止中间人攻击的？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['密码学'] },
    { question: 'OAuth2 授权码模式的完整流程是怎样的？把 access_token 放在 URL 里有什么风险？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['认证'] },
    { question: '发现一台服务器被入侵了，你的应急处置顺序是什么？隔离、取证、止损怎么排优先级？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['应急响应'] },
    { question: '从日志和流量层面怎么发现入侵行为？你会为哪些异常行为设置告警规则？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['安全运营'] },
    { question: '讲一次你做过的渗透测试或安全加固，发现了什么高危问题，最后是怎么修复并验证的？', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你推动过哪项安全规范在研发团队落地？阻力在哪，你是怎么解决的？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '协作'] },
    { question: '业务方说安全流程拖慢了上线速度，要求先上线后修复，你怎么处理？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['协作'] },
    { question: '凌晨发现核心数据库有异常外连，怀疑正在被拖库，你的处置顺序是什么？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['应急响应'] }
  ],

  // ===================== 游戏客户端开发 =====================
  '游戏客户端开发': [
    { question: 'Unity 的协程和 C# async/await 有什么区别？协程在什么情况下会静默失效？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['Unity'] },
    { question: 'DrawCall 是怎么产生的？静态合批、动态合批、GPU Instancing 分别在什么条件下生效？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['渲染'] },
    { question: '对象池解决的是什么问题？哪些对象适合池化，哪些反而不适合？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['性能'] },
    { question: 'UGUI 的性能坑有哪些？Canvas 拆分的依据是什么，Layout Rebuild 为什么会拖慢帧率？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['UGUI'] },
    { question: '怎么判断当前帧率瓶颈在 CPU 还是 GPU？你会用 Profiler 里的哪些指标下结论？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['性能分析'] },
    { question: '纹理压缩格式（ASTC、ETC2）怎么选？AB 包的粒度和加载策略怎么设计才不会卡顿？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['资源管理'] },
    { question: '热更新方案（Lua、ILRuntime、HybridCLR）的原理和限制分别是什么？iOS 上的限制来自哪里？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['热更新'] },
    { question: '帧同步和状态同步有什么区别？各自适合什么类型的游戏，为什么？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['网络同步'] },
    { question: '为什么帧同步要求用定点数而不用浮点数？浮点误差会带来什么后果？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['网络同步'] },
    { question: '帧同步的断线重连和追帧是怎么实现的？追帧期间怎么保证表现不卡死？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['网络同步'] },
    { question: '客户端数据不可信，你会从哪些层面做防作弊设计？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['安全'] },
    { question: '介绍一个你负责的游戏系统或玩法功能，说清你在表现效果和性能之间做的取舍。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '你优化过的最有成就感的一项指标是什么（帧率、内存、包体）？具体怎么做到的？', question_type: '项目经历', difficulty: 'hard', frequency: 5, tags: ['项目', '性能'] },
    { question: '战斗场景在低端机上掉到 20 帧，你怎么用 Profiler 定位并分步优化？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['性能'] },
    { question: '版本上线后大量玩家反馈卡顿，但你手上的测试机都正常，你怎么办？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['排障'] }
  ],

  // ===================== 数据库DBA =====================
  '数据库DBA': [
    { question: '一条 SQL 执行很慢，你怎么用 EXPLAIN 定位？type 从 ALL 到 const 分别代表什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['执行计划'] },
    { question: '联合索引的最左前缀原则是什么？为什么范围查询后面的字段用不上索引？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['索引'] },
    { question: '什么是回表？覆盖索引怎么消除回表？索引下推（ICP）又优化了哪个环节？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['索引'] },
    { question: '索引是不是越多越好？写多读少的表你怎么权衡索引数量带来的写放大？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['索引'] },
    { question: 'MySQL 主从复制的完整流程是什么？复制延迟的常见原因有哪些，怎么监控和缓解？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['复制'] },
    { question: '半同步复制和 GTID 分别解决了什么问题？主从切换时怎么尽量保证数据不丢？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['复制'] },
    { question: '分库分表的分片键怎么选？跨分片的分页、聚合和事务你分别怎么处理？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['分库分表'] },
    { question: '分库分表之后要从 4 个库扩到 8 个库，怎么做到不停机迁移且可回滚？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['分库分表'] },
    { question: '逻辑备份和物理备份有什么区别？你会怎么设计全量+增量备份策略，并验证备份真的可恢复？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['备份恢复'] },
    { question: '误执行了一条 DELETE 或 DROP，怎么把数据恢复回来？这依赖哪些前置条件？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['备份恢复'] },
    { question: '什么是幻读？InnoDB 的间隙锁是怎么解决幻读的，又带来了哪些死锁风险？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['锁'] },
    { question: '线上出现死锁，你怎么排查？SHOW ENGINE INNODB STATUS 里的死锁日志该看什么？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['死锁'] },
    { question: '大表加字段或加索引，怎么用 online DDL 或 gh-ost 做到基本不锁表？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['DDL'] },
    { question: '介绍你负责过的数据库规模（数据量、QPS、实例数），以及你做过的收益最大的一次优化。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '讲一次你主导的数据库迁移或大版本升级，风险点是怎么识别和控制的？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目'] },
    { question: '线上主库 CPU 突然打满、业务大面积超时，你的处理顺序是什么？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['应急'] },
    { question: '大促前夜预估写入量会涨 5 倍，你怎么做容量评估并准备预案？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['容量规划'] }
  ],

  // ===================== 前端架构师 =====================
  '前端架构师': [
    { question: '微前端真正解决的是什么问题？qiankun 的 JS 沙箱和样式隔离是怎么实现的，还有哪些没解决的坑？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['微前端'] },
    { question: '微前端下路由和状态怎么共享？多个子应用各自打包一份 React 或 Vue，你怎么处理依赖复用？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['微前端'] },
    { question: '如果让你从零设计一套构建体系，你会怎么划分开发态、构建态和发布态的能力？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['构建体系'] },
    { question: 'Monorepo 的收益和代价分别是什么？pnpm workspace 和 Turborepo 各解决哪一层问题？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['工程化'] },
    { question: '性能预算（performance budget）怎么定？定下来之后怎么在 CI 里守住它？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['性能预算'] },
    { question: 'LCP、FCP、INP、CLS 分别衡量什么？要提升 LCP，你会按什么优先级排优化项？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['性能'] },
    { question: '你怎么设计一套前端技术选型的评估机制？会从哪些维度打分并给出结论？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['技术选型'] },
    { question: '怎么推动规范在多个团队落地？ESLint、Prettier、提交规范怎么保证不被绕过？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['团队规范'] },
    { question: '前端的可观测性体系怎么建？错误监控、白屏检测、性能上报的采样和上报策略怎么设计？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['可观测性'] },
    { question: 'SSR、SSG、CSR、流式渲染怎么选型？各自的成本体现在哪里？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['渲染方案'] },
    { question: '前端灰度发布和回滚怎么做？静态资源版本管理和 CDN 缓存怎么配合？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['发布'] },
    { question: '组件库和设计系统怎么治理？多业务复用与多主题需求怎么在架构上同时满足？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['组件库'] },
    { question: '讲一次你主导的前端架构升级（单体拆微前端或构建提速），收益是怎么量化的？', question_type: '项目经历', difficulty: 'hard', frequency: 5, tags: ['项目'] },
    { question: '讲一次你在多团队协作中推动技术标准落地的经历，最大的阻力是什么，你怎么解决的？', question_type: '项目经历', difficulty: 'hard', frequency: 4, tags: ['项目', '协作'] },
    { question: '5 个业务团队共用一个老组件库，各自拉分支改得互不兼容，你怎么收口？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['治理'] },
    { question: '构建时间从 2 分钟涨到 15 分钟、包体积同时翻倍，你怎么系统治理？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['工程化'] }
  ],

  // ===================== 测试开发工程师 =====================
  // 差异化：不考测试流程与用例设计（属「测试工程师」），只考框架设计、平台建设、
  // CI 集成、mock 与测试数据治理等工程化能力。
  '测试开发工程师': [
    { question: '你会怎么设计一套自动化测试框架的分层结构（用例层、业务层、驱动层）？为什么不能直接堆一堆脚本？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['框架设计'] },
    { question: '测试数据治理怎么做？用例之间数据互相污染、无法重复执行，你会用什么方案解决？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['测试数据'] },
    { question: '接口自动化的断言怎么组织才不容易坏？时间字段、自增 ID 这类动态值怎么处理？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['断言设计'] },
    { question: 'flaky 用例怎么治理？给失败用例加重试到底是治标还是治本？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['稳定性'] },
    { question: '一个测试平台的核心模块有哪些？用例管理、任务调度、报告与通知你分别会怎么设计？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['平台建设'] },
    { question: '自动化怎么接入 CI？质量门禁应该卡在哪些环节，卡什么指标才不会误伤？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['CI集成'] },
    { question: '单测、接口、UI 三层自动化的比例你会怎么定？为什么 UI 自动化通常不建议超过 20%？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['分层策略'] },
    { question: '打桩、挡板、Mock Server 分别用在什么阶段？Mock 用得太多会不会掩盖真实缺陷？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['Mock'] },
    { question: '测试环境不稳定、互相抢占，你怎么做环境治理（环境隔离、数据快照、一键重建）？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['环境治理'] },
    { question: '精准测试或用例推荐是怎么实现的？变更影响面靠什么推导出来？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['精准测试'] },
    { question: '自动化收益怎么度量？除了覆盖率，你还会看哪些指标？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['度量'] },
    { question: '流量回放（录制回放）相比手写用例有什么优势，又有什么局限？', question_type: '专业知识', difficulty: 'hard', frequency: 3, tags: ['流量回放'] },
    { question: '介绍一个你从 0 搭建的测试框架或平台，说清它替你省下了多少人力，怎么算出来的。', question_type: '项目经历', difficulty: 'medium', frequency: 5, tags: ['项目'] },
    { question: '讲一次你通过工程手段挡住线上严重问题的经历：怎么发现的，后来加了什么防护？', question_type: '项目经历', difficulty: 'hard', frequency: 5, tags: ['项目', '质量'] },
    { question: '自动化用例从 500 条涨到 3000 条，跑一轮要 4 小时，你怎么把它压回 30 分钟？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['性能优化'] },
    { question: '开发想跳过自测直接提测，理由是「反正有自动化兜着」，你怎么回应？', question_type: '情景题', difficulty: 'medium', frequency: 4, tags: ['协作'] }
  ],

  // ===================== SRE运维专家 =====================
  // 差异化：不考 Linux/容器/K8s 基础排障（属「运维工程师」），只考 SLO 体系、
  // 容量规划、混沌工程与故障复盘文化等稳定性治理能力。
  'SRE运维专家': [
    { question: 'SLI、SLO、SLA 三者的区别是什么？你会怎么为一个核心接口定义 SLI 和 SLO？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['SLO'] },
    { question: '错误预算怎么计算和使用？预算烧完了应该触发什么机制，谁来承担后果？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['错误预算'] },
    { question: '什么是 Burn Rate 告警？为什么它比「5 分钟错误率超过 1%」这种阈值告警更合理？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['告警设计'] },
    { question: '怎么设定一个合理的可用性目标？99.9% 和 99.99% 的成本差异具体体现在哪里？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['SLO'] },
    { question: '容量规划怎么做？怎么从历史 QPS、峰值系数和单机压测水位推出需要的机器数？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['容量规划'] },
    { question: '全链路压测怎么落地？影子库、影子表和真实数据隔离你分别怎么设计？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['容量规划'] },
    { question: '混沌工程怎么落地？做实验前要满足哪些前提，才不会把生产真的搞坏？', question_type: '专业知识', difficulty: 'hard', frequency: 5, tags: ['混沌工程'] },
    { question: '一份合格的故障复盘（Postmortem）应该包含什么？为什么强调无指责（blameless）文化，它和追责冲突吗？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['复盘文化'] },
    { question: '变更管理怎么做才能降低变更引发的故障率？灰度、可观测、一键回滚、变更冻结各自的价值是什么？', question_type: '专业知识', difficulty: 'medium', frequency: 5, tags: ['变更管理'] },
    { question: 'On-call 体系怎么设计？告警降噪和值班体验怎么平衡，你会怎么减少无效叫醒？', question_type: '专业知识', difficulty: 'medium', frequency: 4, tags: ['On-call'] },
    { question: 'MTTR 怎么量化？要压低 MTTR，你会把投入放在定位、止损还是恢复上，为什么？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['可恢复性'] },
    { question: '服务之间的强依赖和弱依赖怎么区分？降级预案怎么设计并验证它真的有效？', question_type: '专业知识', difficulty: 'hard', frequency: 4, tags: ['依赖治理'] },
    { question: '介绍一次你主导的稳定性专项（大促保障或故障率压降），用数据说明改进前后的对比。', question_type: '项目经历', difficulty: 'hard', frequency: 5, tags: ['项目'] },
    { question: '讲一次你主导的故障复盘，最后落地的改进项是什么，上线后效果如何验证？', question_type: '项目经历', difficulty: 'medium', frequency: 4, tags: ['项目', '复盘'] },
    { question: '大促流量超出预估 3 倍，错误预算在 10 分钟内烧掉 40%，你的处置顺序是什么？', question_type: '情景题', difficulty: 'hard', frequency: 5, tags: ['应急'] },
    { question: '研发团队认为 SLO 和错误预算拖慢了迭代速度，拒绝配合，你怎么推动这件事？', question_type: '情景题', difficulty: 'hard', frequency: 4, tags: ['协作'] }
  ]
}

module.exports = { SPECIFIC_TECH }
