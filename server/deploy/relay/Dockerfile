# 面霸AI · 云托管 relay 入口层
# 零依赖镜像：无 package.json、无 npm install，构建耗时约 5 秒。
FROM node:20-alpine

ENV NODE_ENV=production
ENV PORT=80

WORKDIR /app

COPY index.js ./

EXPOSE 80

CMD ["node", "index.js"]
