/**
 * 字段级加密工具 + Mongoose 插件（AES-256-GCM，应用层加密）
 *
 * 为什么自己写而不用 mongoose-field-encryption：
 *   本项目的加密字段大量以「更新类查询」（findOneAndUpdate / updateOne + $set / $setOnInsert / $push）
 *   和「子文档数组」的形式读写（追问 follow_ups、逐题点评 round_comments），
 *   通用插件对 $push 内嵌对象与点路径（follow_ups.0.user_answer）支持不完整，容易漏加密。
 *
 * 设计要点：
 *   1) 算法 AES-256-GCM：每次加密随机 12 字节 IV，密文自带认证标签，防篡改。
 *      存储格式：enc:v1:<iv.b64>.<authTag.b64>.<ciphertext.b64>
 *      「enc:v1:」为代际前缀——将来轮换密钥时可按前缀识别旧数据分批重加密。
 *   2) 幂等：encryptField 对已带前缀的值原样返回，重复 save / 重复加密不会套娃。
 *   3) 明文兼容：decryptField 对不带前缀的历史明文原样返回（读旧数据零迁移）；
 *      旧数据在下一次写入时自动转密。存量数据可跑 `npm run encrypt-backfill` 一次性转密。
 *   4) 密钥：DATA_ENCRYPTION_KEY 环境变量（64 位 hex 或任意口令，统一 sha256 派生 32 字节）。
 *      生产环境未配置时 app.js checkConfig 直接拒绝启动——不允许静默明文上线。
 *   5) 解密失败（密钥不匹配/数据损坏）：保留密文原样返回并记日志，不抛错——
 *      依据是 GCM 校验失败时数据本身未损坏，换回正确密钥仍可恢复，宁可显示异常也不丢数据。
 *   6) 内存一致性：pre('save') 加密 → 落库 → post('save') 把内存中的文档解回明文。
 *      否则 ScoreReport.create 返回值直接 res.json 时会把密文发给前端。
 *
 * 范围（与《开发文档》§3.2「用户对话数据加密存储」对应）：
 *   - InterviewRound：题目、用户回答、AI 反馈、轮次点评、追问内容（MongoDB 持久层）
 *   - ScoreReport：优劣势/建议、逐题点评、推荐语、各维度评语
 *   - CustomQuestion：自定义题目与描述
 *   - User：个人简介 bio
 *   - 不在范围内：Redis 中的进行中会话（24h 过期的临时态）、头像 URL、昵称（展示字段）
 */

const crypto = require('crypto')
const logger = require('./logger')

// 密文代际前缀：识别已加密数据；未来换密钥时按 v1 分批重加密
const PREFIX = 'enc:v1:'

let cachedKey = null
// 解密失败日志节流：密钥配置错误时避免每行数据刷一条 error
let decryptFailLogged = 0

const resolveKey = () => {
  if (cachedKey) return cachedKey
  const raw = process.env.DATA_ENCRYPTION_KEY || ''
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    cachedKey = Buffer.from(raw, 'hex')
  } else {
    // 任意口令（含未配置时的空串）统一 sha256 派生 32 字节。
    // 未配置时为确定性开发兜底密钥：仅保证本地开发可用，
    // 生产环境由 app.js checkConfig 拒绝启动，不会走到这里。
    cachedKey = crypto.createHash('sha256').update(raw).digest()
    if (!raw) logger.warn('[fieldCrypto] DATA_ENCRYPTION_KEY 未配置，使用开发兜底密钥（仅限本地开发）')
  }
  return cachedKey
}

/** 是否已显式配置加密密钥（app.js 生产环境硬护栏用） */
const hasEncryptionKey = () => Boolean(process.env.DATA_ENCRYPTION_KEY)

/** 加密单个字符串。空串与非字符串原样返回；已加密的值幂等返回。 */
const encryptField = (value) => {
  if (typeof value !== 'string' || value === '' || value.startsWith(PREFIX)) return value
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', resolveKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return PREFIX + [iv.toString('base64'), cipher.getAuthTag().toString('base64'), ciphertext.toString('base64')].join('.')
}

/** 解密单个字符串。历史明文（无前缀）原样返回。 */
const decryptField = (value) => {
  if (typeof value !== 'string' || !value.startsWith(PREFIX)) return value
  try {
    const parts = value.slice(PREFIX.length).split('.')
    if (parts.length !== 3) return value
    const decipher = crypto.createDecipheriv('aes-256-gcm', resolveKey(), Buffer.from(parts[0], 'base64'))
    decipher.setAuthTag(Buffer.from(parts[1], 'base64'))
    return Buffer.concat([decipher.update(Buffer.from(parts[2], 'base64')), decipher.final()]).toString('utf8')
  } catch (e) {
    if (decryptFailLogged < 3) {
      decryptFailLogged += 1
      logger.error(`[fieldCrypto] 解密失败（密钥不匹配或数据损坏），保留密文原样返回: ${e.message}`)
    }
    return value
  }
}

/* ===================== 规格树与遍历 =====================
 * 规格语法（paths 数组元素）：
 *   'a'            顶层字符串字段
 *   'a[]'          字符串数组（逐元素加密）
 *   'a[].b'        子文档数组，每个元素的 b 字段
 *   'a.b'          嵌套对象的 b 字段（支持任意深度）
 */

const buildTree = (specs) => {
  const root = { children: new Map() }
  specs.forEach((spec) => {
    let node = root
    spec.split('.').forEach((seg, idx, segs) => {
      const arr = seg.endsWith('[]')
      const key = arr ? seg.slice(0, -2) : seg
      if (!node.children) node.children = new Map()
      let child = node.children.get(key)
      if (!child) {
        child = { arr, leaf: false, children: null }
        node.children.set(key, child)
      }
      if (idx === segs.length - 1) child.leaf = true
      node = child
    })
  })
  return root
}

// 递归作用于 Mongoose 文档 / 子文档 / plain object（读写都走 [] 属性访问，两者通用）
const applyToDoc = (node, obj, fn) => {
  if (!node || !node.children || !obj || typeof obj !== 'object') return
  node.children.forEach((child, key) => {
    const val = obj[key]
    if (val === undefined || val === null) return
    if (child.arr) {
      if (!Array.isArray(val)) return
      if (child.leaf) {
        obj[key] = val.map((item) => (typeof item === 'string' ? fn(item) : item))
      } else {
        val.forEach((item) => { if (item && typeof item === 'object') applyToDoc(child, item, fn) })
      }
    } else if (child.leaf) {
      if (typeof val === 'string') obj[key] = fn(val)
    } else if (typeof val === 'object') {
      applyToDoc(child, val, fn)
    }
  })
}

// 作用于"一个值"（update 语句中某个键的值）
const applyToValue = (node, value, fn) => {
  if (!node || value === undefined || value === null) return value
  if (node.arr) {
    if (Array.isArray(value)) return value.map((item) => applyToElement(node, item, fn))
    // $push / $addToSet 的 $each 形式
    if (value && typeof value === 'object' && Array.isArray(value.$each)) {
      return Object.assign({}, value, { $each: value.$each.map((item) => applyToElement(node, item, fn)) })
    }
    // $push / $addToSet 的单元素形式：{ $push: { follow_ups: { question: ... } } }
    // （数组字段被赋值为普通对象仅出现在 push 类操作中，按单个元素处理）
    return applyToElement(node, value, fn)
  }
  return applyToElement(node, value, fn)
}

const applyToElement = (node, value, fn) => {
  if (node.leaf) return typeof value === 'string' ? fn(value) : value
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  const copy = Object.assign({}, value)
  if (node.children) {
    node.children.forEach((child, key) => {
      if (copy[key] !== undefined && copy[key] !== null) copy[key] = applyToValue(child, copy[key], fn)
    })
  }
  return copy
}

// update 语句的单个键：支持裸键（user_answer / questions）、点路径（follow_ups.0.user_answer）、
// 嵌套路径（dimension_scores.expression_logic.comment）
const applyToKey = (root, key, value, fn) => {
  const tokens = key.split('.')
  let node = root
  let i = 0
  while (i < tokens.length) {
    const tok = tokens[i]
    if (/^\d+$/.test(tok)) {
      // 数组下标：必须正落在 arr 节点上，剩余 token 是"元素内字段路径"
      if (!node.arr || !node.children) return value
      const rest = tokens.slice(i + 1)
      if (rest.length === 0) return value
      let cur = node.children.get(rest[0])
      if (!cur) return value
      for (let j = 1; j < rest.length; j++) {
        if (!cur.children || !cur.children.get(rest[j])) return value
        cur = cur.children.get(rest[j])
      }
      return applyToValue(cur, value, fn)
    }
    const child = node.children && node.children.get(tok)
    if (!child) return value
    node = child
    i += 1
  }
  return applyToValue(node, value, fn)
}

/**
 * 给 schema 挂字段级加解密。
 * @param {mongoose.Schema} schema
 * @param {string[]} specs 规格数组，见上方语法说明
 */
const applyFieldEncryption = (schema, specs) => {
  const root = buildTree(specs)
  const enc = encryptField
  const dec = decryptField
  // 记录规格供回填脚本（scripts/encryptBackfill.js）读取
  schema.__fieldEncryptionSpecs = specs

  // ---- 写入：save / create ----
  schema.pre('save', function (next) {
    try {
      applyToDoc(root, this, enc)
      next()
    } catch (e) {
      next(e)
    }
  })
  // 落库后把内存中的文档解回明文：create 的返回值会被 controller 直接 res.json，
  // 不解回来会把密文发给前端（详见文件头设计要点 6）
  schema.post('save', function (doc, next) {
    try {
      applyToDoc(root, doc || this, dec)
    } catch (e) {
      logger.error(`[fieldCrypto] save 后解密异常: ${e.message}`)
    }
    if (typeof next === 'function') next()
  })

  // ---- 写入：update 类查询（含 interviewService 的 $set 点路径 / 裸键 / $setOnInsert / $push）----
  const UPDATE_OPS = ['$set', '$setOnInsert', '$push', '$addToSet']
  const handleUpdate = (update) => {
    if (!update || typeof update !== 'object' || Array.isArray(update)) return
    Object.entries(update).forEach(([k, v]) => {
      if (k.startsWith('$')) {
        if (UPDATE_OPS.includes(k) && v && typeof v === 'object' && !Array.isArray(v)) {
          Object.entries(v).forEach(([field, val]) => {
            v[field] = applyToKey(root, field, val, enc)
          })
        }
      } else {
        // 裸键（隐式 $set）
        update[k] = applyToKey(root, k, v, enc)
      }
    })
  }
  ;['findOneAndUpdate', 'updateOne', 'updateMany', 'replaceOne'].forEach((op) => {
    schema.pre(op, function (next) {
      try {
        handleUpdate(this.getUpdate())
        next()
      } catch (e) {
        next(e)
      }
    })
  })

  // ---- 读取：文档水合时解密（findAll/findOne 的每一行都会走 init）----
  schema.post('init', function (doc, next) {
    const target = doc && doc.$__ ? doc : this
    try {
      applyToDoc(root, target, dec)
    } catch (e) {
      logger.error(`[fieldCrypto] init 解密异常: ${e.message}`)
    }
    if (typeof next === 'function') next()
  })

  // ---- 读取：query 结果兜底（覆盖 lean() 结果与 findOneAndUpdate 的返回文档）----
  ;['find', 'findOne', 'findOneAndUpdate'].forEach((op) => {
    schema.post(op, function (result, next) {
      try {
        if (Array.isArray(result)) {
          result.forEach((r) => { if (r && typeof r === 'object') applyToDoc(root, r, dec) })
        } else if (result && typeof result === 'object') {
          applyToDoc(root, result, dec)
        }
      } catch (e) {
        logger.error(`[fieldCrypto] ${op} 解密异常: ${e.message}`)
      }
      if (typeof next === 'function') next()
    })
  })
}

/**
 * 回填脚本用：对原生驱动读出的 plain object（未过 mongoose 解密中间件的密文原样数据）
 * 按 specs 加密，返回 { 「mongo点路径」: 密文 } 修改表。仅收集真正发生变化的字段。
 * 点路径中数组下标为数字段（如 follow_ups.0.question），可直接用于 updateOne 的 $set。
 */
const collectEncryptedPaths = (node, obj, base, out) => {
  if (!node || !node.children || !obj || typeof obj !== 'object') return
  node.children.forEach((child, key) => {
    const path = base ? `${base}.${key}` : key
    const val = obj[key]
    if (val === undefined || val === null) return
    if (child.arr) {
      if (!Array.isArray(val)) return
      val.forEach((item, idx) => {
        const itemPath = `${path}.${idx}`
        if (child.leaf) {
          if (typeof item === 'string') {
            const enc = encryptField(item)
            if (enc !== item) out[itemPath] = enc
          }
        } else if (item && typeof item === 'object') {
          collectEncryptedPaths(child, item, itemPath, out)
        }
      })
    } else if (child.leaf) {
      if (typeof val === 'string') {
        const enc = encryptField(val)
        if (enc !== val) out[path] = enc
      }
    } else if (typeof val === 'object') {
      collectEncryptedPaths(child, val, path, out)
    }
  })
}

/** 回填脚本用：对 raw plain object 按 specs 加密，返回 {「mongo点路径」: 密文} 修改表 */
const collectEncryptedFields = (obj, specs) => {
  const out = {}
  collectEncryptedPaths(buildTree(specs), obj, '', out)
  return out
}

module.exports = { encryptField, decryptField, hasEncryptionKey, applyFieldEncryption, collectEncryptedFields }
