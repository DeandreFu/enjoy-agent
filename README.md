# VoiceAgent

> 自托管语音 AI 平台 — 手机 / 桌面双端，端到端全部开源。  
> Self-hosted voice AI platform — mobile + desktop clients, fully open-source end to end.

English · [中文](README-zh.md)

---

## English

### Table of Contents

1. [What is VoiceAgent?](#what-is-voiceagent)
2. [Tech Stack](#tech-stack)
3. [Architecture](#architecture)
4. [Service Communication](#service-communication)
5. [Quick Start (Usage)](#quick-start-usage)
6. [Development Guide](#development-guide)
7. [Deployment Guide](#deployment-guide)
8. [Adding a New Service or App](#adding-a-new-service-or-app)
9. [Roadmap](#roadmap)
10. [FAQ](#faq)
11. [Appendix](#appendix)

---

### What is VoiceAgent?

VoiceAgent is a **voice-first AI assistant platform** you host on your own hardware.  
Two client apps — a React Native mobile app and an Electron desktop app — talk to an AI agent over a real-time WebRTC channel. The AI pipeline (speech recognition → language model → speech synthesis) runs on your server's GPU; no third-party cloud required for the core voice loop.

**Key capabilities:**

- Natural voice conversation with an LLM (GPT-4o or local Ollama)
- Mobile app can "bridge-call" a desktop — the AI agent gains tools that execute locally on that machine (read files, run commands, query local databases)
- All auth, database, and file storage backed by self-hosted **Supabase**
- Chinese + English bilingual TTS/STT out of the box (Fish Speech + faster-whisper)

---

### Tech Stack

#### Why each technology was chosen

| Layer                | Technology                  | Problem it solves                                      | Why this choice                                                                                                                   |
| -------------------- | --------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| **Agent framework**  | `@livekit/agents` 1.x       | Orchestrating VAD → STT → LLM → TTS in a LiveKit room  | Official TypeScript SDK, battle-tested pipeline abstractions, job/worker model scales naturally                                   |
| **Transport**        | LiveKit SFU (self-hosted)   | Low-latency WebRTC audio between clients and agent     | Open source, room-based model maps 1:1 to conversation sessions, DataChannel for tool calls                                       |
| **STT**              | faster-whisper (GPU)        | Accurate speech-to-text, low latency                   | Best accuracy/cost ratio on RTX 3060; int8 quantisation fits in 2 GB VRAM                                                         |
| **LLM**              | OpenAI GPT-4o / Ollama      | Natural language understanding and generation          | GPT-4o as primary; Ollama as offline fallback — switchable via env var                                                            |
| **TTS**              | Fish Speech 1.5 (GPU)       | High-quality voice output, Chinese + English           | Best open-source bilingual model, MIT license, fits in 3 GB VRAM                                                                  |
| **Mobile**           | React Native 0.76 + Expo 52 | iOS/Android client                                     | TypeScript-first, OTA updates via Expo, `@livekit/react-native` for WebRTC                                                        |
| **Desktop**          | Electron 33 + electron-vite | macOS/Windows/Linux client with local workspace access | Mature ecosystem, contextBridge security model, electron-vite for fast DX                                                         |
| **API Gateway**      | Fastify 5 + Zod             | Sign LiveKit tokens + orchestrate bridge sessions      | Zod schema validation eliminates an entire class of runtime errors; Fastify 5 is fastest Node.js HTTP framework                   |
| **Auth & DB**        | Supabase (self-hosted)      | Auth, sessions, database, file storage                 | Replaces 4 separate services (Postgres container + Prisma + custom JWT + S3) with one self-hosted stack; RLS enforced at DB layer |
| **Cache / Presence** | Redis 7                     | Sub-60s device heartbeats, bridge session state        | Supabase Realtime is not suitable for TTL-based presence; Redis TTL keys are the right tool                                       |
| **Monorepo**         | pnpm workspaces + Turborepo | Shared types and utilities across 6+ packages          | Incremental builds, cross-package type safety, single lockfile                                                                    |
| **Testing**          | Vitest + Supertest          | Unit + integration tests                               | Co-located with source, ESM-native, fast                                                                                          |

---

### Architecture

```
┌──────────────────────── CLIENT LAYER ────────────────────────────┐
│                                                                    │
│   ┌─────────────────────┐        ┌───────────────────────────┐   │
│   │    Mobile App        │        │       Desktop App          │   │
│   │  React Native/Expo   │        │  Electron (main + renderer)│   │
│   │                      │        │                            │   │
│   │  • Voice sessions    │        │  • Always-on LiveKit room  │   │
│   │  • Bridge call UI    │        │  • Local tool execution    │   │
│   │  • Supabase Auth SDK │        │  • Supabase Auth SDK       │   │
│   └──────────┬───────────┘        └──────────────┬─────────────┘  │
└──────────────┼──────────────────────────────────┼─────────────────┘
               │  WebRTC + DataChannel             │  WebRTC + DataChannel
               ▼                                   ▼
┌──────────────────────── SERVER LAYER (Ubuntu + RTX 3060) ────────┐
│                                                                    │
│   ┌───────────────────────────────────────────────────────────┐  │
│   │                     LiveKit SFU :7880                      │  │
│   │           WebRTC media routing + DataChannel relay          │  │
│   └──────────────────────────┬────────────────────────────────┘  │
│                               │ room events / job dispatch        │
│                               ▼                                    │
│   ┌───────────────────────────────────────────────────────────┐  │
│   │            Agent Service (Node.js) :8080/health            │  │
│   │        @livekit/agents 1.x — one AgentSession per room     │  │
│   │                                                             │  │
│   │   Silero VAD → whisper-api → OpenAI/Ollama → fish-speech   │  │
│   │   Bridge processor (DataChannel tool call relay)           │  │
│   └──────┬─────────────────┬──────────────────┬───────────────┘  │
│          │                 │                  │                    │
│          ▼                 ▼                  ▼                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐   │
│  │ whisper-api  │  │  OpenAI API  │  │   fish-speech-api     │   │
│  │ Python :8001 │  │   / Ollama   │  │   Python :8002        │   │
│  │ faster-whisper│  │   (LLM)     │  │   Fish Speech 1.5     │   │
│  │ ~2 GB VRAM   │  └──────────────┘  │   ~3 GB VRAM          │   │
│  └──────────────┘                    └──────────────────────┘   │
│                                                                    │
│   ┌───────────────────────────────────────────────────────────┐  │
│   │          API Gateway (Fastify 5) :3000                     │  │
│   │   Verify Supabase JWT · Sign LiveKit tokens                 │  │
│   │   Bridge session orchestration · Device registry (Redis)   │  │
│   └──────────────────────────┬────────────────────────────────┘  │
│                               │                                    │
│              ┌────────────────┴────────────────┐                  │
│              ▼                                  ▼                  │
│   ┌─────────────────────┐          ┌────────────────────┐        │
│   │  Supabase (self-    │          │     Redis 7         │        │
│   │  hosted) :5432/8000 │          │     :6379           │        │
│   │  Auth + DB + Storage│          │  presence · state   │        │
│   └─────────────────────┘          └────────────────────┘        │
│                                                                    │
│   ┌───────────────────────────────────────────────────────────┐  │
│   │                  Nginx (TLS termination) :443              │  │
│   └───────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────┘
```

#### Monorepo layout

```
enjoy-agent/
├── apps/
│   ├── mobile/          # React Native + Expo
│   └── desktop-app/     # Electron + electron-vite
├── packages/
│   ├── shared-types/    # Zod schemas + TypeScript types shared by all packages
│   ├── livekit-utils/   # Room helpers, audio utilities
│   └── voice-protocol/  # DataChannel message schemas
├── services/
│   ├── api-gateway/     # Fastify 5 — token signing + bridge orchestration
│   ├── agent/           # @livekit/agents Node.js worker
│   ├── whisper-api/     # FastAPI — faster-whisper STT (OpenAI-compatible)
│   └── fish-speech-api/ # FastAPI — Fish Speech TTS (OpenAI-compatible)
├── infra/
│   ├── livekit/         # livekit.yaml config
│   ├── nginx/           # nginx.conf + TLS certs
│   └── systemd/         # voiceagent.service
├── supabase/
│   └── migrations/      # Numbered SQL migration files
├── doc/                 # Detailed per-service specs
├── docker-compose.yml   # Development
└── docker-compose.prod.yml # Production
```

---

### Service Communication

#### Room naming convention

```
session:{userId}            # Standard AI voice session (mobile ↔ agent)
desktop:{deviceId}          # Desktop always-on room (agent monitors tools)
bridge:{userId}:{deviceId}  # 3-party bridge room (mobile + desktop + agent)
```

#### Standard voice session (Mobile ↔ AI agent)

```
1.  Mobile        →  POST /api/rooms/join            →  API Gateway
2.  API Gateway   →  signs LiveKit JWT               →  returns { token, url }
3.  Mobile        →  joins LiveKit room "session:{userId}"
4.  LiveKit       →  dispatches job                  →  Agent spawns AgentSession
5.  Agent         →  joins same room as "agent"
6.  Mobile        →  publishes AudioTrack (16 kHz PCM)
7.  Agent         →  Silero VAD detects end of speech
8.  Agent         →  POST /v1/audio/transcriptions   →  whisper-api
9.  Agent         →  streams to OpenAI/Ollama        →  response text
10. Agent         →  POST /v1/audio/speech           →  fish-speech-api
11. Agent         →  publishes AudioTrack            →  Mobile plays AI voice
    (steps 6–11 repeat for each turn)
```

#### Bridge call (Mobile → Desktop → AI agent)

```
1. Mobile   →  POST /api/bridge/initiate { targetDeviceId }  →  API Gateway
2. Gateway  →  DataChannel "bridge:call-request"             →  Desktop
3. Desktop  →  shows incoming call UI
4. Desktop  →  "bridge:call-accepted"
5. Gateway  →  creates room "bridge:{userId}:{deviceId}"
6. Mobile + Desktop both join bridge room
7. Agent joins, manages 3-way audio

   Tool call flow (when AI needs local desktop data):
   a. Agent  →  DataChannel "bridge:tool-call"   →  Desktop
   b. Desktop executes tool (filesystem, sqlite, shell…)
   c. Desktop →  DataChannel "bridge:tool-result" →  Agent
   d. Agent injects result into LLM context → voice response
```

#### Auth flow

```
Client                   Supabase (self-hosted)          API Gateway
  │── supabase.auth.signIn() ──►│                              │
  │◄── JWT (access_token) ──────│                              │
  │                                                             │
  │── POST /api/rooms/join ─────────────────────────────────►  │
  │   Authorization: Bearer <supabase_jwt>                      │
  │                              │◄── verify JWT (SUPABASE_JWT_SECRET)
  │◄── { token, roomUrl } ───────────────────────────────────── │
```

---

### Quick Start (Usage)

#### Prerequisites

- Ubuntu server with NVIDIA GPU (RTX 3060 or better, 12 GB VRAM recommended)
- Docker 24+ + NVIDIA Container Toolkit
- Node.js 20+ and pnpm 9+ on your dev machine
- A domain name with DNS A-record pointing to the server (required for TLS + LiveKit)
- Self-hosted Supabase running on the same machine (`supabase start`)

#### 1. Clone and configure

```bash
git clone https://github.com/your-org/enjoy-agent.git
cd enjoy-agent
cp .env.example .env
# Edit .env — fill in SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
# LIVEKIT_API_KEY, LIVEKIT_API_SECRET, OPENAI_API_KEY, DOMAIN
```

See [doc/03-environment.md](doc/03-environment.md) for every variable.

#### 2. Apply database migrations

```bash
# In Supabase Studio SQL editor, run files in supabase/migrations/ in order
# Or with the Supabase CLI:
supabase db push
```

#### 3. Start all services

```bash
bash scripts/start.sh
# Builds Docker images and starts: nginx, livekit, api-gateway,
# agent, whisper-api, fish-speech-api, redis
```

Verify everything is up:

```bash
bash scripts/verify.sh
```

#### 4. Run the mobile app

```bash
cd apps/mobile
pnpm start            # Expo dev server
# Scan QR with Expo Go, or: pnpm run android / pnpm run ios
```

#### 5. Run the desktop app

```bash
cd apps/desktop-app
pnpm dev              # electron-vite dev mode with HMR
```

---

### Development Guide

#### First-time setup

```bash
# From repo root
pnpm install          # install all workspace deps
pnpm build            # build shared packages (shared-types, livekit-utils, voice-protocol)
```

#### Running services locally (without Docker)

```bash
# API Gateway
cd services/api-gateway && pnpm dev

# Agent
cd services/agent && pnpm dev

# whisper-api (GPU optional — set MOCK_GPU=true for CPU-only dev)
cd services/whisper-api
MOCK_GPU=true PYTHONPATH=$PWD python3 -m uvicorn src.main:app --reload --port 8001

# fish-speech-api
cd services/fish-speech-api
MOCK_GPU=true PYTHONPATH=$PWD python3 -m uvicorn src.main:app --reload --port 8002
```

#### Running tests

```bash
# All TypeScript services at once (Turborepo)
pnpm test

# Single service
cd services/api-gateway && pnpm test
cd services/agent       && pnpm test

# Watch mode
pnpm test --watch
```

Tests follow TDD: test files live in `src/__tests__/` co-located with source. Write the test before implementing.

#### TypeScript rules (enforced)

- `strict: true`, no `any`, no `as unknown as X`
- Runtime validation via `zod` only
- All async functions return explicit `Promise<T>`
- No barrel `index.ts` re-exports — use direct named imports

#### Commit convention

```
feat(agent): add screen-capture tool
fix(mobile): correct AudioSession config for Android
test(api-gateway): add bridge session expiry test
```

Types: `feat` `fix` `test` `docs` `refactor` `chore`

#### Desktop release workflow

The Electron desktop release workflow (`.github/workflows/desktop-release.yml`) publishes artifacts when a `v*` tag is pushed. Add a repository secret named `GH_TOKEN` with permission to create GitHub Releases and upload assets before running the workflow.

Ubuntu/Linux local packaging is supported from the development machine. The local package command builds the renderer and Electron main/preload bundles, then writes the Linux AppImage under `apps/desktop-app/release/<version>/`. The `release/` directory is generated output and is intentionally ignored by git.

Local release checks:

```bash
pnpm --filter @voiceagent/desktop test:unit
pnpm --filter @voiceagent/desktop test:e2e
pnpm --filter @voiceagent/desktop build:local
pnpm --filter @voiceagent/desktop release:dry
```

---

### Deployment Guide

#### Production deployment (single Ubuntu server)

```bash
# On the server
git clone ... && cd enjoy-agent
cp .env.example .env && nano .env          # fill in production values

# TLS certs (Let's Encrypt via certbot, or place certs manually)
# Expected at: infra/nginx/certs/fullchain.pem + privkey.pem

docker compose -f docker-compose.prod.yml up -d --build
```

The production compose file adds: resource limits, restart policies, log rotation, and GPU device reservations for `whisper-api` and `fish-speech-api`.

#### GPU services

`whisper-api` and `fish-speech-api` require `nvidia-container-toolkit`. Verify with:

```bash
docker run --rm --gpus all nvidia/cuda:12.2.0-base-ubuntu22.04 nvidia-smi
```

#### Systemd (optional — auto-restart on reboot)

```bash
sudo cp infra/systemd/voiceagent.service /etc/systemd/system/
sudo systemctl enable --now voiceagent
```

#### Environment variables

| Variable                    | Required | Description                                        |
| --------------------------- | -------- | -------------------------------------------------- |
| `SUPABASE_URL`              | ✅       | Self-hosted Supabase URL                           |
| `SUPABASE_ANON_KEY`         | ✅       | Supabase anon key (public, safe in clients)        |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅       | Service role key (server only — never in clients)  |
| `SUPABASE_JWT_SECRET`       | ✅       | Used by API Gateway to verify Supabase JWTs        |
| `LIVEKIT_URL`               | ✅       | `wss://your-domain.com`                            |
| `LIVEKIT_API_KEY`           | ✅       | LiveKit server API key                             |
| `LIVEKIT_API_SECRET`        | ✅       | LiveKit server API secret                          |
| `OPENAI_API_KEY`            | ✅       | GPT-4o (set to dummy if using Ollama only)         |
| `WHISPER_BASE_URL`          | —        | Default: `http://whisper-api:8001`                 |
| `FISH_SPEECH_BASE_URL`      | —        | Default: `http://fish-speech-api:8002`             |
| `REDIS_URL`                 | —        | Default: `redis://redis:6379`                      |
| `MOCK_GPU`                  | —        | `true` to run Python services without GPU (dev/CI) |

Full list: [doc/03-environment.md](doc/03-environment.md).

---

### Adding a New Service or App

#### Adding a backend service (Python or Node.js)

1. Create `services/your-service/` with a `Dockerfile` and `package.json` / `requirements.txt`.
2. Add the service to `docker-compose.yml` and `docker-compose.prod.yml`.
3. If it exposes an HTTP API the Agent needs, add its base URL to `.env.example` and read it in `services/agent/src/plugins/`.
4. If it has a Turborepo build step, add it to `turbo.json` under `"pipeline"`.
5. Write integration tests before implementing (TDD).

#### Adding a new client app

1. Create `apps/your-app/` with its own `package.json`.
2. Add workspace to `pnpm-workspace.yaml`.
3. Add a `build` task to `turbo.json`.
4. Shared types live in `packages/shared-types/` — import directly, do not duplicate.
5. Auth: use `@supabase/supabase-js`. API calls: attach `supabase.auth.getSession().access_token` as Bearer token.

#### Adding a new LLM tool (desktop)

1. Add a new tool function in `apps/desktop-app/electron/main/tool.executor.ts`.
2. Register it via `llm.tool()` in `services/agent/src/tools/desktop.ts`.
3. Add the tool schema to `packages/shared-types/src/tools.ts`.
4. Write a test in `services/agent/src/__tests__/`.

---

### Debugging

VoiceAgent ships with an AI-driven debug harness designed to be operated by
either a developer or a coding agent. It captures NDJSON logs from every
process, runs the canonical voice-chat scenario under Playwright Electron
with fake media, and matches symptoms against a YAML cookbook of known
causes.

| Command             | Purpose                                                  |
| ------------------- | -------------------------------------------------------- |
| `pnpm debug:doctor` | Synchronous preflight (Docker, LiveKit, GPU, ports, env) |
| `pnpm debug:e2e`    | Full Playwright Electron E2E with NDJSON capture         |
| `pnpm debug:repro`  | Re-run a specific scenario by name                       |
| `pnpm debug:bisect` | `git bisect run pnpm debug:e2e` between two refs         |
| `pnpm debug:clean`  | Prune `.debug/` directories older than 7 days            |

Read the design overview at
[blogs/ai-coding-agent-debug-system/README.md](blogs/ai-coding-agent-debug-system/README.md),
the NDJSON schema at
[blogs/ai-coding-agent-debug-system/ndjson-schema.md](blogs/ai-coding-agent-debug-system/ndjson-schema.md),
and the cookbook at
[docs/debug/cookbook.md](docs/debug/cookbook.md). The companion AI skill
lives at
[`.github/skills/ai-debug-harness/SKILL.md`](.github/skills/ai-debug-harness/SKILL.md).

---

### Roadmap

#### Near-term (next 3–6 months)

- **Voice activity improvements** — replace Silero VAD with a more accurate model; reduce false positives in noisy environments
- **Streaming TTS** — pipe Fish Speech audio chunks directly to LiveKit as they are generated instead of waiting for the full audio buffer
- **Desktop tool expansion** — browser control (Playwright), calendar access, shell command execution with sandboxing
- **Session history** — persist conversation transcripts to Supabase; surfaced in mobile conversation list
- **Mobile background audio** — keep voice session alive when app is backgrounded (iOS Background Modes + Android foreground service)

#### Medium-term (6–12 months)

- **Multi-user bridge** — one AI agent mediates between multiple desktop devices simultaneously
- **Local LLM (first-class)** — Ollama integration promoted from fallback to primary option; model selector in UI
- **Web app** (`apps/web/`) — lightweight browser client for users without mobile/desktop installed
- **Plugin system** — third-party tool packages installable by desktop app (npm install pattern)
- **Voice cloning** — Fish Speech's zero-shot cloning for personalised TTS voice

#### Long-term direction

- Edge deployment — agent runs on-device (phone / desktop) for fully offline operation
- Multi-modal input — screen sharing + vision model for "what am I looking at?" queries
- Agent-to-agent communication — multiple specialised agents collaborating in one room

---

### FAQ

**Q: Do I need a GPU?**  
A: For production use, yes — faster-whisper and Fish Speech both benefit significantly from GPU acceleration. For development, set `MOCK_GPU=true` in `.env` to run stub implementations on CPU.

**Q: Can I use a cloud GPU instead of local hardware?**  
A: Yes. Point `WHISPER_BASE_URL` and `FISH_SPEECH_BASE_URL` to any OpenAI-compatible STT/TTS endpoint. The agent service itself runs on CPU.

**Q: Can I swap OpenAI for a local LLM?**  
A: Yes. Set `OPENAI_BASE_URL` to your Ollama endpoint (e.g. `http://localhost:11434/v1`) and `OPENAI_API_KEY` to `ollama`. The `@livekit/agents-plugin-openai` package handles the rest.

**Q: How is auth handled? Do I need to manage JWTs?**  
A: No. Clients authenticate directly with Supabase Auth. The Supabase-issued JWT is reused as the Bearer token for API Gateway calls — no separate token issuance. See [doc/10-supabase.md](doc/10-supabase.md).

**Q: Why is Prisma not used?**  
A: Supabase provides the database. The `@supabase/supabase-js` client with typed query builders replaces Prisma. Schema changes go in `supabase/migrations/` as SQL files.

**Q: Why not use Supabase Realtime for device presence?**  
A: Supabase Realtime is not designed for sub-60-second TTL-based presence. Redis TTL keys are the correct tool — a device is "online" as long as its key hasn't expired.

**Q: How do I add Chinese language support to the LLM?**  
A: Nothing special is required. GPT-4o and Ollama (Qwen, etc.) handle Chinese natively. Fish Speech 1.5 produces high-quality Mandarin TTS without any extra configuration.

**Q: What happens if whisper-api or fish-speech-api goes down?**  
A: The agent session will fail to complete a turn. There is no automatic fallback in the current MVP. Add retry logic in `services/agent/src/plugins/whisper-stt.ts` and `fish-tts.ts` for production resilience.

**Q: Can multiple users use the platform simultaneously?**  
A: Yes. Each voice session runs in its own LiveKit room with a dedicated `AgentSession`. GPU capacity is the practical limit (~4–6 concurrent sessions on RTX 3060).

---

### Appendix

#### Reference documentation

- [LiveKit Agents (Node.js)](https://docs.livekit.io/agents/overview/) — agent framework used in `services/agent/`
- [LiveKit Client SDK](https://docs.livekit.io/client-sdk-js/) — used in Electron renderer and React Native
- [Supabase Self-Hosting](https://supabase.com/docs/guides/self-hosting) — auth, database, storage
- [faster-whisper](https://github.com/SYSTRAN/faster-whisper) — CTranslate2-based Whisper implementation
- [Fish Speech](https://github.com/fishaudio/fish-speech) — bilingual TTS model
- [electron-vite](https://electron-vite.org/) — Vite-based Electron build tool
- [Expo Router](https://docs.expo.dev/router/introduction/) — file-based navigation for React Native
- [Fastify](https://fastify.dev/) — Node.js HTTP framework used in API Gateway
- [Turborepo](https://turbo.build/repo) — monorepo build system

#### Related open-source projects

| Project                                                   | Relation                                                                                      |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [livekit/agents](https://github.com/livekit/agents)       | Core agent framework (Python); the Node.js port (`@livekit/agents`) is what this project uses |
| [openai-whisper](https://github.com/openai/whisper)       | Original Whisper model; faster-whisper is a quantised reimplementation                        |
| [ollama](https://github.com/ollama/ollama)                | Local LLM runtime; optional LLM backend                                                       |
| [supabase/supabase](https://github.com/supabase/supabase) | Self-hosted Supabase stack                                                                    |

#### Internal documentation

| File                                                                     | Contents                                                   |
| ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| [doc/01-architecture.md](doc/01-architecture.md)                         | Full system diagram, data flows, GPU allocation            |
| [doc/02-monorepo.md](doc/02-monorepo.md)                                 | Directory structure, package names, Turborepo config       |
| [doc/03-environment.md](doc/03-environment.md)                           | All environment variables and secrets                      |
| [doc/04-backend.md](doc/04-backend.md)                                   | API Gateway + Agent service specs                          |
| [doc/05-mobile.md](doc/05-mobile.md)                                     | React Native app spec                                      |
| [doc/06-desktop.md](doc/06-desktop.md)                                   | Electron app spec                                          |
| [doc/07-09-infra-testing-openapi.md](doc/07-09-infra-testing-openapi.md) | Docker, Nginx, testing strategy, OpenAPI spec              |
| [doc/10-supabase.md](doc/10-supabase.md)                                 | Supabase integration — overrides auth/DB in all other docs |
