## Context

VoiceAgent is a TypeScript monorepo with four core services:

- `services/api-gateway` — Fastify 5 REST gateway (Node.js)
- `services/agent` — LiveKit AI voice agent (Node.js)
- `services/whisper-api` — faster-whisper STT server (Python)
- `services/fish-speech-api` — Fish Speech TTS server (Python)

Service skeletons and route implementations exist. Key gaps:

- `Dockerfile.gpu` for both Python services is empty (placeholder comment only)
- Python services have no test files
- `fish-speech-api/tts.py` real synthesis raises `NotImplementedError` (needs Fish Speech library integration)
- Docker Compose volumes use named volumes; production needs host bind-mounts at `/home/cogito/Desktop/Workshop/ai_data/enjoy-agent`
- No operational docs in `blogs/`

Host constraints: Ubuntu + RTX 3060, Docker with NVIDIA runtime available, data root at `/home/cogito/Desktop/Workshop/ai_data/enjoy-agent`.

## Goals / Non-Goals

**Goals:**

- Each service passes its full test suite locally before containerisation
- Production-grade `Dockerfile.gpu` for whisper-api and fish-speech-api (CUDA 12, PyTorch 2.4)
- Production `Dockerfile` improvements for api-gateway and agent (health-check, non-root user)
- `docker-compose.yml` updated for local dev with bind-mount paths under the host data dir
- `docker-compose.prod.yml` updated with the same bind-mounts and GPU delegation
- One markdown doc per service in `blogs/` covering: resources, usage, dev, debugging, deployment, FAQs
- Nginx: configuration docs only (no code changes — cloud-deployed)

**Non-Goals:**

- Mobile / desktop client code
- Custom JWT issuance (Supabase Auth handles auth)
- Prisma integration (Supabase client used directly)
- Moshi, Pipecat, PostgreSQL container
- Email verification or advanced auth flows

## Decisions

### D1 — Fish Speech integration uses `fish-speech` Python package

Fish Speech 1.5 is installable via `pip install fish-speech`. The `synthesize()` function will call `fish_speech.inference` with a default reference audio. `MOCK_GPU=true` path returns silence WAV for tests.

**Alternative**: Shell-out to `fish_speech` CLI — rejected (too brittle, hard to test).

### D2 — Python tests use pytest + httpx AsyncClient

`pytest` + `pytest-asyncio` + `httpx` (ASGI test client) is the standard for FastAPI. `MOCK_GPU=true` is set in tests so no GPU is needed.

**Alternative**: `unittest` — rejected (less ergonomic for async FastAPI routes).

### D3 — GPU Dockerfiles extend NVIDIA CUDA base images

`nvcr.io/nvidia/cuda:12.1.1-cudnn8-runtime-ubuntu22.04` for both Python services. PyTorch installed via pip with `--index-url https://download.pytorch.org/whl/cu121`.

**Alternative**: Build from `python:3.11-slim` and install CUDA toolkit — rejected (larger image, more failure points).

### D4 — Host bind-mounts for model files

Model weights are large (>1 GB each) and must persist across container restarts. Named Docker volumes are replaced with host bind-mounts at:

- Whisper: `/home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models/whisper`
- Fish Speech: `/home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models/fish-speech`
- Redis: `/home/cogito/Desktop/Workshop/ai_data/enjoy-agent/redis`

**Alternative**: Named volumes — rejected (cannot inspect/backup models easily).

### D5 — api-gateway containers run as non-root

`Dockerfile` adds a `node` user (uid 1000) and switches to it in the runner stage for security hardening.

### D6 — Nginx is cloud-deployed; only docs provided

Nginx config already exists in `infra/nginx/`. Only a `blogs/nginx.md` usage doc is produced — no code changes.

## Risks / Trade-offs

- [Fish Speech model download] Model download at container start is slow (~2 GB). → Mitigation: Dockerfile pre-loads nothing; operators mount pre-downloaded models.
- [CUDA version lock] CUDA 12.1 is pinned. RTX 3060 driver must be ≥ 525. → Mitigation: documented in deployment guide.
- [api-gateway Redis coupling] SSE event routing depends on Redis pub/sub; Redis failure = SSE breaks. → Mitigation: /health endpoint reports Redis status; monitoring alert on Redis down.
- [faster-whisper audio format] `transcribe_audio` assumes PCM int16 input. WAV container bytes (with header) would silently produce garbled output. → Mitigation: accept multipart upload, let faster-whisper handle format detection via soundfile.
