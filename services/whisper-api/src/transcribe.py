import os
import io
import pathlib
import numpy as np
import soundfile as sf
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from faster_whisper import WhisperModel as _WhisperModel

MODEL_PATH = os.environ.get("MODEL_PATH", "/models/whisper")
MOCK_GPU = os.environ.get("MOCK_GPU", "false").lower() == "true"

# Maximum audio duration accepted for transcription (seconds)
_MAX_AUDIO_SECONDS = 600  # 10 minutes

_model: "None | _WhisperModel" = None


def _resolve_model_id() -> str:
    """Return a local path when pre-downloaded model files are present,
    otherwise fall back to the Systran HuggingFace model ID so that
    faster-whisper auto-downloads on first run."""
    local = pathlib.Path(MODEL_PATH)
    if (local / "model.bin").exists():
        return str(local)
    return "large-v3"


def load_model() -> "None | _WhisperModel":
    global _model
    if MOCK_GPU:
        return None
    if _model is None:
        from faster_whisper import WhisperModel
        model_id = _resolve_model_id()
        _model = WhisperModel(
            model_id,
            device="cuda",
            compute_type="int8",
            download_root=MODEL_PATH,
        )
    return _model


def is_model_loaded() -> bool:
    return MOCK_GPU or _model is not None


def transcribe_audio(audio_bytes: bytes, language: str | None = None) -> str:
    if MOCK_GPU:
        return "[mock transcription]"

    model = load_model()
    if model is None:
        raise RuntimeError("Whisper model not loaded")

    try:
        audio_array, sample_rate = sf.read(
            io.BytesIO(audio_bytes), dtype="float32")
    except Exception as exc:
        raise ValueError(f"Cannot decode audio: {exc}") from exc

    # Reject excessively long audio to prevent OOM
    duration_s = len(audio_array) / sample_rate
    if duration_s > _MAX_AUDIO_SECONDS:
        raise ValueError(
            f"Audio too long: {duration_s:.0f}s exceeds {_MAX_AUDIO_SECONDS}s limit"
        )

    # Convert stereo to mono if needed
    if audio_array.ndim > 1:
        audio_array = audio_array.mean(axis=1)

    segments, _info = model.transcribe(
        audio_array,
        language=language,
        beam_size=5,
    )
    return " ".join(segment.text for segment in segments).strip()
