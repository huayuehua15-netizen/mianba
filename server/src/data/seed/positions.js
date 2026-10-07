/**
 * 岗位种子数据
 * 运行: npm run seed
 */
const positions = [
  // 技术类
  { name: 'Java开发', category: '技术', description: 'Java后端开发工程师', interviewer_persona: '你是一位资深Java技术面试官，关注数据结构、JVM、Spring框架、数据库和分布式系统。', key_skills: ['Java', 'Spring Boot', 'MySQL', 'Redis', 'JVM'], sort_order: 1 },
  { name: '前端开发', category: '技术', description: 'Web前端开发工程师', interviewer_persona: '你是一位资深前端面试官，关注JavaScript基础、Vue/React框架、CSS、工程化和性能优化。', key_skills: ['JavaScript', 'Vue', 'React', 'CSS', 'Webpack'], sort_order: 2 },
  { name: 'Python开发', category: '技术', description: 'Python后端/数据开发工程师', interviewer_persona: '你是一位Python技术面试官，关注Python基础、Django/Flask、数据分析和爬虫。', key_skills: ['Python', 'Django', 'Flask', 'Pandas'], sort_order: 3 },
  { name: '全栈工程师', category: '技术', description: '全栈开发工程师（前后端与数据库）', interviewer_persona: '你是一位资深全栈面试官，关注前端工程化、后端服务设计、数据库建模与系统取舍能力，重视候选人能否独立打通完整产品链路。', key_skills: ['JavaScript', 'Node.js', 'Vue/React', 'MySQL', 'RESTful', 'Docker'], sort_order: 6 },
  { name: 'Go开发', category: '技术', description: 'Go后端开发工程师', interviewer_persona: '你是一位资深Go语言面试官，关注Goroutine与并发模型、GMP调度、内存分配与GC、微服务与高并发系统设计。', key_skills: ['Go', 'Goroutine', 'gRPC', 'Kubernetes', 'Redis'], sort_order: 7 },
  { name: 'AI全栈工程师', category: '技术', description: 'AI应用全栈工程师（大模型应用开发）', interviewer_persona: '你是一位资深AI应用面试官，关注大模型应用工程化：Prompt设计、RAG检索增强、Agent工作流编排、向量数据库、评估与评测体系，以及前后端落地能力。', key_skills: ['LLM', 'RAG', 'Agent', 'LangChain', '向量数据库', 'Python'], sort_order: 8 },
  { name: 'AI Agent开发', category: '技术', description: 'AI Agent / 智能体应用开发工程师', interviewer_persona: '你是一位资深Agent系统面试官，关注Agent架构设计：任务分解、工具调用、记忆与状态管理、多智能体协作、容错与可观测性、以及幻觉控制。', key_skills: ['Agent', 'Function Calling', 'ReAct', 'MCP', '工作流编排', 'Python'], sort_order: 9 },
  { name: '算法工程师', category: '技术', description: '算法工程师（推荐/搜索/NLP方向）', interviewer_persona: '你是一位资深算法面试官，关注机器学习基础、特征工程、推荐系统与排序模型、A/B实验与指标体系、以及业务问题的建模能力。', key_skills: ['机器学习', '推荐系统', '特征工程', 'A/B实验', 'Python'], sort_order: 10 },
  { name: '测试工程师', category: '技术', description: '软件测试工程师', interviewer_persona: '你是一位测试经理，关注测试用例设计、自动化测试、性能测试和缺陷管理。', key_skills: ['测试用例', 'Selenium', 'JMeter', 'Postman'], sort_order: 11 },
  { name: '数据分析', category: '技术', description: '数据分析师', interviewer_persona: '你是一位数据分析总监，关注SQL、统计学、数据可视化和业务理解。', key_skills: ['SQL', 'Python', 'Tableau', '统计学'], sort_order: 12 },
  { name: '运维工程师', category: '技术', description: '运维 / DevOps 工程师', interviewer_persona: '你是一位资深运维架构师，关注Linux系统、CI/CD流水线、容器化与Kubernetes、监控告警与故障排查能力。', key_skills: ['Linux', 'Docker', 'Kubernetes', 'CI/CD', 'Prometheus'], sort_order: 13 },

  // 产品类
  { name: '产品经理', category: '产品', description: '互联网产品经理', interviewer_persona: '你是一位资深产品总监，关注需求分析、产品设计、用户思维、数据分析和项目管理。', key_skills: ['需求分析', '原型设计', '用户研究', '数据分析'], sort_order: 20 },
  { name: 'AI产品经理', category: '产品', description: 'AI 产品经理（大模型应用方向）', interviewer_persona: '你是一位资深AI产品总监，关注AI场景价值判断、大模型能力边界、Prompt与效果评测体系、商业化路径与人机协同设计。', key_skills: ['AI场景化', 'Prompt设计', '效果评测', '商业化', '需求分析'], sort_order: 21 },

  // 运营类
  { name: '新媒体运营', category: '运营', description: '新媒体内容运营', interviewer_persona: '你是一位运营总监，关注内容策划、用户增长、数据分析和平台规则。', key_skills: ['内容策划', '用户增长', '数据分析', '文案'], sort_order: 30 },
  { name: '用户运营', category: '运营', description: '用户运营专员', interviewer_persona: '你是一位用户运营经理，关注用户生命周期、社群运营、活动策划和留存提升。', key_skills: ['用户分层', '社群运营', '活动策划'], sort_order: 31 },

  // 专升本专业
  { name: '计算机科学与技术', category: '专升本专业', description: '专升本计算机专业面试', interviewer_persona: '你是一位大学计算机系教授，面试风格严谨，关注专业基础、学习态度和未来规划。', key_skills: ['数据结构', '操作系统', '计算机网络', 'C语言'], sort_order: 40 },
  { name: '会计学', category: '专升本专业', description: '专升本会计专业面试', interviewer_persona: '你是一位会计系教授，关注财务基础、会计准则、职业规划和学习能力。', key_skills: ['基础会计', '财务会计', '财务管理', '税法'], sort_order: 41 },
  { name: '机械设计制造', category: '专升本专业', description: '专升本机械专业面试', interviewer_persona: '你是一位机械工程系教授，关注机械基础、制图能力、实践经历和职业规划。', key_skills: ['机械设计', '工程制图', '材料力学'], sort_order: 42 },
  { name: '电气工程', category: '专升本专业', description: '专升本电气专业面试', interviewer_persona: '你是一位电气工程系教授，关注电路基础、电机学、实践能力和学习态度。', key_skills: ['电路分析', '电机学', '模拟电子'], sort_order: 43 },
  { name: '护理学', category: '专升本专业', description: '专升本护理专业面试', interviewer_persona: '你是一位护理学院教授，关注护理基础、临床思维、沟通能力和职业素养。', key_skills: ['基础护理', '内科护理', '沟通技巧'], sort_order: 44 },
  { name: '小学教育', category: '专升本专业', description: '专升本小学教育专业面试', interviewer_persona: '你是一位教育学院教授，关注教育理念、教学技能、表达能力和职业规划。', key_skills: ['教育学', '心理学', '教学设计'], sort_order: 45 },

  // 考研专业
  { name: '计算机考研复试', category: '考研专业', description: '计算机专业考研复试', interviewer_persona: '你是一位计算机系研究生导师，关注专业基础、科研潜力、项目经历和英文能力。', key_skills: ['数据结构', '操作系统', '计算机网络', '数据库'], sort_order: 50 }
]

module.exports = positions
