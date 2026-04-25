# VoiceAgent

> 自托管语音 AI 平台 — 手机 / 桌面双端，端到端全部开源。

[English](README.md) · 中文

---

### 目录

1. [项目简介](#项目简介)
2. [技术栈](#技术栈)
3. [系统架构](#系统架构)
4. [服务间通信](#服务间通信)
5. [快速开始](#快速开始)
6. [开发指南](#开发指南)
7. [部署指南](#部署指南)
8. [新增服务或应用](#新增服务或应用)
9. [未来规划](#未来规划)
10. [常见问题](#常见问题)
11. [附录](#附录)

---

### 项目简介

VoiceAgent 是一个**自托管的语音 AI 助手平台**，运行在你自己的硬件上。  
两个客户端应用（React Native 手机端 + Electron 桌面端）通过 WebRTC 实时通道与 AI Agent 对话。语音识别 → 大语言模型 → 语音合成的完整 AI 流水线在本地服务器的 GPU 上运行，核心语音链路无需任何第三方云服务。

**核心能力：**

- 与 LLM（GPT-4o 或本地 Ollama）进行自然语音对话
- 手机 App 可向桌面发起「桥接通话」——AI Agent 获得在桌面本地执行工具的能力（读取文件、运行命令、查询本地数据库等）
- 认证、数据库、文件存储全部由自托管 **Supabase** 提供
- Fish Speech + faster-whisper 原生支持中英双语

---

### 技术栈

#### 各技术的选型理由

| 层级                | 技术                        | 解决的问题                              | 选型理由                                                                                            |
| ------------------- | --------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Agent 框架**      | `@livekit/agents` 1.x       | 在 LiveKit 房间内编排 VAD→STT→LLM→TTS   | 官方 TypeScript SDK，生产就绪的 Pipeline 抽象，Worker/Job 模型天然支持扩展                          |
| **传输层**          | LiveKit SFU（自托管）       | 客户端与 Agent 之间的低延迟 WebRTC 音频 | 开源，房间模型与会话一一对应，DataChannel 可用于工具调用                                            |
| **语音识别（STT）** | faster-whisper（GPU）       | 高精度、低延迟的语音转文字              | RTX 3060 上准确率/成本比最优；int8 量化仅占 2 GB 显存                                               |
| **大语言模型**      | OpenAI GPT-4o / Ollama      | 自然语言理解与生成                      | GPT-4o 作为主选；Ollama 作为离线备选，通过环境变量切换                                              |
| **语音合成（TTS）** | Fish Speech 1.5（GPU）      | 高质量语音输出，支持中英双语            | 最优秀的开源双语模型，MIT 许可，仅占 3 GB 显存                                                      |
| **移动端**          | React Native 0.76 + Expo 52 | iOS/Android 客户端                      | TypeScript 优先，OTA 热更新，`@livekit/react-native` 封装 WebRTC                                    |
| **桌面端**          | Electron 33 + electron-vite | 可访问本地工作区的桌面客户端            | 生态成熟，contextBridge 安全模型，electron-vite 提供快速开发体验                                    |
| **API 网关**        | Fastify 5 + Zod             | LiveKit Token 签发 + 桥接会话编排       | Zod Schema 验证从根本上消除运行时类型错误；Fastify 5 是最快的 Node.js HTTP 框架                     |
| **认证 & 数据库**   | Supabase（自托管）          | 认证、会话、数据库、文件存储            | 一套自托管方案替代 4 个独立服务（Postgres 容器 + Prisma + 自定义 JWT + S3）；RLS 在数据库层强制执行 |
| **缓存 / 在线状态** | Redis 7                     | 60 秒以内的设备心跳、桥接会话状态       | Supabase Realtime 不适合基于 TTL 的在线状态；Redis TTL Key 是正确工具                               |
| **Monorepo**        | pnpm workspaces + Turborepo | 6+ 个包之间共享类型和工具函数           | 增量构建，跨包类型安全，单一 lockfile                                                               |
| **测试**            | Vitest + Supertest          | 单元测试 + 集成测试                     | 与源码共置，ESM 原生，速度快                                                                        |

---

### 系统架构

```
┌──────────────────────── 客户端层 ─────────────────────────────────┐
│                                                                    │
│   ┌─────────────────────┐        ┌───────────────────────────┐   │
│   │      手机 App        │        │         桌面 App           │   │
│   │  React Native/Expo   │        │  Electron（主进程+渲染进程） │   │
│   │                      │        │                            │   │
│   │  · 语音会话          │        │  · 常驻 LiveKit 房间       │   │
│   │  · 桥接通话 UI       │        │  · 本地工具执行            │   │
│   │  · Supabase Auth SDK │        │  · Supabase Auth SDK       │   │
│   └──────────┬───────────┘        └──────────────┬─────────────┘  │
└──────────────┼──────────────────────────────────┼─────────────────┘
               │  WebRTC + DataChannel             │  WebRTC + DataChannel
               ▼                                   ▼
┌──────────────────────── 服务器层（Ubuntu + RTX 3060）───────────────┐
│                                                                    │
│   ┌───────────────────────────────────────────────────────────┐  │
│   │                 LiveKit SFU :7880                          │  │
│   │           WebRTC 媒体路由 + DataChannel 中继               │  │
│   └──────────────────────────┬────────────────────────────────┘  │
│                               │ 房间事件 / Job 分发               │
│                               ▼                                    │
│   ┌───────────────────────────────────────────────────────────┐  │
│   │         Agent 服务（Node.js）:8080/health                  │  │
│   │     @livekit/agents 1.x — 每个房间一个 AgentSession        │  │
│   │                                                             │  │
│   │   Silero VAD → whisper-api → OpenAI/Ollama → fish-speech   │  │
│   │   桥接处理器（DataChannel 工具调用中继）                    │  │
│   └──────┬─────────────────┬──────────────────┬───────────────┘  │
│          │                 │                  │                    │
│          ▼                 ▼                  ▼                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐   │
│  │ whisper-api  │  │  OpenAI API  │  │   fish-speech-api     │   │
│  │ Python :8001 │  │  / Ollama    │  │   Python :8002        │   │
│  │ faster-whisper│  │ （LLM）     │  │   Fish Speech 1.5     │   │
│  │ ~2 GB 显存   │  └──────────────┘  │   ~3 GB 显存          │   │
│  └──────────────┘                    └──────────────────────┘   │
│                                                                    │
│   ┌───────────────────────────────────────────────────────────┐  │
│   │         API 网关（Fastify 5）:3000                         │  │
│   │   验证 Supabase JWT · 签发 LiveKit Token                   │  │
│   │   桥接会话编排 · 设备注册（Redis）                          │  │
│   └──────────────────────────┬────────────────────────────────┘  │
│                               │                                    │
│              ┌────────────────┴────────────────┐                  │
│              ▼                                  ▼                  │
│   ┌─────────────────────┐          ┌────────────────────┐        │
│   │  Supabase（自托管）  │          │     Redis 7         │        │
│   │  :5432/:8000         │          │     :6379           │        │
│   │  认证 + 数据库 + 存储│          │  在线状态 · 状态缓存 │        │
│   └─────────────────────┘          └────────────────────┘        │
│                                                                    │
│   ┌───────────────────────────────────────────────────────────┐  │
│   │              Nginx（TLS 终止）:443                         │  │
│   └───────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────┘
```

#### Monorepo 目录结构

```
enjoy-agent/
├── apps/
│   ├── mobile/          # React Native + Expo
│   └── desktop-app/     # Electron + electron-vite
├── packages/
│   ├── shared-types/    # 所有包共享的 Zod Schema 和 TypeScript 类型
│   ├── livekit-utils/   # 房间工具函数、音频工具函数
│   └── voice-protocol/  # DataChannel 消息 Schema
├── services/
│   ├── api-gateway/     # Fastify 5 — Token 签发 + 桥接编排
│   ├── agent/           # @livekit/agents Node.js Worker
│   ├── whisper-api/     # FastAPI — faster-whisper STT（兼容 OpenAI 格式）
│   └── fish-speech-api/ # FastAPI — Fish Speech TTS（兼容 OpenAI 格式）
├── infra/
│   ├── livekit/         # livekit.yaml 配置
│   ├── nginx/           # nginx.conf + TLS 证书
│   └── systemd/         # voiceagent.service
├── supabase/
│   └── migrations/      # 按序号排列的 SQL 迁移文件
├── doc/                 # 各服务详细规范文档
├── docker-compose.yml   # 开发环境
└── docker-compose.prod.yml # 生产环境
```

---

### 服务间通信

#### 房间命名规范

```
session:{userId}            # 标准 AI 语音会话（手机 ↔ Agent）
desktop:{deviceId}          # 桌面端常驻房间（Agent 监控工具）
bridge:{userId}:{deviceId}  # 三方桥接房间（手机 + 桌面 + Agent）
```

#### 标准语音会话（手机 ↔ AI Agent）

```
1.  手机     →  POST /api/rooms/join             →  API 网关
2.  API 网关 →  签发 LiveKit JWT                 →  返回 { token, url }
3.  手机     →  加入 LiveKit 房间 "session:{userId}"
4.  LiveKit  →  分发 Job                         →  Agent 创建 AgentSession
5.  Agent    →  以 "agent" 身份加入同一房间
6.  手机     →  发布 AudioTrack（16 kHz PCM）
7.  Agent    →  Silero VAD 检测到语音结束
8.  Agent    →  POST /v1/audio/transcriptions    →  whisper-api
9.  Agent    →  流式请求 OpenAI/Ollama            →  获得回复文本
10. Agent    →  POST /v1/audio/speech            →  fish-speech-api
11. Agent    →  发布 AudioTrack                  →  手机播放 AI 语音
    （步骤 6–11 在每个对话轮次中重复）
```

#### 桥接通话（手机 → 桌面 → AI Agent）

```
1. 手机     →  POST /api/bridge/initiate { targetDeviceId }  →  API 网关
2. 网关     →  DataChannel "bridge:call-request"             →  桌面端
3. 桌面端   →  显示来电 UI
4. 桌面端   →  "bridge:call-accepted"
5. 网关     →  创建房间 "bridge:{userId}:{deviceId}"
6. 手机 + 桌面端同时加入桥接房间
7. Agent 加入，管理三方音频

   工具调用流程（AI 需要桌面本地数据时）：
   a. Agent   →  DataChannel "bridge:tool-call"   →  桌面端
   b. 桌面端  →  本地执行工具（文件系统、sqlite、Shell 等）
   c. 桌面端  →  DataChannel "bridge:tool-result" →  Agent
   d. Agent   →  将结果注入 LLM 上下文            →  语音响应
```

#### 认证流程

```
客户端                   Supabase（自托管）             API 网关
  │── supabase.auth.signIn() ──►│                              │
  │◄── JWT (access_token) ──────│                              │
  │                                                             │
  │── POST /api/rooms/join ─────────────────────────────────►  │
  │   Authorization: Bearer <supabase_jwt>                      │
  │                              │◄── 使用 SUPABASE_JWT_SECRET 验证 JWT
  │◄── { token, roomUrl } ───────────────────────────────────── │
```

---

### 快速开始

#### 前置条件

- 配备 NVIDIA GPU 的 Ubuntu 服务器（推荐 RTX 3060 或更高，12 GB 显存）
- Docker 24+ + NVIDIA Container Toolkit
- 开发机上安装 Node.js 20+ 和 pnpm 9+
- 一个域名，A 记录指向服务器（TLS 和 LiveKit 必需）
- 自托管 Supabase 已在同一台机器上运行（`supabase start`）

#### 1. 克隆并配置

```bash
git clone https://github.com/your-org/enjoy-agent.git
cd enjoy-agent
cp .env.example .env
# 编辑 .env，填写 SUPABASE_URL、SUPABASE_ANON_KEY、SUPABASE_SERVICE_ROLE_KEY、
# LIVEKIT_API_KEY、LIVEKIT_API_SECRET、OPENAI_API_KEY、DOMAIN
```

所有变量说明见 [doc/03-environment.md](doc/03-environment.md)。

#### 2. 执行数据库迁移

```bash
# 在 Supabase Studio SQL 编辑器中按顺序执行 supabase/migrations/ 下的文件
# 或使用 Supabase CLI：
supabase db push
```

#### 3. 启动所有服务

```bash
bash scripts/start.sh
# 构建 Docker 镜像并启动：nginx、livekit、api-gateway、
# agent、whisper-api、fish-speech-api、redis
```

验证所有服务正常运行：

```bash
bash scripts/verify.sh
```

#### 4. 运行手机 App

```bash
cd apps/mobile
pnpm start            # 启动 Expo 开发服务器
# 用 Expo Go 扫描二维码，或：pnpm run android / pnpm run ios
```

#### 5. 运行桌面 App

```bash
cd apps/desktop-app
pnpm dev              # electron-vite 开发模式，支持 HMR
```

---

### 开发指南

#### 初次设置

```bash
# 在项目根目录执行
pnpm install          # 安装所有工作区依赖
pnpm build            # 构建共享包（shared-types、livekit-utils、voice-protocol）
```

#### 本地运行服务（不使用 Docker）

```bash
# API 网关
cd services/api-gateway && pnpm dev

# Agent
cd services/agent && pnpm dev

# whisper-api（GPU 可选——设置 MOCK_GPU=true 在 CPU 上运行）
cd services/whisper-api
MOCK_GPU=true PYTHONPATH=$PWD python3 -m uvicorn src.main:app --reload --port 8001

# fish-speech-api
cd services/fish-speech-api
MOCK_GPU=true PYTHONPATH=$PWD python3 -m uvicorn src.main:app --reload --port 8002
```

#### 运行测试

```bash
# 所有 TypeScript 服务（Turborepo 并行执行）
pnpm test

# 单个服务
cd services/api-gateway && pnpm test
cd services/agent       && pnpm test

# Watch 模式
pnpm test --watch
```

测试遵循 TDD 原则：测试文件与源码共置于 `src/__tests__/`，先写测试，再实现。

#### TypeScript 规范（强制执行）

- `strict: true`，禁止 `any`，禁止 `as unknown as X`
- 运行时验证只用 `zod`
- 所有异步函数显式返回 `Promise<T>`
- 禁止桶式导出 `index.ts`，使用直接命名导入

#### 提交规范

```
feat(agent): 添加屏幕截图工具
fix(mobile): 修复 Android AudioSession 配置
test(api-gateway): 新增桥接会话过期测试
```

类型：`feat` `fix` `test` `docs` `refactor` `chore`

---

### 部署指南

#### 生产环境部署（单台 Ubuntu 服务器）

```bash
# 在服务器上执行
git clone ... && cd enjoy-agent
cp .env.example .env && nano .env          # 填写生产环境变量

# TLS 证书（通过 certbot 申请 Let's Encrypt，或手动放置证书）
# 路径：infra/nginx/certs/fullchain.pem + privkey.pem

docker compose -f docker-compose.prod.yml up -d --build
```

生产 Compose 文件额外配置了：资源限制、重启策略、日志轮转，以及 `whisper-api` 和 `fish-speech-api` 的 GPU 设备保留。

#### GPU 服务

`whisper-api` 和 `fish-speech-api` 需要 `nvidia-container-toolkit`。验证方式：

```bash
docker run --rm --gpus all nvidia/cuda:12.2.0-base-ubuntu22.04 nvidia-smi
```

#### Systemd（可选——开机自启）

```bash
sudo cp infra/systemd/voiceagent.service /etc/systemd/system/
sudo systemctl enable --now voiceagent
```

#### 关键环境变量

| 变量                        | 必填 | 说明                                                  |
| --------------------------- | ---- | ----------------------------------------------------- |
| `SUPABASE_URL`              | ✅   | 自托管 Supabase 地址                                  |
| `SUPABASE_ANON_KEY`         | ✅   | Supabase 匿名 Key（公开，可用于客户端）               |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅   | Service Role Key（仅服务端，禁止暴露给客户端）        |
| `SUPABASE_JWT_SECRET`       | ✅   | API 网关用于验证 Supabase JWT                         |
| `LIVEKIT_URL`               | ✅   | `wss://your-domain.com`                               |
| `LIVEKIT_API_KEY`           | ✅   | LiveKit 服务端 API Key                                |
| `LIVEKIT_API_SECRET`        | ✅   | LiveKit 服务端 API Secret                             |
| `OPENAI_API_KEY`            | ✅   | GPT-4o（仅使用 Ollama 时可填 dummy 值）               |
| `WHISPER_BASE_URL`          | —    | 默认：`http://whisper-api:8001`                       |
| `FISH_SPEECH_BASE_URL`      | —    | 默认：`http://fish-speech-api:8002`                   |
| `REDIS_URL`                 | —    | 默认：`redis://redis:6379`                            |
| `MOCK_GPU`                  | —    | `true` 时 Python 服务在 CPU 上运行 Stub（开发/CI 用） |

完整列表见 [doc/03-environment.md](doc/03-environment.md)。

---

### 新增服务或应用

#### 新增后端服务（Python 或 Node.js）

1. 在 `services/your-service/` 下创建 `Dockerfile` 和 `package.json` / `requirements.txt`。
2. 将服务添加到 `docker-compose.yml` 和 `docker-compose.prod.yml`。
3. 如果 Agent 需要调用该服务的 HTTP API，在 `.env.example` 中添加 base URL 变量，并在 `services/agent/src/plugins/` 中读取。
4. 如果有 Turborepo 构建步骤，在 `turbo.json` 的 `"pipeline"` 中添加。
5. 遵循 TDD：先写集成测试，再实现。

#### 新增客户端 App

1. 在 `apps/your-app/` 下创建，添加独立的 `package.json`。
2. 在 `pnpm-workspace.yaml` 中注册工作区。
3. 在 `turbo.json` 中添加 `build` 任务。
4. 共享类型放在 `packages/shared-types/` — 直接导入，不要复制。
5. 认证：使用 `@supabase/supabase-js`。API 调用：附加 `supabase.auth.getSession().access_token` 作为 Bearer Token。

#### 新增 LLM 工具（桌面端）

1. 在 `apps/desktop-app/electron/main/tool.executor.ts` 中添加工具函数。
2. 通过 `llm.tool()` 在 `services/agent/src/tools/desktop.ts` 中注册。
3. 在 `packages/shared-types/src/tools.ts` 中添加工具 Schema。
4. 在 `services/agent/src/__tests__/` 中编写测试。

---

### 未来规划

#### 短期（3–6 个月）

- **VAD 改进** — 替换 Silero VAD，减少嘈杂环境下的误触发
- **流式 TTS** — Fish Speech 音频 Chunk 直接实时推送到 LiveKit，而非等待完整音频缓冲
- **桌面工具扩展** — 浏览器控制（Playwright）、日历访问、带沙箱的 Shell 命令执行
- **会话历史** — 将对话记录持久化到 Supabase，在手机端会话列表中展示
- **手机后台音频** — App 切后台时保持语音会话（iOS Background Modes + Android Foreground Service）

#### 中期（6–12 个月）

- **多用户桥接** — 一个 AI Agent 同时管理多台桌面设备
- **本地 LLM 正式支持** — Ollama 从备选提升为主选，UI 提供模型选择器
- **Web App**（`apps/web/`） — 供无手机/桌面 App 用户使用的轻量级浏览器客户端
- **插件系统** — 桌面 App 支持通过 npm install 安装第三方工具包
- **声音克隆** — 利用 Fish Speech 的 Zero-Shot 克隆实现个性化 TTS 音色

#### 长期方向

- **边缘部署** — Agent 在设备端（手机/桌面）运行，实现完全离线
- **多模态输入** — 屏幕共享 + 视觉模型，支持「我在看什么？」类查询
- **Agent 协作** — 多个专用 Agent 在同一房间内协同工作

---

### 常见问题

**Q：是否必须有 GPU？**  
A：生产使用建议有 GPU — faster-whisper 和 Fish Speech 在 GPU 上性能大幅提升。开发时可在 `.env` 中设置 `MOCK_GPU=true`，运行 Stub 实现，无需 GPU。

**Q：可以用云端 GPU 代替本地硬件吗？**  
A：可以。将 `WHISPER_BASE_URL` 和 `FISH_SPEECH_BASE_URL` 指向任何兼容 OpenAI 格式的 STT/TTS 端点即可。Agent 服务本身在 CPU 上运行。

**Q：可以用本地 LLM 替换 OpenAI 吗？**  
A：可以。将 `OPENAI_BASE_URL` 设为 Ollama 端点（例如 `http://localhost:11434/v1`），`OPENAI_API_KEY` 设为 `ollama`，`@livekit/agents-plugin-openai` 会自动处理剩余的适配工作。

**Q：认证是如何工作的？需要自己管理 JWT 吗？**  
A：不需要。客户端直接通过 Supabase Auth 认证。Supabase 签发的 JWT 可直接复用为 API 网关的 Bearer Token，无需单独签发。详见 [doc/10-supabase.md](doc/10-supabase.md)。

**Q：为什么不使用 Prisma？**  
A：数据库由 Supabase 提供。`@supabase/supabase-js` 客户端配合类型化 Query Builder 可替代 Prisma。Schema 变更以 SQL 迁移文件存放在 `supabase/migrations/`。

**Q：为什么不用 Supabase Realtime 实现设备在线状态？**  
A：Supabase Realtime 不适合 60 秒以内基于 TTL 的在线状态管理。Redis TTL Key 才是正确工具——只要 Key 未过期，设备就处于「在线」状态。

**Q：如何支持中文？**  
A：无需额外配置。GPT-4o 和 Ollama（Qwen 等）原生支持中文。Fish Speech 1.5 开箱即用，可产出高质量的普通话 TTS。

**Q：如果 whisper-api 或 fish-speech-api 宕机怎么办？**  
A：当前 MVP 版本中 Agent 会话的对应轮次将失败，暂无自动重试机制。生产环境建议在 `services/agent/src/plugins/whisper-stt.ts` 和 `fish-tts.ts` 中添加重试逻辑。

**Q：能支持多用户同时使用吗？**  
A：可以。每个语音会话运行在独立的 LiveKit 房间中，对应独立的 `AgentSession`。实际并发数受限于 GPU 容量（RTX 3060 上约 4–6 个并发会话）。

---

### 附录

#### 参考文档

- [LiveKit Agents（Node.js）](https://docs.livekit.io/agents/overview/) — `services/agent/` 使用的 Agent 框架
- [LiveKit Client SDK](https://docs.livekit.io/client-sdk-js/) — 用于 Electron 渲染进程和 React Native
- [Supabase 自托管指南](https://supabase.com/docs/guides/self-hosting) — 认证、数据库、存储
- [faster-whisper](https://github.com/SYSTRAN/faster-whisper) — 基于 CTranslate2 的 Whisper 实现
- [Fish Speech](https://github.com/fishaudio/fish-speech) — 双语 TTS 模型
- [electron-vite](https://electron-vite.org/) — 基于 Vite 的 Electron 构建工具
- [Expo Router](https://docs.expo.dev/router/introduction/) — React Native 文件路由系统
- [Fastify](https://fastify.dev/) — API 网关使用的 Node.js HTTP 框架
- [Turborepo](https://turbo.build/repo) — Monorepo 构建系统

#### 相关开源项目

| 项目                                                      | 关系                                                                        |
| --------------------------------------------------------- | --------------------------------------------------------------------------- |
| [livekit/agents](https://github.com/livekit/agents)       | 核心 Agent 框架（Python 版）；本项目使用其 Node.js 移植版 `@livekit/agents` |
| [openai-whisper](https://github.com/openai/whisper)       | 原始 Whisper 模型；faster-whisper 是其量化重实现                            |
| [ollama](https://github.com/ollama/ollama)                | 本地 LLM 运行时，可选 LLM 后端                                              |
| [supabase/supabase](https://github.com/supabase/supabase) | 自托管 Supabase 完整栈                                                      |

#### 项目内部文档

| 文件                                                                     | 内容                                            |
| ------------------------------------------------------------------------ | ----------------------------------------------- |
| [doc/01-architecture.md](doc/01-architecture.md)                         | 完整系统图、数据流、GPU 分配                    |
| [doc/02-monorepo.md](doc/02-monorepo.md)                                 | 目录结构、包名、Turborepo 配置                  |
| [doc/03-environment.md](doc/03-environment.md)                           | 所有环境变量和密钥                              |
| [doc/04-backend.md](doc/04-backend.md)                                   | API 网关 + Agent 服务规范                       |
| [doc/05-mobile.md](doc/05-mobile.md)                                     | React Native App 规范                           |
| [doc/06-desktop.md](doc/06-desktop.md)                                   | Electron App 规范                               |
| [doc/07-09-infra-testing-openapi.md](doc/07-09-infra-testing-openapi.md) | Docker、Nginx、测试策略、OpenAPI 规范           |
| [doc/10-supabase.md](doc/10-supabase.md)                                 | Supabase 集成说明，覆盖其他文档中的认证/DB 部分 |
