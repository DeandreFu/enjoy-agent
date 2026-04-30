import os
import io
from contextlib import asynccontextmanager
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from .transcribe import (
    load_model,
    is_model_loaded,
    resolve_runtime_options,
    transcribe_audio,
)

WHISPER_API_KEY = os.environ.get("WHISPER_API_KEY", "")

# 25 MB — protects against OOM from huge audio uploads
_MAX_UPLOAD_BYTES = 25 * 1024 * 1024


def verify_auth(authorization: str | None) -> None:
    if not WHISPER_API_KEY:
        return  # No key configured, skip auth
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing authorization")
    token = authorization[len("Bearer "):]
    if token != WHISPER_API_KEY:
        raise HTTPException(status_code=401, detail="Invalid API key")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Pre-load model on startup
    load_model()
    yield


app = FastAPI(title="Whisper API", lifespan=lifespan)


@app.get("/health")
async def health():
    vram_mb = 0
    try:
        import torch
        if torch.cuda.is_available():
            vram_mb = torch.cuda.memory_allocated() // (1024 * 1024)
    except Exception:
        pass

    return {
        "status": "ok",
        "model_loaded": is_model_loaded(),
        "vram_mb": vram_mb,
        "runtime": resolve_runtime_options().__dict__,
    }


@app.post("/v1/audio/transcriptions")
async def transcriptions(
    file: UploadFile = File(...),
    model: str = Form(default="whisper-1"),
    language: str | None = Form(default=None),
    initial_prompt: str | None = Form(default=None),
    authorization: str | None = Header(default=None),
    x_initial_prompt: str | None = Header(default=None),
):
    verify_auth(authorization)

    audio_bytes = await file.read()

    if len(audio_bytes) > _MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Audio file too large: max {_MAX_UPLOAD_BYTES // (1024 * 1024)} MB",
        )

    try:
        result = transcribe_audio(
            audio_bytes,
            language=language,
            initial_prompt=initial_prompt or x_initial_prompt,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Transcription failed: {exc}") from exc

    return JSONResponse(result)
