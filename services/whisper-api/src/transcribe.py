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


def _confidence_from_avg_logprob(avg_logprob: float | None) -> float:
    if avg_logprob is None:
        return 0.0
    # faster-whisper avg_logprob is usually <= 0. Map a useful operating range
    # to 0..1 for application-level gating without exposing model internals.
    confidence = 1.0 + (avg_logprob / 2.0)
    return float(min(1.0, max(0.0, confidence)))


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


def transcribe_audio(
    audio_bytes: bytes,
    language: str | None = None,
    initial_prompt: str | None = None,
) -> dict[str, object]:
    if MOCK_GPU:
        return {
            "text": "[mock transcription]",
            "confidence": 1.0,
            "segments": [
                {
                    "text": "[mock transcription]",
                    "confidence": 1.0,
                    "avg_logprob": 0.0,
                }
            ],
        }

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
        initial_prompt=initial_prompt,
        beam_size=5,
    )
    segment_results = []
    text_parts = []
    for segment in segments:
        text = segment.text.strip()
        if text:
            text_parts.append(text)
        avg_logprob = getattr(segment, "avg_logprob", None)
        segment_results.append(
            {
                "text": segment.text,
                "confidence": _confidence_from_avg_logprob(avg_logprob),
                "avg_logprob": avg_logprob,
                "start": getattr(segment, "start", None),
                "end": getattr(segment, "end", None),
            }
        )

    confidence_values = [
        segment["confidence"] for segment in segment_results if isinstance(segment["confidence"], float)
    ]
    confidence = (
        float(sum(confidence_values) / len(confidence_values))
        if confidence_values
        else 0.0
    )
    return {
        "text": " ".join(text_parts).strip(),
        "confidence": confidence,
        "segments": segment_results,
    }
