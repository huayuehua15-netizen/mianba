/**
 * 首轮提问Prompt - 生成开场白和第一个问题
 */
module.exports = function firstQuestionPrompt({ position_name, interview_type, difficulty, total_rounds, interviewer_persona }) {
  return `基于以下信息，生成面试的开场白和第一个问题：

岗位：${position_name}
面试类型：${interview_type}
难度：${difficulty}
总轮次：${total_rounds}

面试官人设：
${interviewer_persona || '经验丰富、专业严谨但态度友好'}

要求：
1. 开场白简洁友好，说明面试流程（共${total_rounds}轮）
2. 第一个问题通常是自我介绍
3. 输出格式为严格的JSON：
{
  "feedback_type": "next_question",
  "content": "开场白 + 第一个问题，合并为一段文字",
  "should_follow_up": false,
  "question_type": "自我介绍",
  "round_score": {
    "expression_logic": 0,
    "professional_depth": 0,
    "adaptability": 0,
    "fluency": 0,
    "structure_completeness": 0
  },
  "round_comment": ""
}

只返回JSON，不要有其他文字。`
}
