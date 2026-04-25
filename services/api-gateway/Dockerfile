FROM node:20-alpine AS builder
WORKDIR /app
RUN npm install -g pnpm
COPY pnpm-lock.yaml package.json pnpm-workspace.yaml ./
COPY packages/ ./packages/
COPY services/api-gateway/ ./services/api-gateway/
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @voiceagent/shared-types build
RUN pnpm --filter @voiceagent/voice-protocol build
RUN pnpm --filter @voiceagent/api-gateway build

FROM node:20-alpine AS runner
WORKDIR /app
RUN npm install -g pnpm
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared-types/dist ./packages/shared-types/dist
COPY --from=builder /app/packages/voice-protocol/dist ./packages/voice-protocol/dist
COPY --from=builder /app/services/api-gateway/dist ./services/api-gateway/dist
EXPOSE 3000
CMD ["node", "services/api-gateway/dist/index.js"]
