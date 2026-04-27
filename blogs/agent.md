# LiveKit Agent — Production Guide

> **AI Coding Tool**: The agent is a Node.js `@livekit/agents` worker. It joins LiveKit rooms, runs voice sessions (Whisper STT → LLM → Fish Speech TTS), and optionally bridges mobile ↔ desktop using data channel tools. It does not expose an HTTP port.

---

## Resources Required

| Resource        | Requirement                                                           |
| --------------- | --------------------------------------------------------------------- |
| Runtime         | Node.js 22 LTS                                                        |
| LiveKit         | Self-hosted server (shared with api-gateway)                          |
| Whisper API     | Running whisper-api service (`WHISPER_API_URL`)                       |
| Fish Speech API | Running fish-speech-api service (`FISH_SPEECH_API_URL`)               |
| LLM             | OpenAI-compatible API (`OPENAI_API_KEY` + optional `OPENAI_BASE_URL`) |
| Memory          | ~512 MB                                                               |
| Network         | Must reach LiveKit, whisper-api, fish-speech-api                      |

**Required environment variables** (set in `.env`):

| Variable              | Description                                              |
| --------------------- | -------------------------------------------------------- |
| `LIVEKIT_URL`         | LiveKit WebSocket URL (`ws://livekit:7880` in Docker)    |
| `LIVEKIT_API_KEY`     | LiveKit API key (same as api-gateway)                    |
| `LIVEKIT_API_SECRET`  | LiveKit API secret (same as api-gateway)                 |
| `WHISPER_API_URL`     | whisper-api base URL (`http://whisper-api:8001`)         |
| `FISH_SPEECH_API_URL` | fish-speech-api base URL (`http://fish-speech-api:8002`) |
| `OPENAI_API_KEY`      | For LLM only (GPT-4o or compatible)                      |
| `OPENAI_BASE_URL`     | Optional — override for local/compatible LLM server      |
| `WHISPER_API_KEY`     | Optional — if whisper-api has auth enabled               |
| `FISH_SPEECH_API_KEY` | Optional — if fish-speech-api has auth enabled           |

---

## How It Works

```
Mobile/Desktop client (LiveKit room)
       │ WebRTC audio
       ▼
  LiveKit Server
       │ audio track
       ▼
  Agent Worker (this service)
       ├─► Silero VAD         — detects speech start/end
       ├─► Whisper STT        — POST /v1/audio/transcriptions
       ├─► GPT-4o LLM         — generates response
       ├─► Fish Speech TTS    — POST /v1/audio/speech
       └─► LiveKit audio      — plays back to client
```

For bridge sessions (mobile ↔ desktop), the agent additionally:

- Receives `bridge:*` data channel messages from the desktop app
- Exposes desktop control tools (click, type, screenshot) to the LLM
- Forwards LLM-generated tool calls to the desktop app via data channel

---

## How to Develop

### Local setup

```bash
cd services/agent

# Install dependencies
pnpm install

# Set environment variables
# In repo root .env:
LIVEKIT_URL=ws://localhost:7880
LIVEKIT_API_KEY=devkey
LIVEKIT_API_SECRET=devsecret
WHISPER_API_URL=http://localhost:8001
FISH_SPEECH_API_URL=http://localhost:8002
OPENAI_API_KEY=sk-...

# Start required services (from repo root)
docker compose up livekit whisper-api fish-speech-api -d

# Start agent in dev mode
pnpm dev
```

The agent connects to LiveKit and waits for rooms to join. It auto-accepts jobs dispatched by the api-gateway.

### Run tests

```bash
cd services/agent
pnpm test
```

All 13 tests should pass. Tests mock `@livekit/agents`, `@livekit/agents-plugin-openai`, and `@livekit/agents-plugin-silero`.

---

## How to Debug

### View logs

```bash
# Local
pnpm dev  # logs to stdout

# Docker
docker logs -f enjoy-agent-agent-1
```

### Common issues

| Symptom                           | Cause                       | Fix                                                    |
| --------------------------------- | --------------------------- | ------------------------------------------------------ |
| `LIVEKIT_URL not set`             | Missing env var             | Verify `.env` has `LIVEKIT_URL`                        |
| `WHISPER_API_URL not set`         | Missing env var             | Set `WHISPER_API_URL=http://whisper-api:8001`          |
| Agent joins but produces no audio | Fish Speech not running     | Check fish-speech-api health                           |
| Agent does not transcribe         | Whisper not running         | Check whisper-api health                               |
| `createFishTTS error`             | Wrong `FISH_SPEECH_API_URL` | Verify URL and that fish-speech-api responds           |
| Bridge tools not working          | Desktop app not connected   | Check desktop LiveKit connection and `bridge:*` events |

### Test individual services

```bash
# Check whisper-api
curl http://localhost:8001/health | jq

# Check fish-speech-api
curl http://localhost:8002/health | jq

# Check LiveKit
curl http://localhost:7880/
```

---

## How to Deploy

### Prerequisites

```bash
# .env with all required variables
cp .env.example .env
# Fill: LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET,
#       WHISPER_API_URL, FISH_SPEECH_API_URL, OPENAI_API_KEY
```

### Build production image

```bash
# From repo root (needs monorepo context for packages/)
docker build -f services/agent/Dockerfile -t voiceagent/agent:latest .
```

### Run standalone (test)

```bash
docker run --rm \
  --env-file .env \
  -e LIVEKIT_URL=ws://host.docker.internal:7880 \
  -e WHISPER_API_URL=http://host.docker.internal:8001 \
  -e FISH_SPEECH_API_URL=http://host.docker.internal:8002 \
  voiceagent/agent:latest
```

### Run via docker compose

```bash
# Dev:
docker compose up agent

# Production:
docker compose -f docker-compose.prod.yml up agent
```

The agent starts, connects to LiveKit, and waits for sessions. It auto-scales via LiveKit's worker dispatch — run multiple agent containers for higher concurrency.

---

## FAQs

**Q: How many concurrent sessions can one agent handle?**  
A: By default one agent process handles one session at a time. Run multiple agent containers to increase concurrency; LiveKit automatically distributes sessions.

**Q: Can I use a different LLM?**  
A: Yes — set `OPENAI_BASE_URL` to any OpenAI-compatible API (e.g., Ollama, LM Studio). The agent uses `@livekit/agents-plugin-openai`.

**Q: What is Silero VAD?**  
A: Voice Activity Detection — a lightweight neural model that detects when someone starts/stops speaking. Loaded in the `prewarm` hook for fast startup.

**Q: How do I add a new tool for desktop control?**  
A: Add a new `llm.DefinedTool` in `services/agent/src/tools/desktop.ts` and register it in `createDesktopTools()`.

**Q: Does the agent store conversation history?**  
A: Yes — `ChatContext` accumulates messages for the duration of the session. History is reset when the session ends.

---

## References

- [@livekit/agents docs](https://docs.livekit.io/agents/)
- [@livekit/agents-plugin-openai](https://github.com/livekit/agents)
- [Silero VAD](https://github.com/snakers4/silero-vad)
- [LiveKit server](https://docs.livekit.io/)
