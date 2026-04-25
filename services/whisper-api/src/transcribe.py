import os
import io
import numpy as np
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from faster_whisper import WhisperModel as _WhisperModel

MODEL_PATH = os.environ.get("MODEL_PATH", "/models/whisper")
MOCK_GPU = os.environ.get("MOCK_GPU", "false").lower() == "true"

_model: "None | _WhisperModel" = None


def load_model() -> "None | _WhisperModel":
    global _model
    if MOCK_GPU:
        return None
    if _model is None:
        from faster_whisper import WhisperModel
        _model = WhisperModel(
            "large-v3",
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
    assert model is not None

    audio_array = np.frombuffer(
        audio_bytes, dtype=np.int16).astype(np.float32) / 32768.0

    segments, _info = model.transcribe(
        audio_array,
        language=language,
        beam_size=5,
    )
    return " ".join(segment.text for segment in segments).strip()
