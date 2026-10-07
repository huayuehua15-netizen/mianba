/**
 * 种子数据导入脚本
 * 运行: npm run seed
 *
 * 导入内容：
 *   1. positions          岗位库（技术/产品/运营/专升本/考研，含全栈、Go、AI全栈、AI Agent、算法、运维等）
 *   2. position_questions 高频题库（每岗位 ≥20 道，通用题 + 专属题）
 */
require('dotenv').config()
const { connectDB, mongoose } = require('../../config/database')
const Position = require('../../models/Position')
const PositionQuestion = require('../../models/PositionQuestion')
const positions = require('./positions')
const { buildQuestionsForPosition } = require('./positionQuestions')
const logger = require('../../utils/logger')

const run = async () => {
  try {
    // 安全保护：种子脚本会清空重建岗位/题库，禁止在意外环境（生产）执行
    if (process.env.NODE_ENV === 'production') {
      logger.error('禁止在生产环境运行种子脚本（会清空线上岗位与题库）')
      process.exit(1)
    }

    await connectDB()
    logger.info('开始导入种子数据...')

    // 1. 岗位库：清空重建
    await Position.deleteMany({})
    const insertedPositions = await Position.insertMany(positions)
    logger.info(`岗位库导入完成：${insertedPositions.length} 个岗位`)

    // 2. 高频题库：清空重建
    await PositionQuestion.deleteMany({})

    let totalQuestions = 0
    const summary = []

    for (const position of insertedPositions) {
      const questions = buildQuestionsForPosition(position.name).map(q => ({
        ...q,
        position_id: position._id
      }))

      if (questions.length === 0) {
        summary.push(`${position.name}: 0 题（缺少题库配置）`)
        continue
      }

      await PositionQuestion.insertMany(questions)
      // 回写题量，供前端岗位卡片展示
      await Position.findByIdAndUpdate(position._id, { question_count: questions.length })

      totalQuestions += questions.length
      summary.push(`${position.name}: ${questions.length} 题`)
    }

    logger.info(`题库导入完成：共 ${totalQuestions} 道题`)
    summary.forEach(line => logger.info(`  - ${line}`))

    // 校验：每个岗位题量应 ≥20
    const insufficient = summary.filter(line => {
      const match = line.match(/: (\d+) 题/)
      return match && Number(match[1]) < 20
    })
    if (insufficient.length > 0) {
      logger.warn(`以下岗位题量不足 20 道，建议补充：\n${insufficient.join('\n')}`)
    }

    await mongoose.connection.close()
    logger.info('种子数据导入成功')
    process.exit(0)
  } catch (err) {
    logger.error(`种子数据导入失败: ${err.message}`)
    process.exit(1)
  }
}

run()
