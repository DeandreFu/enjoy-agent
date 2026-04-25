FROM node:20-alpine AS builder
WORKDIR /app
RUN npm install -g pnpm
COPY pnpm-lock.yaml package.json pnpm-workspace.yaml ./
COPY packages/ ./packages/
COPY services/agent/ ./services/agent/
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @voiceagent/shared-types build
RUN pnpm --filter @voiceagent/voice-protocol build
RUN pnpm --filter @voiceagent/agent build

FROM node:20-alpine AS runner
WORKDIR /app
RUN npm install -g pnpm
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared-types/dist ./packages/shared-types/dist
COPY --from=builder /app/packages/voice-protocol/dist ./packages/voice-protocol/dist
COPY --from=builder /app/services/agent/dist ./services/agent/dist
CMD ["node", "services/agent/dist/index.js"]
