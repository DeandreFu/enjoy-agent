FROM node:20-slim AS builder
WORKDIR /app
# 配置淘宝 npm 镜像（国内加速）
RUN npm config set registry https://registry.npmmirror.com \
  && npm install -g pnpm \
  && pnpm config set registry https://registry.npmmirror.com
COPY pnpm-lock.yaml package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/ ./packages/
COPY services/agent/ ./services/agent/
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @voiceagent/shared-types build
RUN pnpm --filter @voiceagent/voice-protocol build
RUN pnpm --filter @voiceagent/agent build

FROM node:20-slim AS runner
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared-types ./packages/shared-types
COPY --from=builder /app/packages/voice-protocol ./packages/voice-protocol
COPY --from=builder /app/packages/livekit-utils ./packages/livekit-utils
COPY --from=builder /app/services/agent/node_modules ./services/agent/node_modules
COPY --from=builder /app/services/agent/dist ./services/agent/dist
COPY --from=builder /app/services/agent/package.json ./services/agent/package.json
CMD ["node", "services/agent/dist/index.js", "start"]
