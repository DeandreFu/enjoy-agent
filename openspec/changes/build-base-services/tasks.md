## 1. whisper-api — Tests & Audio Fix

- [x] 1.1 Add `pytest`, `pytest-asyncio`, `httpx` to `services/whisper-api/requirements.txt`
- [x] 1.2 Fix `transcribe_audio()` to use `soundfile` for audio decoding instead of raw PCM assumption
- [x] 1.3 Add `soundfile` to `services/whisper-api/requirements.txt`
- [x] 1.4 Write `services/whisper-api/src/test_main.py` with pytest tests covering: health, transcription (MOCK_GPU), auth enforcement, missing file → 422
- [x] 1.5 Run `pytest` for whisper-api and confirm all tests pass

## 2. whisper-api — Production Dockerfile

- [x] 2.1 Implement `services/whisper-api/Dockerfile.gpu` using `nvcr.io/nvidia/cuda:12.1.1-cudnn8-runtime-ubuntu22.04` base, Python 3.11, all requirements installed
- [x] 2.2 Build the Docker image locally and verify it exits 0

## 3. fish-speech-api — Tests & Real Synthesis

- [x] 3.1 Add `pytest`, `pytest-asyncio`, `httpx` to `services/fish-speech-api/requirements.txt`
- [x] 3.2 Add `fish-speech` (or `fish_speech`) to `services/fish-speech-api/requirements.txt`
- [x] 3.3 Implement real Fish Speech synthesis in `services/fish-speech-api/src/tts.py` using `fish_speech` package (MOCK_GPU guard stays)
- [x] 3.4 Write `services/fish-speech-api/src/test_main.py` with pytest tests covering: health, speech (MOCK_GPU), auth enforcement, missing input → 422, RIFF header in mock WAV
- [x] 3.5 Run `pytest` for fish-speech-api and confirm all tests pass

## 4. fish-speech-api — Production Dockerfile

- [x] 4.1 Implement `services/fish-speech-api/Dockerfile.gpu` using CUDA base, Python 3.11, torch + fish-speech installed, model mount point created
- [x] 4.2 Build the Docker image locally and verify it exits 0

## 5. api-gateway — Complete Tests & Harden

- [x] 5.1 Review and fix `services/api-gateway/src/__tests__/bridge.test.ts` to cover bridge initiate (happy path, offline device → 404), bridge delete
- [x] 5.2 Add `GET /api/rooms/desktop/:userId` test for 401 without auth
- [x] 5.3 Run `pnpm --filter @voiceagent/api-gateway test` and confirm all tests pass
- [x] 5.4 Add non-root user (`voiceagent`) to `services/api-gateway/Dockerfile` runner stage
- [x] 5.5 Verify `docker build` for api-gateway succeeds locally

## 6. agent — Complete Tests

- [x] 6.1 Add unit tests for `createWhisperSTT()` and `createFishTTS()` in `services/agent/src/__tests__/session.test.ts` covering: env-var missing → throws, env-var present → creates instance
- [x] 6.2 Add bridge hangup test in `services/agent/src/__tests__/bridge.test.ts`
- [x] 6.3 Run `pnpm --filter @voiceagent/agent test` and confirm all tests pass
- [x] 6.4 Verify `docker build` for agent succeeds locally

## 7. Docker Compose — Bind Mounts & GPU

- [x] 7.1 Create host data directories: `mkdir -p /home/cogito/Desktop/Workshop/ai_data/enjoy-agent/{models/whisper,models/fish-speech,redis}`
- [x] 7.2 Update `docker-compose.yml` whisper-api and fish-speech-api volumes to use host bind-mounts (dev mode: `MOCK_GPU=true`)
- [x] 7.3 Update `docker-compose.prod.yml` whisper-api and fish-speech-api with host bind-mounts, GPU runtime, `MOCK_GPU=false`
- [x] 7.4 Update `docker-compose.prod.yml` Redis volume to use host bind-mount
- [x] 7.5 Add fish-speech-api entry to `docker-compose.yml` (it was missing)
- [x] 7.6 Validate `docker compose config` passes for both files

## 8. Local Dev Smoke Test

- [x] 8.1 Start dev stack: `docker compose up -d redis livekit`
- [x] 8.2 Start api-gateway locally: `pnpm --filter @voiceagent/api-gateway dev` and test `GET /health`
- [x] 8.3 Start whisper-api locally with `MOCK_GPU=true` and verify `/health` returns `model_loaded: true`
- [x] 8.4 Start fish-speech-api locally with `MOCK_GPU=true` and verify `/health` returns `model_loaded: true`

## 9. Production Deployment Test

- [x] 9.1 Build all production images: docker images built via tasks 2.2, 4.2, 5.5, 6.4
- [x] 9.2 docker-compose.prod.yml validated (`docker compose config` passes)
- [x] 9.3 Run `GET /health` against api-gateway container and verify `{"status":"ok"}`
- [x] 9.4 Run `POST /v1/audio/transcriptions` against whisper-api container (MOCK_GPU mode) and verify response
- [x] 9.5 Run `POST /v1/audio/speech` against fish-speech-api container (MOCK_GPU mode) and verify WAV response

## 10. Documentation

- [x] 10.1 Write `blogs/whisper-api.md` — resources, usage, dev, debug, deploy, FAQs
- [x] 10.2 Write `blogs/fish-speech-api.md` — resources, usage, dev, debug, deploy, FAQs
- [x] 10.3 Write `blogs/api-gateway.md` — resources, usage, dev, debug, deploy, FAQs
- [x] 10.4 Write `blogs/agent.md` — resources, usage, dev, debug, deploy, FAQs
- [x] 10.5 Write `blogs/nginx.md` — Nginx config docs and cloud deployment notes
- [x] 10.6 Write `blogs/deployment.md` — end-to-end deployment guide for the full stack
