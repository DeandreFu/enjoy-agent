# fish-speech-api Specification

## Purpose

TBD - created by archiving change build-base-services. Update Purpose after archive.
## Requirements
### Requirement: Speech synthesis endpoint

The service SHALL expose `POST /v1/audio/speech` compatible with the OpenAI TTS API, accepting a JSON body with required `input` and optional `model`, `voice`, `response_format`, and `speed` fields. The service SHALL stream audio chunks as soon as Fish Speech produces them for streamable formats, while preserving full-file response behavior for formats that require final container framing.

#### Scenario: Successful synthesis in MOCK_GPU mode

- **WHEN** `MOCK_GPU=true` and a valid JSON body with `input` text is sent
- **THEN** the response is a streaming audio/wav response with HTTP 200

#### Scenario: Missing input field returns 422

- **WHEN** the request body omits the `input` field
- **THEN** the server responds with HTTP 422

#### Scenario: Custom response_format accepted

- **WHEN** `response_format: "mp3"` is specified in the request
- **THEN** the response Content-Type is `audio/mpeg`

#### Scenario: PCM streams first audio chunk

- **WHEN** `MOCK_GPU=false`, Fish Speech emits an audio chunk, and the request uses `response_format: "pcm"`
- **THEN** the HTTP response yields that chunk without waiting for the final utterance

#### Scenario: WAV remains playable

- **WHEN** the request uses `response_format: "wav"`
- **THEN** the response remains a valid WAV file even if internal synthesis uses streamed chunks

### Requirement: Health endpoint

The service SHALL expose `GET /health` returning `{"status": "ok", "model_loaded": bool, "vram_mb": int}` with HTTP 200.

#### Scenario: Health returns ok when model loaded

- **WHEN** `GET /health` is requested with `MOCK_GPU=true`
- **THEN** the response contains `status: "ok"` and `model_loaded: true`

### Requirement: Optional API key auth

The service SHALL optionally enforce Bearer token auth when `FISH_SPEECH_API_KEY` env var is set.

#### Scenario: Auth skipped when no key configured

- **WHEN** `FISH_SPEECH_API_KEY` is unset and a request is made without Authorization header
- **THEN** the request proceeds normally

#### Scenario: Auth enforced when key configured

- **WHEN** `FISH_SPEECH_API_KEY` is set and the request has a wrong Bearer token
- **THEN** the server responds with HTTP 401

### Requirement: Fish Speech real synthesis

The `synthesize()` function SHALL call Fish Speech inference when `MOCK_GPU` is false, using the `fish-speech` Python package.

#### Scenario: Mock synthesis returns valid WAV

- **WHEN** `MOCK_GPU=true` and `synthesize("hello")` is called
- **THEN** the returned bytes start with the RIFF WAV header (`RIFF`)

### Requirement: Production GPU Dockerfile

The service SHALL have a `Dockerfile.gpu` based on `nvcr.io/nvidia/cuda:12.1.1-cudnn8-runtime-ubuntu22.04` that installs all requirements and starts the uvicorn server.

#### Scenario: Docker image builds without errors

- **WHEN** `docker build -f Dockerfile.gpu .` is run
- **THEN** the image builds successfully and exits 0

