# fish-speech-api — Production Guide

> **AI Coding Tool**: This service exposes `POST /v1/audio/speech` compatible with the OpenAI TTS API. It wraps [Fish Speech](https://github.com/fishaudio/fish-speech) for GPU-accelerated text-to-speech synthesis. Set `MOCK_GPU=true` for CPU/test environments (returns silence WAV).

---

## Resources Required

| Resource      | Requirement                                                                                   |
| ------------- | --------------------------------------------------------------------------------------------- |
| GPU           | NVIDIA RTX 3060 (or any CUDA 12.1-capable GPU, driver ≥ 525)                                  |
| VRAM          | ~4 GB for Fish Speech model                                                                   |
| RAM           | 8 GB minimum                                                                                  |
| Disk          | ~2 GB for Fish Speech model weights                                                           |
| HTTPS domain  | Routed via Nginx on cloud (see [nginx.md](./nginx.md))                                        |
| Model weights | Pre-downloaded from [Fish Speech releases](https://github.com/fishaudio/fish-speech/releases) |

**Host data directory**: `/home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models/fish-speech`

---

## How to Use

### API Endpoint

```
POST /v1/audio/speech
Content-Type: application/json
Authorization: Bearer <FISH_SPEECH_API_KEY>   # optional
```

**Request body:**

```json
{
  "model": "tts-1",
  "input": "Hello, this is a test.",
  "voice": "default",
  "response_format": "wav",
  "speed": 1.0
}
```

| Field             | Type   | Required | Default   | Notes                                                          |
| ----------------- | ------ | -------- | --------- | -------------------------------------------------------------- |
| `input`           | string | yes      | —         | Text to synthesize                                             |
| `model`           | string | no       | `tts-1`   | Ignored (for OpenAI compatibility)                             |
| `voice`           | string | no       | `default` | Reference voice name (matches `MODEL_PATH/voices/<voice>.wav`) |
| `response_format` | string | no       | `wav`     | `wav` or `mp3`                                                 |
| `speed`           | float  | no       | `1.0`     | Not yet implemented in real mode                               |

**Response:** Binary audio stream (`audio/wav` or `audio/mpeg`)

### Health Check

```
GET /health
```

```json
{ "status": "ok", "model_loaded": true, "vram_mb": 3840 }
```

### Quick curl test

```bash
curl -X POST http://localhost:8002/v1/audio/speech \
  -H "Content-Type: application/json" \
  -d '{"input": "Hello world"}' \
  --output output.wav
```

---

## How to Develop

### Local setup (MOCK_GPU mode)

```bash
cd services/fish-speech-api
pip install fastapi uvicorn httpx pytest pytest-asyncio

# Run with mock (no GPU required — returns silence WAV)
MOCK_GPU=true uvicorn src.main:app --host 0.0.0.0 --port 8002 --reload
```

### Run tests

```bash
cd services/fish-speech-api
MOCK_GPU=true python -m pytest src/test_main.py -v
```

All 8 tests should pass in under 2 seconds.

### Adding a custom voice

1. Record a 5–10 second WAV reference audio (24 kHz, mono)
2. Place it at `MODEL_PATH/voices/<name>.wav`  
   e.g., `/home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models/fish-speech/voices/alice.wav`
3. Call the API with `"voice": "alice"`

---

## How to Debug

### Development

```bash
# Health check
curl http://localhost:8002/health | jq

# Synthesize and play (requires sox or ffplay)
curl -s -X POST http://localhost:8002/v1/audio/speech \
  -H "Content-Type: application/json" \
  -d '{"input": "Testing 1 2 3"}' | ffplay -autoexit -nodisp -
```

### Docker container

```bash
# View logs
docker logs -f enjoy-agent-fish-speech-api-1

# Check VRAM
docker exec enjoy-agent-fish-speech-api-1 python -c \
  "import torch; print(torch.cuda.memory_allocated()//1024//1024, 'MB')"

# Exec into container
docker exec -it enjoy-agent-fish-speech-api-1 bash
```

### Common issues

| Symptom                                               | Cause                                         | Fix                                                                 |
| ----------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------- |
| `RuntimeError: Fish Speech model directory not found` | Model not mounted                             | Mount weights via `-v /host/models/fish-speech:/models/fish-speech` |
| `model_loaded: false`                                 | `MOCK_GPU=false` but model missing            | Pre-download weights to `MODEL_PATH`                                |
| Garbled audio                                         | Wrong `response_format` vs client expectation | Match `response_format` to what your client expects                 |
| 401 on requests                                       | `FISH_SPEECH_API_KEY` set                     | Add `Authorization: Bearer <key>` header                            |
| Slow synthesis                                        | CPU fallback                                  | Verify GPU is allocated (`docker stats`)                            |

---

## How to Deploy

### Prerequisites

```bash
# 1. Verify NVIDIA Container Toolkit
docker run --rm --gpus all nvidia/cuda:12.1.1-base-ubuntu22.04 nvidia-smi

# 2. Create model directory
mkdir -p /home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models/fish-speech/voices

# 3. Download Fish Speech model weights
# From: https://github.com/fishaudio/fish-speech/releases
# Place checkpoint files in: /home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models/fish-speech/
```

### Build production image

```bash
cd services/fish-speech-api
docker build -f Dockerfile.gpu -t voiceagent/fish-speech-api:latest .
```

### Run standalone (test)

```bash
docker run --rm --gpus all \
  -p 8002:8002 \
  -v /home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models/fish-speech:/models/fish-speech \
  -e MODEL_PATH=/models/fish-speech \
  -e MOCK_GPU=false \
  voiceagent/fish-speech-api:latest
```

### Run via docker compose

```bash
# Dev (MOCK_GPU=true):
docker compose up fish-speech-api

# Production:
docker compose -f docker-compose.prod.yml up fish-speech-api
```

---

## FAQs

**Q: How do I change the voice?**  
A: Place a reference WAV at `MODEL_PATH/voices/<name>.wav` and pass `"voice": "<name>"` in the request.

**Q: Does it support streaming?**  
A: The response is streamed in 4 KB chunks, but synthesis completes before the first chunk is sent.

**Q: Can I use it without GPU?**  
A: Set `MOCK_GPU=true` to get silence WAV. Real synthesis requires a CUDA GPU.

**Q: What is the `speed` parameter?**  
A: It's accepted for API compatibility but not yet wired into Fish Speech inference. Submit a PR to add it.

**Q: The Dockerfile tries to install `fish-speech` from git as fallback — is that stable?**  
A: If `pip install fish-speech` fails (package name may vary), the fallback clones from GitHub. Pin to a specific commit for production stability.

---

## References

- [Fish Speech GitHub](https://github.com/fishaudio/fish-speech)
- [OpenAI TTS API reference](https://platform.openai.com/docs/api-reference/audio/createSpeech)
- [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/install-guide.html)
