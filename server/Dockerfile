# 面霸AI 后端服务镜像
# 用途：微信云托管自动构建 / 本地 docker run 验证
# 说明：云托管会在运行时注入 PORT 环境变量，服务监听该端口即可（见 src/config/index.js）

FROM node:20-alpine

# 生产环境：关闭 dotenv 调试、启用性能优化
ENV NODE_ENV=production

WORKDIR /app

# 先拷贝依赖清单并利用镜像层缓存（仅当 package*.json 变更时才重装依赖）
COPY package*.json ./
RUN npm ci --omit=dev

# 拷贝源码（src 为纯 JS，无需编译）
COPY src ./src

# 云托管注入 PORT；本地可用 `docker run -e PORT=3100` 覆盖。
# 这里给一个默认值，仅用于本地缺省场景。
ENV PORT=3000
EXPOSE 3000

# 启动服务（package.json 中 "start": "node src/app.js"）
CMD ["npm", "start"]
