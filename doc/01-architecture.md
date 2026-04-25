# doc/01-architecture.md — System Architecture

> AI Coding Tool: This document defines the full system. Refer back here whenever you need to understand how components connect.

---

## System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        CLIENT LAYER                             │
│                                                                 │
│  ┌──────────────────┐              ┌──────────────────────────┐ │
│  │   Mobile App     │              │      Desktop App         │ │
│  │  (React Native)  │              │      (Electron)          │ │
│  │                  │              │                          │ │
│  │ • Voice session  │              │ • Voice session          │ │
│  │ • Bridge call UI │              │ • Always-on LiveKit room │ │
│  │ • Desktop select │              │ • Workspace tool exec    │ │
│  └────────┬─────────┘              └───────────┬──────────────┘ │
└───────────┼────────────────────────────────────┼────────────────┘
            │  WebRTC (LiveKit)                  │  WebRTC (LiveKit)
            │  + DataChannel                     │  + DataChannel
┌───────────┼────────────────────────────────────┼────────────────┐
│           │        SERVER LAYER (Ubuntu)        │                │
│           ▼                                     ▼                │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    LiveKit SFU                          │   │
│  │              (WebRTC media routing)                     │   │
│  └───────────────────────┬─────────────────────────────────┘   │
│                          │ Room events                          │
│                          ▼                                      │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              Agent Service (Node.js)                    │   │
│  │          @livekit/agents 1.x + TypeScript               │   │
│  │                                                         │   │
│  │  AgentSession per room:                                 │   │
│  │    VAD (Silero) → STT → LLM → TTS                      │   │
│  │    Bridge processor (tool call relay)                   │   │
│  └──────┬──────────────┬───────────────┬───────────────────┘   │
│         │              │               │                        │
│         ▼              ▼               ▼                        │
│  ┌────────────┐ ┌────────────┐ ┌────────────────────────────┐  │
│  │  Whisper   │ │  OpenAI /  │ │     Fish Speech 1.5        │  │
│  │  HTTP API  │ │  Ollama    │ │     HTTP API               │  │
│  │  (GPU)     │ │  (LLM)     │ │     (GPU)                  │  │
│  └────────────┘ └────────────┘ └────────────────────────────┘  │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              API Gateway (Fastify 5)                    │   │
│  │  Auth · Room tokens · Bridge sessions · Device registry │   │
│  └──────────────────────┬──────────────────────────────────┘   │
│                          │                                       │
│              ┌───────────┴───────────┐                          │
│              ▼                       ▼                           │
│  ┌────────────────────┐  ┌─────────────────────┐               │
│  │   PostgreSQL 16    │  │      Redis 7         │               │
│  │   (Prisma ORM)     │  │  (sessions, presence)│               │
│  └────────────────────┘  └─────────────────────┘               │
└──────────────────────────────────────────────────────────────────┘
```

---

## Service Inventory

| Service | Language | Port | Docker image |
|---------|----------|------|--------------|
| `nginx` | — | 80, 443 | nginx:1.27-alpine |
| `livekit` | — | 7880/7881/7882 | livekit/livekit-server:v1.7 |
| `api-gateway` | TypeScript/Node.js | 3000 (internal) | built from services/api-gateway |
| `agent` | TypeScript/Node.js | 8080 (internal health only) | built from services/agent |
| `whisper-api` | Python | 8001 (internal) | built from services/whisper-api |
| `fish-speech-api` | Python | 8002 (internal) | built from services/fish-speech-api |
| `postgres` | — | 5432 (internal) | postgres:16-alpine |
| `redis` | — | 6379 (internal) | redis:7-alpine |

---

## Data Flow: Standard Voice Session (Mobile ↔ AI)

```
1. Mobile app → POST /api/rooms/join → API Gateway
2. API Gateway → issues LiveKit JWT → returns { token, url }
3. Mobile → connects to LiveKit room: "session:{userId}"
4. LiveKit dispatches job → Agent service spawns AgentSession
5. Agent joins same room as RemoteParticipant identity="agent"
6. Mobile publishes AudioTrack (mic, 16kHz PCM)
7. Agent receives audio → Silero VAD detects speech end
8. Agent → HTTP POST to whisper-api → transcript text
9. Agent → OpenAI GPT-4o (streaming) → response text
10. Agent → HTTP POST to fish-speech-api → audio stream
11. Agent publishes AudioTrack → Mobile plays AI voice
12. Steps 6-11 repeat for conversation turns
```

## Data Flow: Bridge Call (Mobile → Desktop → AI)

```
1. Mobile → POST /api/bridge/initiate { targetDeviceId }
2. API Gateway → sends LiveKit DataChannel msg to Desktop
3. Desktop receives "bridge:call-request" → shows incoming call UI
4. Desktop accepts → "bridge:call-accepted"
5. API Gateway → creates room "bridge:{userId}:{deviceId}"
6. Mobile + Desktop both join bridge room
7. Agent joins bridge room, manages 3-way audio
8. When AI needs desktop data:
   a. Agent → DataChannel "bridge:tool-call" → Desktop
   b. Desktop executes tool locally (filesystem, LLM, etc.)
   c. Desktop → DataChannel "bridge:tool-result" → Agent
   d. Agent injects result into LLM context → voice response
```

---

## LiveKit Room Naming Convention

```
session:{userId}                  # Standard AI voice session
desktop:{deviceId}                # Desktop always-on room
bridge:{userId}:{deviceId}        # 3-party bridge room
```

These names are constants. Define them in `packages/shared-types/src/constants.ts`.

---

## Agent Service: Worker Model

`@livekit/agents` uses a **Worker + Job** model:

- **Worker process**: Long-running Node.js process, registered with LiveKit server
- **Job**: Spawned per room when a participant joins. Each Job is an `AgentSession`
- **Prewarm**: VAD model (Silero) is loaded once at worker startup, shared across Jobs

This means the Agent service does NOT have a traditional HTTP server — it connects outbound to LiveKit and waits for dispatch. The only HTTP it exposes is a `/health` endpoint for Docker health checks.

---

## GPU Resource Allocation (RTX 3060 12GB)

```
whisper-api (faster-whisper large-v3 int8):  ~2GB VRAM
fish-speech-api (Fish Speech 1.5):           ~3GB VRAM
Headroom / OS:                               ~2GB VRAM
Available for future models:                 ~5GB VRAM

Max concurrent whisper sessions:  ~4-6
Max concurrent TTS sessions:      ~3-4
```

The Agent service (Node.js) runs on CPU — it is the orchestrator, not the GPU worker.
