## Why

The VoiceAgent monorepo has service skeletons in place but none are fully production-ready: missing complete unit tests, no validated Docker images, and no operational documentation. We need to harden each service end-to-end so the platform can run reliably in both development and production.

## What Changes

- **whisper-api**: Complete `transcribe.py` implementation with faster-whisper, add tests, produce GPU-accelerated production Docker image
- **fish-speech-api**: Complete `tts.py` implementation with Fish Speech, add tests, produce GPU-accelerated production Docker image
- **api-gateway**: Complete all route handlers, pass full unit-test suite, produce production Docker image
- **agent**: Complete LiveKit agent with STT/TTS plugin wiring, pass unit tests, produce production Docker image
- Production `docker-compose.yml` updated with verified bind-mount paths under `/home/cogito/Desktop/Workshop/ai_data/enjoy-agent`
- Nginx: configuration docs only (deployed on cloud)

## Capabilities

### New Capabilities

- `whisper-api`: OpenAI-compatible `/v1/audio/transcriptions` endpoint backed by faster-whisper on CUDA; containerised with GPU support
- `fish-speech-api`: OpenAI-compatible `/v1/audio/speech` endpoint backed by Fish Speech on CUDA; containerised with GPU support
- `api-gateway`: Fastify 5 REST gateway — LiveKit token signing, device registry, bridge orchestration, SSE events, JWT auth
- `livekit-agent`: LiveKit Python/Node agent that wires STT (whisper-api) + LLM + TTS (fish-speech-api) into a real-time voice pipeline

### Modified Capabilities

<!-- none -->

## Impact

- `services/whisper-api/` — implementation + Dockerfile.gpu finalised
- `services/fish-speech-api/` — implementation + Dockerfile.gpu finalised
- `services/api-gateway/` — routes, plugins, tests, Dockerfile finalised
- `services/agent/` — agent wiring, tests, Dockerfile finalised
- `docker-compose.yml` / `docker-compose.prod.yml` — verified volume mounts
- `blogs/` — per-service production documentation added
- Nginx config documented (no code changes to infra/nginx — cloud-deployed)
