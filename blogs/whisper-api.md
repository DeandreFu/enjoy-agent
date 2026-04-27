# whisper-api — Production Guide

> **AI Coding Tool**: This service exposes `POST /v1/audio/transcriptions` compatible with the OpenAI Whisper API. It wraps `faster-whisper` (CTranslate2 backend) for low-latency GPU transcription. Set `MOCK_GPU=true` for CPU/test environments.

---

## Resources Required

| Resource      | Requirement                                                                       |
| ------------- | --------------------------------------------------------------------------------- |
| GPU           | NVIDIA RTX 3060 (or any CUDA 12.1-capable GPU, driver ≥ 525)                      |
| VRAM          | ~2 GB for `large-v3` model in int8 mode                                           |
| RAM           | 4 GB minimum                                                                      |
| Disk          | ~3 GB for `large-v3` model weights                                                |
| HTTPS domain  | Not directly — routed via Nginx on cloud (see [nginx.md](./nginx.md))             |
| Model weights | Downloaded automatically by faster-whisper on first cold-start, or pre-downloaded |

**Host data directory**: `/home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models/whisper`

---

## How to Use

### API Endpoint

```
POST /v1/audio/transcriptions
Content-Type: multipart/form-data
Authorization: Bearer <WHISPER_API_KEY>   # optional, only if key is configured
```

**Form fields:**
| Field | Type | Required | Default |
|-------|------|----------|---------|
| `file` | binary (WAV/MP3/OGG/FLAC) | yes | — |
| `model` | string | no | `whisper-1` |
| `language` | string (BCP-47) | no | auto-detect |

**Response:**

```json
{ "text": "transcribed text here" }
```

### Health Check

```
GET /health
```

```json
{ "status": "ok", "model_loaded": true, "vram_mb": 1842 }
```

### Quick curl test (MOCK_GPU mode)

```bash
curl -X POST http://localhost:8001/v1/audio/transcriptions \
  -F "file=@/path/to/audio.wav" \
  -F "model=whisper-1"
# → {"text": "[mock transcription]"}
```

---

## How to Develop

### Local setup (no GPU needed)

```bash
cd services/whisper-api
pip install -r requirements.txt

# Run with mock GPU (no CUDA required)
MOCK_GPU=true uvicorn src.main:app --host 0.0.0.0 --port 8001 --reload
```

### Run tests

```bash
cd services/whisper-api
MOCK_GPU=true python -m pytest src/test_main.py -v
```

All 7 tests should pass in under 2 seconds.

### Test with real GPU

```bash
# Requires faster-whisper and CUDA-enabled Python environment
MODEL_PATH=/home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models/whisper \
MOCK_GPU=false \
uvicorn src.main:app --host 0.0.0.0 --port 8001
```

The `large-v3` model downloads automatically to `MODEL_PATH` on first start (~3 GB from HuggingFace Hub).

---

## How to Debug

### Development (local process)

```bash
# Increase log verbosity
MOCK_GPU=true LOG_LEVEL=debug uvicorn src.main:app --port 8001 --reload

# Check health
curl http://localhost:8001/health | jq
```

### Docker container

```bash
# View logs
docker logs -f enjoy-agent-whisper-api-1

# Check VRAM usage inside container
docker exec enjoy-agent-whisper-api-1 python -c \
  "import torch; print(torch.cuda.memory_allocated()//1024//1024, 'MB')"

# Exec into container
docker exec -it enjoy-agent-whisper-api-1 bash
```

### Common issues

| Symptom                                     | Cause                                         | Fix                                                       |
| ------------------------------------------- | --------------------------------------------- | --------------------------------------------------------- |
| `model_loaded: false`                       | `MOCK_GPU=false` but model not downloaded yet | Wait for first-request download or pre-download           |
| CUDA OOM                                    | Model too large for VRAM                      | Use `large-v2` or `medium` in `transcribe.py`             |
| 401 on all requests                         | `WHISPER_API_KEY` set but no header sent      | Add `Authorization: Bearer <key>` header                  |
| `soundfile` error on WAV                    | Corrupt audio bytes                           | Verify client sends valid WAV/MP3                         |
| Hash mismatch on `onnxruntime` during build | PyPI package updated                          | Dockerfile pre-installs onnxruntime before faster-whisper |

---

## How to Deploy

### Prerequisites

```bash
# 1. Verify NVIDIA Container Toolkit is installed
docker run --rm --gpus all nvidia/cuda:12.1.1-base-ubuntu22.04 nvidia-smi

# 2. Create model directory
mkdir -p /home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models/whisper

# 3. Create .env from example
cp .env.example .env
# Set WHISPER_API_KEY=<random-secret>
```

### Build production image

```bash
cd services/whisper-api
docker build -f Dockerfile.gpu -t voiceagent/whisper-api:latest .
```

### Run standalone (test)

```bash
docker run --rm --gpus all \
  -p 8001:8001 \
  -v /home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models/whisper:/models/whisper \
  -e MODEL_PATH=/models/whisper \
  -e MOCK_GPU=false \
  voiceagent/whisper-api:latest
```

### Run via docker compose (production)

```bash
cd /home/cogito/Desktop/Workshop/AIApps/enjoy-agent

# Dev (MOCK_GPU=true):
docker compose up whisper-api

# Production (real GPU):
docker compose -f docker-compose.prod.yml up whisper-api
```

### Model pre-download (recommended for production)

```bash
# Run once to download model before starting service
docker run --rm \
  -v /home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models/whisper:/models/whisper \
  -e HF_HOME=/models/whisper \
  python:3.11-slim \
  pip install faster-whisper && \
  python -c "from faster_whisper import WhisperModel; WhisperModel('large-v3', download_root='/models/whisper')"
```

---

## FAQs

**Q: Can I use a smaller model?**  
A: Yes — edit `transcribe.py` line `"large-v3"` to `"medium"` or `"small"`. Smaller models use less VRAM and are faster, but less accurate.

**Q: Does it support streaming transcription?**  
A: Not currently. The endpoint waits for the full audio file and returns the complete transcript.

**Q: What audio formats are supported?**  
A: Any format `soundfile` can decode: WAV, FLAC, OGG, AIFF. For MP3, `ffmpeg` must be installed in the container (it is, via the Dockerfile).

**Q: How do I change the language?**  
A: Pass `language=zh` (or any BCP-47 code) in the form-data. Omit for auto-detection.

**Q: Is the API key required?**  
A: Only if `WHISPER_API_KEY` is set in the environment. Leave it unset to disable auth (trusted network only).

---

## References

- [faster-whisper](https://github.com/SYSTRAN/faster-whisper)
- [OpenAI Whisper API reference](https://platform.openai.com/docs/api-reference/audio/createTranscription)
- [NVIDIA Container Toolkit install guide](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/install-guide.html)
- [FastAPI docs](https://fastapi.tiangolo.com/)
