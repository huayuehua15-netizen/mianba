# 上架 Google Play · 实操手册

> 面向「我的面试小屋」Android 版。代码侧已在 `feat/android-app` 分支完成改造（提交 bd55c43），
> 本文只讲**从这里出包、到上架、到第一次更新**要做的事，以及每一步的官方依据。
>
> 最后核对：2026-12-05

---

## 一、代码侧已经做完了什么

| 项目 | 状态 | 证据 |
|---|---|---|
| `uni build -p app` 能出真 App 资源包 | ✅ | `node scripts/build-app.js` 18.9s，`app-service.js` 372KB、`app-config-service.js`、`manifest.json` 齐全，无 `index.html`（出现即为静默降级成 H5） |
| 包名 / SDK 版本 / ABI / 权限 | ✅ | `packagename=com.mianba.interview`、`minSdkVersion=24`、`targetSdkVersion=36`、`abiFilters=[armeabi-v7a, arm64-v8a]`、`enableOAID=false` |
| 图标（Android 5 档 + iOS 全套 + Play 512） | ✅ | `client/src/static/app-plus/app-icons/` 24 张，按 VI 手册同心墨印公式生成，48px 档单独调过弧数与线宽 |
| App 端登录 | ✅ | 本机随机 32 位 hex → 后端 HMAC 成 `device:<32hex>` → 复用 `openid` 唯一索引，**零数据库迁移** |
| App 端 AI 流式回答 | ✅ 降级可用 | 无 `fetch` 时走 `uni.request` 整包一次送达；已实测 `parseSSE` 吃整包不丢帧 |
| App 端录音 / 头像 / 键盘避让 | ✅ | `plus.io` 读文件、`uni.onKeyboardHeightChange` |
| 平台文案（微信 ↔ 本机） | ✅ | `client/src/utils/login-copy.js` 唯一事实源；双端产物已抽查，无串台 |
| **小程序端零回归** | ✅ | `node scripts/check-mp-regression.js` → 基线 170 / 当前 171（新增一个 utils 文件），0 未登记差异 |
| Android 发布签名 | ✅ 已生成 | `client/signing/mianba-release.keystore`（已入 `.gitignore`），SHA256 `E4:B9:12:1A:...:00:37` |
| Android SDK 36 | ✅ 已装 | `C:\Users\ddntq\AppData\Local\Android\Sdk\platforms\android-36`、`build-tools\36.0.0` |

**没做、也不打算在本轮做的**：`share-poster`（成绩海报）在 App 端失效，已把入口收进 `#ifdef MP-WEIXIN`。
官方 API 表中 `canvasToTempFilePath` 虽标注全平台，但协议里 `canvasId` 是 `required:true`，
不接受组件实例化的 canvas 节点；`<canvas type="2d">` 的 `type` 也只列了微信/抖音/支付宝。
要真修得整体改写成 `createCanvasContext` + `renderjs`，且必须真机验证，属 P2 加分项，不影响主流程。

---

## 二、出 APK：两条路，二选一

> `uni cli` 在 App 平台**只能出离线打包用的 wgt 资源包，不能出 apk/ipa**。
> 来源：<https://uniapp.dcloud.net.cn/worktile/CLI.html>

### 路线 A：HBuilderX 云打包（推荐先试这条）

```bash
# 1. 打开 HBuilderX（本机 D:\HBuilderX，版本 5.26.2026091802）
# 2. 文件 → 导入 → 从本地目录导入 → 选 client/
#    注意：选 client/，不是 client/src/。uni-app 项目根是含 manifest.json 的上两层
# 3. 发行 → 原生App-云打包
#    - 证书：选「使用自有证书」
#    - 证书 alias：mianba
#    - 私钥密码 / 证书密码：见 client/signing/keystore.properties
#    - 证书文件：client/signing/mianba-release.keystore
#    - 打包方式：传统打包（不要快速安心打包，那个会换证书）
#    - 渠道包：不选
# 4. 等 5~15 分钟，产物在 client/unpackage/release/apk/
```

需要：**DCloud 账号**（免费）+ 联网。云打包免费额度按次计，个人开发够用。

⚠️ 云打包会读 `manifest.json` 的 `app-plus.distribute`，本机已配好，不用在界面里再填一遍。
⚠️ 如果你在 HBuilderX 的图形界面里改了东西，**别让它覆盖 `client/src/manifest.json`** ——
   那份文件的注释是本项目的设计记录，被 GUI 重写会丢。

### 路线 B：离线打包（可控，但要装东西）

本机当前缺口：

| 需要 | 现状 | 补法 |
|---|---|---|
| Android platform 36 | ✅ 已装 | — |
| build-tools 36 | ✅ 已装 | — |
| **标准 JDK 17** | ⚠️ `JAVA_HOME=D:\DevEco Studio\jbr`（HarmonyOS 的 JBR-21） | 装 Temurin JDK 17，把 `JAVA_HOME` 指过去；AGP 8.x 对 JBR 常有 `Unsupported class file major version` 类报错 |
| **离线打包 SDK** | ❌ 未下载 | <https://nativesupport.dcloud.net.cn/AppDocs/download/android.html> 下载对应 5.26 的版本，解压后按官方 `Android 离线打包` 文档改 Gradle |
| Gradle | ❌ 无独立 gradle | 离线 SDK 自带 `gradlew`，不用单装 |

离线打包的优点：能改 `AndroidManifest.xml`（比如加 `android:networkSecurityConfig`）、
能跑 `apksigner` 自己验签、能接 CI。缺点是每次 uni-app 升级都要同步离线 SDK 版本。

**建议顺序**：先用 A 出第一个包验证链路通不通，再用 B 做长期方案。

---

## 三、Google Play 硬门槛（2026 年这一版）

### 3.1 target SDK

自 **2026-08-31** 起，新应用与所有更新必须 target **API 36（Android 16）** 或更高。
现有应用须 ≥ API 35 才能对新用户可见。可申请延期至 2026-11-01。
本机已设 `targetSdkVersion: 36`，一次到位（这项**只能升不能降**）。
依据：<https://developer.android.com/google/play/requirements/target-sdk>

### 3.2 个人开发者账号的测试门槛 ⚠️ 这条最容易卡住

**2023-11-13 之后创建的个人账号**，在发布正式版之前必须：

1. 先跑**封闭式测试**（Closed testing）
2. 至少 **12 名测试人员**在过去 **14 天内连续选择参与**
3. 然后在 Play 管理中心「信息中心 → 申请发布正式版」，回答三组问卷
4. Google 审核通常 7 天内出结果

满 12 人但互动不足、或有人中途退出，都要重新等 14 天。
测试人员退出后再加入，也要重新连续满 14 天。

**结论：如果这是新注册的个人账号，最早的正式上架时间 ≈ 账号建好 + 出包 + 14 天 + 审核 7 天。
组织账号（Organization）不受此限。**

依据：<https://support.google.com/googleplay/android-developer/answer/14151465>

### 3.3 AI 生成内容的强制要求 ⚠️ 本项目直接命中

Google Play「AI 生成的内容」政策原文要点：

> 如果应用使用 AI 生成内容，则**必须包含应用内用户举报或标记功能**，
> 让用户无需退出应用即可向开发者举报或标记冒犯性内容。
> 开发者应以用户举报的信息作为完善应用内容过滤和管理机制的依据。

依据：<https://support.google.com/googleplay/android-developer/answer/13985936>

**本项目现状：没有应用内举报入口。** 后端只有 `GET /interviews/:id/report`（面试报告），
没有 `POST /interviews/:id/flag` 之类。`pages/help/index.vue` 的「反馈」是微信客服 / 应用商店引导，
不满足「应用内、无需退出、可标记具体内容」。

**这是上架前必须补的一个功能**，最小实现：

- 面试进行页 / 报告页每条 AI 输出的气泡右上角加一个「报告此内容」入口
- 点开是一个小弹层：问题类型（冒犯/不实/冒犯性输出/其他）+ 可选补充说明
- 提交到 `POST /api/v1/interviews/:id/rounds/:roundId/flag`，落库 + 计数
- 已有内容安全检测（本地敏感词 + `msg_sec_check`）保留，举报数据反哺过滤规则

代码侧我可以直接补，需要你确认要不要做（这本该是 P0 上架阻塞项）。

### 3.4 数据安全表单（Data safety）

这份表单填错是**最常见的下架原因**之一。按本项目的实际情况：

| 表单问题 | 本项目的答案 | 依据 |
|---|---|---|
| 是否收集或分享用户数据？ | **是，收集** | 面试问答、评分报告、头像 |
| 数据类型：**音频** | ✅ 收集。用途：应用功能。**不分享给第三方**（ASR 在自建后端调阿里云，属服务商处理，不是「分享」） | `voice-button.vue` 录音 → 服务端 `qwen3-asr-flash` |
| 数据类型：**照片** | ✅ 收集（头像）。用途：应用功能 | `profile-edit` 上传 base64 |
| 数据类型：**个人信息 → 姓名/邮箱** | 仅昵称（用户自填，非必填） | `updateProfile` |
| 数据类型：**应用活动 → 应用内搜索历史/其他用户生成内容** | ✅ 收集（面试问答内容、评分报告） | `interview_rounds` / `score_reports` |
| 数据类型：**设备或其他 ID** | ⚠️ **有争议，如实填「不收集」需要能解释**。本机 32 位随机 hex 存在本地 Storage，经 HMAC 后仅存服务端；不含 IMEI/Android ID/广告 ID/OAID | `getOrCreateDeviceId()`，`enableOAID: false` |
| 传输是否加密？ | ✅ 是（HTTPS，`api.ddntqts.cn`） | `PROD_BASE_URL` |
| 用户能否请求删除数据？ | ✅ 能（「清空我的数据」/「注销账号」） | `DELETE /user/data`、`DELETE /user/account` |
| 是否面向儿童？ | ❌ 否（内容分级会设 12+/Teen） | — |

**关于「设备或其他 ID」这条**：Play 的定义里，随机生成、不可跨应用关联、用户可重置的标识符
一般不构成「设备 ID」，填「不收集」是站得住的；但要在隐私政策里写清楚「本机随机生成、不含硬件标识符」。
项目已经这么写了（`utils/login-copy.js` 与 `pages/privacy/index.vue`）。

**关于相册权限**：`uni.chooseImage` 的官方文档有明确警告 ——

> 受 Google Play 照片和视频权限政策影响，使用 uni.chooseImage 上架 Google Play 时需主动添加声明，
> 遇到此问题可用插件 uni-chooseSystemMedia（id=20744）

本项目只读**用户主动选中的那一张**图片、不遍历相册，属于「一次性访问」场景。
打包后如果 Play 预审报 `READ_MEDIA_IMAGES` 权限问题，就换 `uni-chooseSystemMedia`。

### 3.5 内容分级问卷

- 类别：**工具 / 教育**（不是社交、不是游戏）
- 是否包含用户生成内容？**是**（面试回答由用户产生，但**不公开**、不对其他用户可见）
- 是否包含 AI 生成内容？**是** → 会追问「能否报告不当内容」→ 要能答「能」（见 3.3）
- 暴力 / 性 / 脏话 / 恐怖 / 赌博 / 毒品 / 酒精 / 烟：全为否
- 是否允许用户互相交流？**否**（AI 面试官，不是真人）—— 这条很关键，答「是」会跳到 17+

预计结果：**PEGI 3 / 全年龄** 或 **12+**，取决于 AI 对话被怎么判定。

### 3.6 商店素材清单

| 素材 | 规格 | 本项目可用的来源 |
|---|---|---|
| 应用图标 | 512×512 PNG，无透明，无圆角 | `client/src/static/app-plus/app-icons/play-512.png` ✅ 已生成 |
| 特色图片 | 1024×500 PNG/JPG | 需另做（可用 VI 手册的 cover 版式） |
| 手机截图 | 最少 2 张，最多 8 张，16:9 或 9:16 | 需真机截（首页/面试/报告/统计各一张） |
| 短描述 | ≤ 80 字 | 见下方文案 |
| 完整描述 | ≤ 4000 字 | 见下方文案 |
| 隐私政策 URL | 必填，公网可访问、非 PDF | 需部署 `pages/privacy` 的 H5 版，或单独一页静态站 |

**短描述（80 字内，建议）**

```
对着手机练面试：AI 面试官多轮追问，答完出五维评分报告。支持语音作答。
```

**完整描述要点**（不写「保过」「押题」，定位是学习辅助工具）

```
「我的面试小屋」是一台装进口袋的模拟面试间。

选好目标岗位，AI 面试官会像真的面试一样，一题一题问下去，
答得浅了会追问，答得偏了会换角度。全程可以用语音回答——
就像真的坐在对面一样，不用打字，也不用对着空白页发呆。

面试结束后给你一份五维评分报告：
表达逻辑、专业深度、应变能力、流畅度、结构完整性，
每一维都有具体依据，不是一句「表现不错」打发你。

你会得到什么
· 78 个岗位的面试题库，覆盖技术、产品、运营、设计、市场
· 每轮实时追问，最多追问两次，逼你把话说完整
· 语音作答，说完自动转文字，不用边想边打字
· 五维评分 + 等级（S/A/B/C/D）+ 历史趋势
· 自定义题目，把真实面试里遇到的难题录进来反复练

关于数据
· 面试内容加密存储，只有你自己能看
· 随时可以清空数据或注销账号
· 不需要手机号、不需要微信、不需要邮箱
```

---

## 四、从零到上架的完整顺序

```
1. 注册 Google Play 开发者账号（个人 $25 一次性 / 组织需 D-U-N-S）
2. 出第一个 apk / aab        ← 见本文第二节
3. 补「应用内举报」功能       ← 见 3.3，硬性要求
4. 真机走一遍：登录→语音→面试→报告→改头像→删除账号
5. Play 管理中心建应用：包名 com.mianba.interview（此后不可改）
6. 填商店详情：图标 / 特色图 / 截图 / 描述 / 隐私政策 URL
7. 填数据安全表单            ← 见 3.4
8. 填内容分级问卷            ← 见 3.5
9. 上传 aab 到「内部测试」，自己装一遍
10. 上传到「封闭式测试」，拉 12 个人 + 等 14 天   ← 见 3.2
11. 申请正式版发布权限 → 回答三组问卷 → 等审核
12. 通过后推正式版
```

**第 3 步和第 10 步是两条真正的阻塞项**，其余都是填表。

---

## 五、已知风险，先说清楚

| 风险 | 影响 | 应对 |
|---|---|---|
| 后端在境内（`api.ddntqts.cn`），Play 用户在境外访问慢或不通 | 境外用户可能打不开 | 要么加境外的反代/CDN，要么首发只做国内渠道（但 Play 不到国内），要么接受「境外可用性差」 |
| AI 生成内容政策 | 缺举报入口会被拒 | 补功能（见 3.3） |
| `share-poster` 在 App 端失效 | 报告页没有分享海报 | 已隐藏入口，不报错 |
| 个人账号 12 人 × 14 天 | 最早上架时间被拉长 3 周+ | 提前开始封闭测试，不要等包完美了再拉人 |
| 签名证书丢失 | **永久无法更新这个应用** | 已入 `.gitignore`；备份两份到离线介质 + 密码管理器 |
| 设备标识登录：换机/重装后数据失联 | 用户投诉「记录没了」 | 文案已明说（`LOGIN_GATE_BODY`）；后续可加「导出账号码」跨设备迁移 |

---

## 六、上线后第一次更新的注意事项

1. `versionCode` 必须递增（`manifest.json` 的 `versionCode`，现在是 `100`）
2. 包名、签名证书**都不能换**
3. `targetSdkVersion` 只能升不能降
4. 每次更新仍要过 AI 内容政策（举报入口不能删）
5. 改动前后各跑一次：
   ```bash
   node scripts/build-app.js        # App 资源包
   node scripts/build-mp.js         # 小程序产物
   node scripts/check-dist.js       # 小程序产物完整性
   node scripts/check-mp-regression.js  # 小程序零回归
   ```

---

## 附：本机环境事实（2026-12-05 实测）

```
Node            v22.22.3 / npm 10.9.8
Android SDK     C:\Users\ddntq\AppData\Local\Android\Sdk
  platforms     android-35, android-36
  build-tools   34.0.0, 35.0.0, 36.0.0
  cmdline-tools latest（sdkmanager 12.0）
  platform-tools adb 存在
  ndk           未安装
ANDROID_HOME    未设置（环境变量为空）
JAVA_HOME       D:\DevEco Studio\jbr → openjdk 21.0.6 (JBR-21.0.6+8-631.39-jcef)
HBuilderX       D:\HBuilderX，cli.exe 存在，版本 5.26.2026091802
keystore        client/signing/mianba-release.keystore（PKCS12, RSA 2048, 10950 天）
                SHA256 E4:B9:12:1A:48:B7:FA:C2:F2:1D:A8:5A:28:12:0D:6C:D8:0D:86:BA:2E:A1:A5:B8:45:4B:94:D1:C9:75:00:37
```
