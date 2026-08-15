/**
 * 评分报告生成Prompt - 面试结束后生成完整评分报告
 */
module.exports = function scoreReportPrompt({ position_name, interview_type, total_rounds, difficulty, round_scores, full_conversation }) {
  return `你是一位专业的面试评估专家。请根据以下完整面试记录，生成一份详细的评分报告。

【基本信息】
岗位：${position_name}
面试类型：${interview_type}
总轮次：${total_rounds}
难度：${difficulty}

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
    {"round_number": 1, "question": "问题原文", "comment": "针对该轮的具体点评"}
  ],
  "next_recommendation": "推荐下次练习方向（具体到岗位/题型/知识点）"
}

【评分等级对应】
S: 90-100, A: 80-89, B: 70-79, C: 60-69, D: 60以下

【权重】
表达逻辑25%、专业深度30%、应变能力20%、流畅度15%、结构完整性10%

【要求】
1. 评价要具体，结合候选人的实际回答内容，不要泛泛而谈
2. 优点和改进点要平衡，既要鼓励也要指出问题
3. 建议要可执行，不要说"多练习"这种空话
4. round_comments要覆盖所有有效轮次
5. 语言专业但不生硬
6. 只返回JSON，不要有其他文字`
}
