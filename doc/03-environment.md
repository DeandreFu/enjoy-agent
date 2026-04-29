# doc/03-environment.md — Environment Variables & External Services

> AI Coding Tool: Generate `.env.example` from this document. Never hardcode any value listed here.
> Developer: Fill in all values in `.env` before running `scripts/start.sh`.

---

## `.env.example` (generate this file at repo root)

```bash
# ═══════════════════════════════════════════════
# DEVELOPER MUST FILL IN ALL VALUES BELOW
# Copy this file to .env before running start.sh
# ═══════════════════════════════════════════════

# ── Server ─────────────────────────────────────
NODE_ENV=production
SERVER_DOMAIN=your.domain.com          # e.g. voice.example.com

# ── PostgreSQL ──────────────────────────────────
DB_USER=voiceagent
DB_PASSWORD=CHANGE_ME_strong_password_here
DATABASE_URL=postgresql://voiceagent:CHANGE_ME_strong_password_here@postgres:5432/voiceagent

# ── Redis ───────────────────────────────────────
REDIS_PASSWORD=CHANGE_ME_redis_password
REDIS_URL=redis://:CHANGE_ME_redis_password@redis:6379

# ── LiveKit ─────────────────────────────────────
# Generate with: openssl rand -hex 16
LIVEKIT_API_KEY=CHANGE_ME_api_key
# Generate with: openssl rand -hex 32
LIVEKIT_API_SECRET=CHANGE_ME_api_secret_min_32_chars
LIVEKIT_URL=wss://your.domain.com/livekit
LIVEKIT_INTERNAL_URL=ws://livekit:7880    # internal Docker network URL

# ── JWT ─────────────────────────────────────────
# Generate with: openssl rand -hex 32
JWT_SECRET=CHANGE_ME_jwt_secret_min_64_chars

# ── OpenAI (LLM + fallback STT/TTS) ─────────────
OPENAI_API_KEY=sk-...

# ── Whisper API (self-hosted) ────────────────────
# Points to the whisper-api Docker service
WHISPER_API_URL=http://whisper-api:8001
WHISPER_LANGUAGE=zh                    # default STT language for Chinese voice sessions
WHISPER_API_KEY=internal-key-change-me   # shared secret between services

# ── Fish Speech API (self-hosted) ────────────────
FISH_SPEECH_API_URL=http://fish-speech-api:8002
FISH_SPEECH_API_KEY=internal-key-change-me

# ── GPU ─────────────────────────────────────────
CUDA_VISIBLE_DEVICES=0
TORCH_CUDA_ARCH_LIST=8.6    # RTX 3060 = Ampere sm_86

# ── Agent ────────────────────────────────────────
# Default LLM model for agent sessions
AGENT_LLM_MODEL=gpt-4o
# Default voice for Fish Speech
AGENT_TTS_VOICE=default
# Max tool call timeout (ms)
AGENT_TOOL_TIMEOUT_MS=10000

# ── Desktop App (Electron) ───────────────────────
# Set by each desktop installation, not by server
VITE_API_BASE_URL=https://your.domain.com/api
VITE_LIVEKIT_URL=wss://your.domain.com/livekit

# ── Mobile App (Expo) ────────────────────────────
EXPO_PUBLIC_API_BASE_URL=https://your.domain.com/api
EXPO_PUBLIC_LIVEKIT_URL=wss://your.domain.com/livekit
```

---

## External Services Checklist

### Required Before Start

| Service         | How to Get                            | Where Used               |
| --------------- | ------------------------------------- | ------------------------ |
| Domain name     | Any registrar (e.g. Cloudflare)       | SSL, LiveKit WebSocket   |
| SSL certificate | `certbot --nginx` or Cloudflare proxy | Nginx                    |
| OpenAI API key  | platform.openai.com                   | Agent LLM + fallback STT |

### Self-Hosted (on Ubuntu server, Docker manages these)

| Service         | Setup          | Notes                                            |
| --------------- | -------------- | ------------------------------------------------ |
| LiveKit SFU     | Docker Compose | Config in `services/livekit-server/livekit.yaml` |
| faster-whisper  | Docker (GPU)   | Model auto-downloads on first start (~3GB)       |
| Fish Speech 1.5 | Docker (GPU)   | Model auto-downloads on first start (~4GB)       |
| PostgreSQL      | Docker         | Data persisted in named volume                   |
| Redis           | Docker         | Data persisted in named volume                   |

### Optional (for scale)

| Service    | When Needed                            | Alternative    |
| ---------- | -------------------------------------- | -------------- |
| Ollama     | If you want local LLM (no OpenAI cost) | OpenAI API     |
| ElevenLabs | If Fish Speech quality insufficient    | Fish Speech    |
| Deepgram   | If Whisper accuracy insufficient       | faster-whisper |

---

## How Env Vars Reach Each Service

```
docker-compose.prod.yml
  ├── api-gateway:   DATABASE_URL, REDIS_URL, LIVEKIT_*, JWT_SECRET
  ├── agent:         LIVEKIT_*, OPENAI_API_KEY, WHISPER_API_*, FISH_SPEECH_API_*, AGENT_*
  ├── whisper-api:   WHISPER_API_KEY, CUDA_VISIBLE_DEVICES
  └── fish-speech:   FISH_SPEECH_API_KEY, CUDA_VISIBLE_DEVICES

apps/mobile (Expo):
  └── EXPO_PUBLIC_* vars are baked in at build time

apps/desktop (Electron):
  └── VITE_* vars are baked in at build time via electron-vite
      Desktop-specific secrets (deviceId) stored in electron-store (encrypted)
```

---

## [HUMAN CHECKPOINT 1]

> **Stop here. Ask the developer:**
> "Have you filled in all values in `.env`? Specifically:
>
> - SERVER_DOMAIN (with valid DNS)
> - DB_PASSWORD, REDIS_PASSWORD, JWT_SECRET (all unique, strong)
> - LIVEKIT_API_KEY and LIVEKIT_API_SECRET (generated with openssl)
> - OPENAI_API_KEY
>
> Type 'yes' to continue, or provide the values you're missing."
