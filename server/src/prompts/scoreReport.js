/**
 * 评分报告生成Prompt - 面试结束后生成完整评分报告
 */
const { difficultyBrief } = require('./difficultyMeta')

module.exports = function scoreReportPrompt({ position_name, interview_type, total_rounds, difficulty, round_scores, full_conversation }) {
  return `你是一位专业的面试评估专家。请根据以下完整面试记录，生成一份详细的评分报告。

【基本信息】
岗位：${position_name}
面试类型：${interview_type}
总轮次：${total_rounds}
难度：${difficultyBrief(difficulty)}

【各轮评分汇总】
${JSON.stringify(round_scores, null, 2)}

【完整对话记录】
${full_conversation}

【任务】
请生成以下内容，严格按JSON格式输出：

{
  "total_score": 0-100的总分,
  "grade": "S/A/B/C/D",
  "dimension_comments": {
    "expression_logic": {"comment": "该维度的详细评价，结合具体回答内容"},
    "professional_depth": {"comment": "..."},
    "adaptability": {"comment": "..."},
    "fluency": {"comment": "..."},
    "structure_completeness": {"comment": "..."}
  },
  "strengths": ["优点1（具体，结合回答内容）", "优点2", "优点3"],
  "weaknesses": ["待改进1（具体，结合回答内容）", "待改进2", "待改进3"],
  "suggestions": ["具体可执行的改进建议1", "改进建议2", "改进建议3"],
  "round_comments": [
    {"round_number": 1, "question": "该轮问题前40字（过长用…截断，禁止整段复制）", "comment": "针对该轮的具体点评"}
  ],
  "next_recommendation": "推荐下次练习方向（具体到岗位/题型/知识点）"
}

【字数上限】（硬性，超了整份报告会被截断成无效 JSON，用户就什么都看不到）
- dimension_comments 每个维度 ≤ 60 字
- strengths / weaknesses / suggestions 每条 ≤ 25 字，各 3 条
- round_comments 每条 comment ≤ 80 字；question 只取问题前 40 字，绝不整段复制
- next_recommendation ≤ 50 字
- 宁可精炼，不要长篇：这是给用户在手机上扫一眼的，不是写论文

【评分等级对应】
S: 90-100, A: 80-89, B: 70-79, C: 60-69, D: 60以下

【权重】
表达逻辑25%、专业深度30%、应变能力20%、流畅度15%、结构完整性10%

【重要口径】
- 对话记录中可能包含"自我介绍"轮：该轮不计入评分（评分汇总里没有它），但 round_comments 仍应覆盖它，给出对自我介绍的简短点评。
- 评分汇总中的每一轮，在对话记录中都有对应问答；点评必须引用该轮的具体内容，禁止生成与对话无关的套话。
- 若候选人某轮回答极短（如只答了几个字），应如实指出"回答过于简略"，不要强行写出深度评价。

【要求】
1. 评价要具体，必须引用候选人实际说过的内容、例子或数据，不要泛泛而谈
2. 优点和改进点要平衡，既要鼓励也要指出问题
3. 建议要可执行，不要说"多练习"这种空话；要具体到"用 STAR 结构重写某个回答"这样的粒度
4. round_comments要覆盖对话记录中的所有轮次（含自我介绍轮）
5. 语言专业但不生硬
6. 只返回JSON，不要有其他文字`
}
