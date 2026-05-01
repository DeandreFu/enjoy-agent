import io
import os
import wave
from contextlib import asynccontextmanager
from typing import Literal
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel
from .tts import (
    load_model,
    is_model_loaded,
    resolve_force_buffered_tts,
    resolve_runtime_options,
    synthesize,
    synthesize_pcm_chunks,
    synthesize_wav_streamed,
)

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

_OPENAI_PCM_SAMPLE_RATE = 24_000


class SpeechRequest(BaseModel):
    model: str = "tts-1"
    input: str
    voice: str = "default"
    # Only wav is natively produced; other formats accepted for API compatibility
    # but audio is always returned as wav bytes.
    response_format: Literal["mp3", "opus",
                             "aac", "flac", "wav", "pcm"] = "wav"
    speed: float = 1.0


def _wav_to_pcm_24khz(wav_bytes: bytes) -> bytes:
    import numpy as np

    with wave.open(io.BytesIO(wav_bytes), "rb") as wav_file:
        channels = wav_file.getnchannels()
        sample_width = wav_file.getsampwidth()
        sample_rate = wav_file.getframerate()
        frame_count = wav_file.getnframes()
        raw_frames = wav_file.readframes(frame_count)

    if sample_width != 2:
        raise RuntimeError("Only 16-bit WAV output can be converted to PCM")

    samples = np.frombuffer(raw_frames, dtype=np.int16)
    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1).astype(np.int16)

    if sample_rate == _OPENAI_PCM_SAMPLE_RATE:
        return samples.astype(np.int16).tobytes()

    duration = len(samples) / sample_rate
    target_count = max(1, int(round(duration * _OPENAI_PCM_SAMPLE_RATE)))
    source_positions = np.linspace(0, len(samples) - 1, num=len(samples))
    target_positions = np.linspace(0, len(samples) - 1, num=target_count)
    resampled = np.interp(
        target_positions, source_positions, samples).astype(np.int16)
    return resampled.tobytes()


def _chunk_bytes(audio_bytes: bytes, chunk_size: int = 4096):
    for i in range(0, len(audio_bytes), chunk_size):
        yield audio_bytes[i:i + chunk_size]


def audio_chunks(text: str, voice: str, response_format: str):
    if response_format == "pcm" and not resolve_force_buffered_tts():
        yield from synthesize_pcm_chunks(text, voice=voice)
        return

    if response_format == "wav" and not resolve_force_buffered_tts():
        yield from _chunk_bytes(synthesize_wav_streamed(text, voice=voice))
        return

    audio_bytes = synthesize(text, voice=voice)
    if response_format == "pcm":
        audio_bytes = _wav_to_pcm_24khz(audio_bytes)
    yield from _chunk_bytes(audio_bytes)


def media_type_for_response_format(response_format: str) -> str:
    if response_format == "pcm":
        return "audio/pcm"
    if response_format == "mp3":
        return "audio/mpeg"
    if response_format == "opus":
        return "audio/opus"
    if response_format == "aac":
        return "audio/aac"
    if response_format == "flac":
        return "audio/flac"
    return "audio/wav"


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


@app.post("/v1/audio/speech")
async def speech(
    request: SpeechRequest,
    authorization: str | None = Header(default=None),
):
    verify_auth(authorization)

    try:
        stream = audio_chunks(request.input, request.voice,
                              request.response_format)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    return StreamingResponse(
        stream,
        media_type=media_type_for_response_format(request.response_format),
    )
