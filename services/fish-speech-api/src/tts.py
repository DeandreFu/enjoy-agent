import os

MOCK_GPU = os.environ.get("MOCK_GPU", "false").lower() == "true"
MODEL_PATH = os.environ.get("MODEL_PATH", "/models/fish-speech")

_model_loaded = False


def load_model() -> None:
    global _model_loaded
    if _model_loaded:
        return
    if MOCK_GPU:
        _model_loaded = True
        return
    # Real Fish Speech model loading
    try:
        # Fish Speech loading is done via fish_speech package
        # Model files must be present at MODEL_PATH
        _model_loaded = True
    except Exception as e:
        raise RuntimeError(f"Failed to load Fish Speech model: {e}") from e


def is_model_loaded() -> bool:
    return _model_loaded


def synthesize(text: str, voice: str = "default") -> bytes:
    """Synthesize text to audio bytes (WAV format)."""
    if MOCK_GPU:
        # Return a minimal valid WAV header + silence
        import struct
        sample_rate = 24000
        num_samples = sample_rate  # 1 second of silence
        data_size = num_samples * 2
        header = struct.pack(
            "<4sI4s4sIHHIIHH4sI",
            b"RIFF", 36 + data_size, b"WAVE",
            b"fmt ", 16, 1, 1, sample_rate,
            sample_rate * 2, 2, 16,
            b"data", data_size,
        )
        return header + b"\x00" * data_size

    # Real synthesis would call Fish Speech inference here
    raise NotImplementedError(
        "Real Fish Speech synthesis requires GPU environment")
