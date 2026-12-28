# 自部署指南

> 目标：把这套系统在你自己的服务器上跑起来，并且**第一次就把它该备份的备份好**。
> 全程约 30~60 分钟（不含域名备案等待期）。

## 0. 先决定两件事

1. **模型额度用谁的？**
   - 用你自己的 Key：填 `server/.env` 的 `AI_API_KEY`，同时把
     `FREE_INTERVIEW_QUOTA` 设成你愿意送的体验场数（不设就是默认 5）。
   - 一分钱不掏：把 `FREE_INTERVIEW_QUOTA=0`，强制所有用户走 BYOK
     （用户在小程序「设置 → 模型接入」填自己的 Key）。这样你的服务器
     不会为别人的面试付模型费。
2. **要不要对外开放？** 只自己用 → 不用备案、不用 HTTPS（本机 HTTP 即可）。
   要给别人用 → 小程序/App 强制 HTTPS + 已备案域名，见 §5。

## 1. 拉代码与起数据层

```bash
git clone https://github.com/<你>/mianba.git && cd mianba

docker run -d --name mianba-mongo -p 27017:27017 \
  -v mianba_mongo:/data/db mongo:7 restart:unless-stopped
docker run -d --name mianba-redis -p 6379:6379 redis:7-alpine
```

> ⚠️ 上面 `-v` 很关键。生产环境把 Mongo 数据放到具名卷或宿主目录，
> 并做快照备份——本项目**没有**内置备份任务。

## 2. 配置后端环境变量（最关键的一步）

```bash
cd server
cp .env.example .env
```

必改项：

```bash
# ① JWT 签名密钥
JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

# ② 用户对话的字段加密密钥（64 位 hex）
DATA_ENCRYPTION_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

# ③ 模型通道
AI_API_KEY=sk-...
AI_BASE_URL=https://api.deepseek.com
AI_MODEL=deepseek-chat

# ④ 跨域与代理
CORS_ORIGINS=https://你的H5域名        # 没有 H5 就留空（留空 = 拒绝所有跨域）
TRUST_PROXY=1                          # 裸部署（无反代）必须写 false
```

> 🔴 **`DATA_ENCRYPTION_KEY` 一旦用于写入数据就不可更换。**
> 换了它，历史对话密文全部无法解密（表现是报告/历史里的问答内容打不开，
> 而不是报错）。请在首次部署当天把它抄进密码管理器/离线介质，
> 并且**和你的数据库备份放在一起**——只有密文没有密钥等于没有数据。
>
> 生产环境下 `JWT_SECRET` 若仍是示例值、或 `DEV_MOCK_LOGIN=true`、
> 或缺 `DATA_ENCRYPTION_KEY`，进程会**直接拒绝启动**（`src/app.js` 的硬护栏）。
> 这不是 bug，是防止你把开发配置带上线。

## 3. 灌种子数据并启动

```bash
npm install
npm run seed     # 78 岗位 + 高频题库；生产 NODE_ENV 下会被保护拦截，需显式确认
npm start        # 默认 3000 端口
curl -s http://127.0.0.1:3000/health
# 期望：{"code":0,...,"data":{"status":"running","db":"connected"}}
```

Docker 方式：

```bash
docker build -t mianba-server ./        # Dockerfile 基于 node:20-alpine，CMD 即 npm start
docker run -d --name mianba-app -p 3100:3000 --env-file .env \
  --restart unless-stopped mianba-server
```

> ⚠️ 镜像里的 `/app/src` 是 `COPY` 进去的**一次性副本**，不是宿主目录挂载。
> 改了宿主机代码却只重启容器 = 什么都没变（本项目真实踩过这个坑，
> 线上静默回退了几周的改动）。要么重新 build 镜像，要么 `docker cp` 同步后重启，
> 并在部署脚本收尾加一次 md5 一致性校验。

## 4. 构建前端

```bash
cd ../client
cp .env.example .env
# .env 里填：
#   VITE_API_BASE_URL=https://api.example.com/api/v1     ← 你的域名，HTTPS、不带端口
#   VITE_DEV_API_BASE_URL=http://127.0.0.1:3000/api/v1
npm install
npm run build:mp-weixin          # 小程序产物 → client/dist/build/mp-weixin
# 或 npm run build:h5            # H5 产物 → client/dist/build/h5
```

发版前务必跑守卫：

```bash
node ../scripts/check-dist.js              # 页面/组件引用/图标齐全
node ../scripts/check-release-artifact.js  # 产物是 build 而非 dev、BASE_URL 是 HTTPS
                                           # 且已配置真实域名（占位域名会被拦下）
```

然后用微信开发者工具**导入** `client/dist/build/mp-weixin`（不是 `dist/dev/...`，
传错目录是最常见的「线上全白屏」事故来源）。

### 换成你自己的 AppID

仓库里 `client/src/manifest.json` 与 `project.config.json` 的 AppID 是原作者的。
fork 后请改成你自己的（微信公众平台 → 开发管理 → AppID），否则你无法上传代码。
`project.private.config.json` 已加入 `.gitignore`，你本机的开发者工具设置不会被误提交。

## 5. 对外提供服务的硬性前提

| 事项 | 说明 |
| --- | --- |
| HTTPS 证书 | 微信强制。Let's Encrypt：`certbot certonly --manual --preferred-challenges dns -d api.example.com` |
| ICP 备案 | 域名必须已备案，否则小程序配不上「服务器域名」 |
| 服务器域名白名单 | 公众平台 → 开发管理 → 开发设置 → 服务器域名 → request 合法域名，填 `https://api.example.com`（**不带端口、不带路径**） |
| 真机验收 | 开发者工具开着 `urlCheck:false` 会给你**假通过**。必须用体验版真机点一遍 |
| 应用类目资质 | 涉及深度合成的类目通常仅向非个人主体开放；个人主体会被代码审核驳回 |

Nginx 最小配置：

```nginx
server {
  listen 443 ssl http2;
  server_name api.example.com;
  ssl_certificate     /etc/letsencrypt/live/api.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/api.example.com/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:3100;
    proxy_http_version 1.1;
    # SSE 必须关缓冲，否则流式回答会整段憋到最后才吐
    proxy_buffering off;
    proxy_read_timeout 120s;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

> `X-Forwarded-For` 与 `TRUST_PROXY` 要成对配置：反代存在却没设 `TRUST_PROXY`，
> 限流会把所有用户算成同一个 IP；裸部署却设了 `TRUST_PROXY`，
> 任何人都能伪造头来绕过限流。

## 6. H5 站点部署

```bash
cd client
# 同域部署（推荐）：注入相对路径 /api/v1，浏览器自动按当前站点 origin 发请求，
# 无需为换域名重新编译，也彻底避开 CORS 与跨域证书问题。
# （Git Bash / MSYS 环境请加 MSYS_NO_PATHCONV=1，避免 /api/v1 被转换成 Windows 本地盘符路径）
MSYS_NO_PATHCONV=1 VITE_API_BASE_URL=/api/v1 npm run build:h5
# 跨域部署时才填绝对地址：VITE_API_BASE_URL=https://api.example.com/api/v1 npm run build:h5
# 产物在 client/dist/build/h5
```

三条必须知道的：

1. **不能用 `file://` 双击打开**。产物是 `<script type="module" src="/assets/...">`，
   浏览器禁止从 `file://` 加载外部 module 脚本 —— 改 vite `base` 或换 hash 路由都救不了
   （hash 路由在 `manifest.json` 里本来就已配好）。要么走 HTTP 服务，要么把 JS/CSS
   **内联**进单个 HTML（内联 module script 在 `file://` 下是允许执行的）。
2. **Nginx 反代必须 `proxy_buffering off`**。少了它 SSE 流式答题会憋十几秒再整段吐出，
   看起来像卡死；这是本项目 H5 端最容易踩的一条。
3. **`index.html` 不能被强缓存**（资源文件名带 hash 可以长缓存），否则改版不生效。

同域部署（H5 放站点根、`/api/v1` 保持原反代）可以完全避开 CORS 配置变更，
也就无需为了 H5 去动 `CORS_ORIGINS`——那会影响线上小程序。

H5 端能力补充（2026-12-28 起）：

- **语音作答已支持**：按住说话调用 `MediaRecorder` 录音，前端解码重采样为 **16kHz 单声道 16-bit WAV**
  后上传 `/asr`（60 秒 base64 ≈ 2.56MB，已在服务端 `express.json({ limit: '3mb' })` 范围内）。
  **浏览器硬性要求**：页面必须在 **HTTPS 安全上下文**（`http://localhost` / `127.0.0.1` 除外）打开，
  且用户授权麦克风；非 HTTPS 的 `http://IP` 访问会被浏览器禁用麦克风，页面会明确提示改用文字。
- **分享成绩海报已支持**：报告页点击「分享成绩海报」用离屏 canvas 生成 PNG，点击「保存图片」由浏览器
  直接下载 PNG 到本地（非小程序的「保存到相册」）。
- **语音 Key 归属**：语音作答与题目播报同样走 BYOK 透传；若用户只配了对话模型（如 DeepSeek）而未配
  语音 Key，语音接口会回落到服务端 `TTS_API_KEY`（作者的百炼额度）。完全零成本演示请让用户选
  「通义千问（百炼）」一把 Key 通吃，或另填语音 Key。

## 7. 用户自带模型（BYOK）的部署要点

- 服务端**不需要**为每个用户存密钥，也没有对应的数据库字段——这是有意的设计。
  因此你无需为「用户密钥泄露」负责，也不必做密钥加密存储。
- 唯一前提：**全站 HTTPS**。明文 HTTP 下 BYOK 头会在网络上裸奔。
- 自定义通道的 `base_url` 校验（`server/src/utils/llmPresets.js`）会拒绝私网与
  保留地址段。若你为了接内网网关而放宽它，等于把「服务器替你发起任意内网请求」
  的能力交给每个注册用户。默认别动。
- 语音（TTS 播报 / ASR 识别）**也支持自带 Key**：用户选「通义千问（百炼）」时，
  同一把 DashScope Key 自动覆盖对话 + 播报 + 识别；选其它厂商时可另外填一把百炼 Key；
  两者都没填才回落到服务端 `TTS_API_KEY`（你的额度）。
- 因此若你想**自己一分不掏**：设 `FREE_INTERVIEW_QUOTA=0` 强制全员 BYOK，
  并引导用户选百炼（或另填百炼语音 Key）——连语音费用都不落在你身上。
- ⚠️ **语音与快速练习的计费边界**：`FREE_INTERVIEW_QUOTA`（默认 5 场）**只在创建
  模拟面试（`POST /interviews`）时原子扣减**；题中 TTS/ASR 不再单独扣场次，只受接口限流
  （TTS 20 次/分、ASR 15 次/分）保护。同样地，「快速练习」的 `/practice/quick-answer`
  也不扣这 5 场，只受每分钟 10 次限流。因此当用户 5 场用完后，只要对话走了自带 Key（BYOK），
  若没另填百炼语音 Key，语音仍可能回落到你的 `TTS_API_KEY`；公开小服务器若担心被陌生人
  蹭语音，建议在配置页提示用户配百炼 Key，或在后端把语音接口加上「无语音 BYOK 时须仍有
  免费面试场次」的前置判断。

## 8. 上线后建议做的三件事

```bash
# ① 确认没有真实密钥入库（用仓库自带的脚本，按真实值反查全历史）
python scripts/secret-scan.py

# ② 观察降级是否发生：兜底文案比例异常高 = 模型通道有问题
docker logs mianba-app 2>&1 | grep -c 'AI 调用失败'

# ③ 备份演练：导一次库、在别处恢复、确认能解密
docker exec mianba-mongo mongodump --db mianba_ai --archive --gzip > backup-$(date +%F).gz
```
