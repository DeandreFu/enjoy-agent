FROM node:20-alpine AS builder
WORKDIR /app
# 配置淘宝 npm 镜像（国内加速）
RUN npm config set registry https://registry.npmmirror.com \
  && npm install -g pnpm \
  && pnpm config set registry https://registry.npmmirror.com
COPY pnpm-lock.yaml package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/ ./packages/
COPY services/api-gateway/ ./services/api-gateway/
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @voiceagent/shared-types build
RUN pnpm --filter @voiceagent/voice-protocol build
RUN pnpm --filter @voiceagent/api-gateway build
RUN pnpm --filter @voiceagent/api-gateway deploy --prod --legacy /deploy

FROM node:20-alpine AS runner
WORKDIR /app
COPY --from=builder /deploy ./
# Run as non-root for security
RUN addgroup -S voiceagent && adduser -S -G voiceagent voiceagent
USER voiceagent
EXPOSE 3000
CMD ["node", "dist/index.js"]
