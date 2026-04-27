import os
from contextlib import asynccontextmanager
from typing import Literal
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel
from .tts import load_model, is_model_loaded, synthesize

FISH_SPEECH_API_KEY = os.environ.get("FISH_SPEECH_API_KEY", "")


def verify_auth(authorization: str | None) -> None:
    if not FISH_SPEECH_API_KEY:
        return
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing authorization")
    token = authorization[len("Bearer "):]
    if token != FISH_SPEECH_API_KEY:
        raise HTTPException(status_code=401, detail="Invalid API key")


@asynccontextmanager
async def lifespan(app: FastAPI):
    load_model()
    yield


app = FastAPI(title="Fish Speech API", lifespan=lifespan)


class SpeechRequest(BaseModel):
    model: str = "tts-1"
    input: str
    voice: str = "default"
    # Only wav is natively produced; other formats accepted for API compatibility
    # but audio is always returned as wav bytes.
    response_format: Literal["mp3", "opus",
                             "aac", "flac", "wav", "pcm"] = "wav"
    speed: float = 1.0


@app.get("/health")
async def health():
    vram_mb = 0
    try:
        import torch
        if torch.cuda.is_available():
            vram_mb = torch.cuda.memory_allocated() // (1024 * 1024)
    except Exception:
        pass
    return {"status": "ok", "model_loaded": is_model_loaded(), "vram_mb": vram_mb}


@app.post("/v1/audio/speech")
async def speech(
    request: SpeechRequest,
    authorization: str | None = Header(default=None),
):
    verify_auth(authorization)

    try:
        audio_bytes = synthesize(request.input, voice=request.voice)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    # Synthesis always produces WAV; response_format is accepted for compatibility
    # but transcoding is not performed — clients should request "wav" explicitly.
    media_type = "audio/wav"

    def audio_stream():
        chunk_size = 4096
        for i in range(0, len(audio_bytes), chunk_size):
            yield audio_bytes[i:i + chunk_size]

    return StreamingResponse(audio_stream(), media_type=media_type)
