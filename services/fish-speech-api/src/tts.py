import io
import os
import pathlib
import wave
from typing import TYPE_CHECKING

import numpy as np

MOCK_GPU = os.environ.get("MOCK_GPU", "false").lower() == "true"
MODEL_PATH = os.environ.get("MODEL_PATH", "/models/fish-speech")
DEFAULT_MAX_NEW_TOKENS = 256
MIN_MAX_NEW_TOKENS = 16
MAX_MAX_NEW_TOKENS = 1024

# Maximum text length to guard against runaway synthesis requests
_MAX_TEXT_LEN = 2000

if TYPE_CHECKING:
    from tools.inference_engine import TTSInferenceEngine as _TTSInferenceEngine

_engine: "_TTSInferenceEngine | None" = None
_sample_rate: int = 44100  # resolved from model at load time


def resolve_max_new_tokens() -> int:
    raw_value = os.environ.get("FISH_SPEECH_MAX_NEW_TOKENS")
    if raw_value is None:
        return DEFAULT_MAX_NEW_TOKENS
    try:
        value = int(raw_value)
    except ValueError:
        return DEFAULT_MAX_NEW_TOKENS
    return min(MAX_MAX_NEW_TOKENS, max(MIN_MAX_NEW_TOKENS, value))


def _make_silence_wav(duration_s: float = 1.0, sample_rate: int = 24000) -> bytes:
    """Return a valid WAV file containing silence."""
    num_samples = int(sample_rate * duration_s)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00" * num_samples)
    return buf.getvalue()


def _validate_checkpoint(model_dir: pathlib.Path) -> None:
    """Ensure the checkpoint directory contains recognisable weight files."""
    weight_patterns = ["*.pth", "*.ckpt", "*.safetensors", "model.bin"]
    for pattern in weight_patterns:
        if list(model_dir.glob(pattern)):
            return
    raise RuntimeError(
        f"Fish Speech checkpoint at {model_dir} appears empty — "
        "no .pth/.ckpt/.safetensors files found. "
        "Run scripts/download-models.sh to download model weights."
    )


def load_model() -> None:
    global _engine, _sample_rate
    if _engine is not None or MOCK_GPU:
        return

    checkpoint_dir = pathlib.Path(MODEL_PATH)
    if not checkpoint_dir.exists():
        raise RuntimeError(
            f"Fish Speech model directory not found: {MODEL_PATH}. "
            "Mount pre-downloaded weights with -v /host/models/fish-speech:/models/fish-speech"
        )
    _validate_checkpoint(checkpoint_dir)

    decoder_path = checkpoint_dir / "firefly-gan-vq-fsq-8x1024-21hz-generator.pth"
    if not decoder_path.exists():
        raise RuntimeError(
            f"Decoder model not found: {decoder_path}. "
            "Ensure fishaudio/fish-speech-1.5 is fully downloaded."
        )

    import torch
    from tools.inference_engine import TTSInferenceEngine
    from tools.llama.generate import launch_thread_safe_queue
    from tools.vqgan.inference import load_model as load_decoder_model

    device = "cuda" if torch.cuda.is_available() else "cpu"
    precision = torch.bfloat16

    llama_queue = launch_thread_safe_queue(
        checkpoint_path=checkpoint_dir,
        device=device,
        precision=precision,
        compile=False,
    )

    decoder_model = load_decoder_model(
        config_name="firefly_gan_vq",
        checkpoint_path=decoder_path,
        device=device,
    )

    _engine = TTSInferenceEngine(
        llama_queue=llama_queue,
        decoder_model=decoder_model,
        compile=False,
        precision=precision,
    )
    # Cache sample rate from decoder for WAV encoding
    _sample_rate = int(decoder_model.spec_transform.sample_rate)


def is_model_loaded() -> bool:
    return MOCK_GPU or _engine is not None


def synthesize(text: str, voice: str = "default") -> bytes:
    """Synthesize text to audio bytes (WAV format).

    Raises:
        ValueError: if text exceeds the maximum allowed length.
        RuntimeError: if synthesis fails or model is not loaded.
    """
    if len(text) > _MAX_TEXT_LEN:
        raise ValueError(
            f"Text too long: {len(text)} chars exceeds {_MAX_TEXT_LEN} limit"
        )

    if MOCK_GPU:
        return _make_silence_wav()

    if _engine is None:
        raise RuntimeError("Fish Speech model not loaded")

    from tools.schema import ServeTTSRequest

    req = ServeTTSRequest(
        text=text,
        references=[],
        reference_id=None,
        max_new_tokens=resolve_max_new_tokens(),
        chunk_length=200,
        top_p=0.7,
        repetition_penalty=1.2,
        temperature=0.7,
        # streaming=False (default): engine yields one "final" result with full audio
        streaming=False,
    )

    audio_np: "np.ndarray | None" = None
    sample_rate = _sample_rate

    for result in _engine.inference(req):
        if result.code == "error":
            raise RuntimeError(f"Fish Speech inference error: {result.error}")
        if result.code == "final" and isinstance(result.audio, tuple):
            sample_rate, audio_np = result.audio[0], result.audio[1]

    if audio_np is None:
        raise RuntimeError("No audio generated — check the input text")

    # Convert float32 [-1.0, 1.0] → int16 PCM → WAV
    pcm_int16 = (audio_np * 32768.0).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_int16.tobytes())
    return buf.getvalue()
