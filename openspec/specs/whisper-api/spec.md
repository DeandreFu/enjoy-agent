# whisper-api Specification

## Purpose

TBD - created by archiving change build-base-services. Update Purpose after archive.

## Requirements

### Requirement: Transcription endpoint

The service SHALL expose `POST /v1/audio/transcriptions` compatible with the OpenAI Whisper API, accepting multipart form-data with a required `file` field and optional `model` and `language` fields.

#### Scenario: Successful transcription in MOCK_GPU mode

- **WHEN** `MOCK_GPU=true` and a valid audio file is uploaded
- **THEN** the response is `{"text": "[mock transcription]"}` with HTTP 200

#### Scenario: Missing audio file returns 422

- **WHEN** the request body is empty (no `file` field)
- **THEN** the server responds with HTTP 422

#### Scenario: Optional language field accepted

- **WHEN** `language=zh` is included in the form-data
- **THEN** the request succeeds and the language is passed to the model

### Requirement: Health endpoint

The service SHALL expose `GET /health` returning `{"status": "ok", "model_loaded": bool, "vram_mb": int}` with HTTP 200.

#### Scenario: Health returns ok when model loaded

- **WHEN** `GET /health` is requested
- **THEN** the response contains `status: "ok"` and `model_loaded: true` (in MOCK_GPU mode)

### Requirement: Optional API key auth

The service SHALL optionally enforce Bearer token auth when `WHISPER_API_KEY` env var is set.

#### Scenario: Auth skipped when no key configured

- **WHEN** `WHISPER_API_KEY` is unset and a request is made without Authorization header
- **THEN** the request proceeds normally

#### Scenario: Auth enforced when key configured

- **WHEN** `WHISPER_API_KEY` is set and the request has a wrong Bearer token
- **THEN** the server responds with HTTP 401

### Requirement: Audio format handling

The service SHALL accept WAV files as uploaded by FastAPI (binary bytes with WAV header) and correctly pass them to faster-whisper using soundfile for format detection.

#### Scenario: WAV bytes decoded correctly

- **WHEN** a valid WAV file is uploaded
- **THEN** `transcribe_audio` uses soundfile to read the file and returns a non-empty string

### Requirement: Production GPU Dockerfile

The service SHALL have a `Dockerfile.gpu` based on `nvcr.io/nvidia/cuda:12.1.1-cudnn8-runtime-ubuntu22.04` that installs all requirements and starts the uvicorn server.

#### Scenario: Docker image builds without errors

- **WHEN** `docker build -f Dockerfile.gpu .` is run
- **THEN** the image builds successfully and the process exits 0
