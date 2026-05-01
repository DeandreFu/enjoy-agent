import io
import os
import pathlib
import re
import wave
from dataclasses import dataclass
from typing import TYPE_CHECKING, Iterator

import numpy as np

MOCK_GPU = os.environ.get("MOCK_GPU", "false").lower() == "true"
MODEL_PATH = os.environ.get("MODEL_PATH", "/models/fish-speech")

# `max_new_tokens` is the ACOUSTIC-token budget per synthesis request, NOT a
# text-length cap. On RTX 3060 the engine emits ~30 acoustic tokens/sec, so
# 96 tokens covers roughly the first ~3s of audio (about a 20-char Chinese
# reply). Lowering the floor below 96 has historically clipped real replies
# mid-sentence (see doc/cases/06-realtime-voice-first-audio-latency.md and
# the cookbook entry `fish-speech-token-truncation`). DO NOT lower
# `MIN_MAX_NEW_TOKENS` as a "latency optimization" — use sentence-level
# streaming (OpenSpec change `stream-tts-sentence-chunks`) instead.
DEFAULT_PROFILE_MAX_NEW_TOKENS = 128
MIN_MAX_NEW_TOKENS = 96
MAX_MAX_NEW_TOKENS = 1024

# Maximum text length to guard against runaway synthesis requests
_MAX_TEXT_LEN = 2000
_VOICE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,64}$")

# OpenAI PCM contract is signed 16-bit mono at 24 kHz. The Fish Speech engine's
# native rate is the decoder's spec_transform.sample_rate (typically 44.1 kHz),
# so streaming PCM chunks must be resampled before being yielded; otherwise
# downstream consumers (e.g. the agent's AudioByteStream(24000, ...)) play the
# audio at the wrong rate, dropping pitch and turning a female voice into a
# male-sounding one.
_OPENAI_PCM_SAMPLE_RATE = 24_000


def _resample_pcm_int16_to_24khz(pcm_bytes: bytes, source_rate: int) -> bytes:
    if source_rate == _OPENAI_PCM_SAMPLE_RATE or len(pcm_bytes) == 0:
        return pcm_bytes
    samples = np.frombuffer(pcm_bytes, dtype=np.int16)
    if samples.size == 0:
        return pcm_bytes
    duration = samples.size / float(source_rate)
    target_count = max(1, int(round(duration * _OPENAI_PCM_SAMPLE_RATE)))
    source_positions = np.linspace(0, samples.size - 1, num=samples.size)
    target_positions = np.linspace(0, samples.size - 1, num=target_count)
    resampled = np.interp(
        target_positions, source_positions, samples).astype(np.int16)
    return resampled.tobytes()


if TYPE_CHECKING:
    from tools.inference_engine import TTSInferenceEngine as _TTSInferenceEngine

_engine: "_TTSInferenceEngine | None" = None
_sample_rate: int = 44100  # resolved from model at load time


@dataclass(frozen=True)
class FishRuntimeOptions:
    max_new_tokens: int
    chunk_length: int
    top_p: float
    repetition_penalty: float
    temperature: float
    seed: int
    compile: bool


def _resolve_int_env(name: str, default: int, minimum: int, maximum: int) -> int:
    raw_value = os.environ.get(name)
    if raw_value is None:
        return default
    try:
        value = int(raw_value)
    except ValueError:
        return default
    return min(maximum, max(minimum, value))


def _resolve_float_env(
    name: str,
    default: float,
    minimum: float,
    maximum: float,
) -> float:
    raw_value = os.environ.get(name)
    if raw_value is None:
        return default
    try:
        value = float(raw_value)
    except ValueError:
        return default
    return min(maximum, max(minimum, value))


def _resolve_bool_env(name: str, default: bool) -> bool:
    raw_value = os.environ.get(name)
    if raw_value is None:
        return default
    return raw_value.lower() in {"1", "true", "yes", "on"}


def resolve_force_buffered_tts() -> bool:
    return _resolve_bool_env("FISH_SPEECH_FORCE_BUFFERED_TTS", False)


def resolve_max_new_tokens() -> int:
    raw_value = os.environ.get("FISH_SPEECH_MAX_NEW_TOKENS")
    if raw_value is None:
        return DEFAULT_PROFILE_MAX_NEW_TOKENS
    try:
        value = int(raw_value)
    except ValueError:
        return DEFAULT_PROFILE_MAX_NEW_TOKENS
    return min(MAX_MAX_NEW_TOKENS, max(MIN_MAX_NEW_TOKENS, value))


def resolve_runtime_options() -> FishRuntimeOptions:
    return FishRuntimeOptions(
        max_new_tokens=resolve_max_new_tokens(),
        chunk_length=_resolve_int_env(
            "FISH_SPEECH_CHUNK_LENGTH", 120, 100, 300),
        top_p=_resolve_float_env("FISH_SPEECH_TOP_P", 0.7, 0.1, 1.0),
        repetition_penalty=_resolve_float_env(
            "FISH_SPEECH_REPETITION_PENALTY", 1.2, 0.9, 2.0
        ),
        temperature=_resolve_float_env(
            "FISH_SPEECH_TEMPERATURE", 0.45, 0.1, 1.0),
        seed=abs(_resolve_int_env("FISH_SPEECH_SEED",
                 42, -2147483648, 2147483647)),
        compile=_resolve_bool_env("FISH_SPEECH_COMPILE", False),
    )


def resolve_voice_references(voice: str) -> list[object]:
    if voice == "default":
        return []

    if not _VOICE_ID_PATTERN.fullmatch(voice):
        raise ValueError("Invalid voice id")

    voice_dir = pathlib.Path(MODEL_PATH) / "voices"
    resolved_voice_dir = voice_dir.resolve()
    audio_path = (resolved_voice_dir / f"{voice}.wav").resolve()
    text_path = (resolved_voice_dir / f"{voice}.txt").resolve()
    if (
        resolved_voice_dir not in audio_path.parents
        or resolved_voice_dir not in text_path.parents
    ):
        raise ValueError("Invalid voice id")
    if not audio_path.exists():
        return []

    from tools.schema import ServeReferenceAudio

    reference_text = (
        text_path.read_text(encoding="utf8").strip()
        if text_path.exists()
        else os.environ.get("FISH_SPEECH_REFERENCE_TEXT", "你好，这是我的声音。")
    )
    return [ServeReferenceAudio(audio=audio_path.read_bytes(), text=reference_text)]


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


def _make_silence_pcm(duration_s: float = 1.0, sample_rate: int = 24000) -> bytes:
    num_samples = int(sample_rate * duration_s)
    return b"\x00\x00" * num_samples


def _pcm_int16_bytes(audio_np: "np.ndarray") -> bytes:
    clipped = np.clip(audio_np, -1.0, 0.9999695)
    return (clipped * 32768.0).astype(np.int16).tobytes()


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
    options = resolve_runtime_options()
    torch.set_float32_matmul_precision("high")

    llama_queue = launch_thread_safe_queue(
        checkpoint_path=checkpoint_dir,
        device=device,
        precision=precision,
        compile=options.compile,
    )

    decoder_model = load_decoder_model(
        config_name="firefly_gan_vq",
        checkpoint_path=decoder_path,
        device=device,
    )

    _engine = TTSInferenceEngine(
        llama_queue=llama_queue,
        decoder_model=decoder_model,
        compile=options.compile,
        precision=precision,
    )
    # Cache sample rate from decoder for WAV encoding
    _sample_rate = int(decoder_model.spec_transform.sample_rate)


def is_model_loaded() -> bool:
    return MOCK_GPU or _engine is not None


def _seed_inference() -> None:
    options = resolve_runtime_options()
    try:
        import torch

        torch.manual_seed(options.seed)
        if torch.cuda.is_available():
            torch.cuda.manual_seed_all(options.seed)
    except Exception:
        pass


def _make_request(text: str, voice: str, streaming: bool) -> object:
    from tools.schema import ServeTTSRequest

    options = resolve_runtime_options()
    return ServeTTSRequest(
        text=text,
        references=resolve_voice_references(voice),
        reference_id=None,
        seed=options.seed,
        max_new_tokens=options.max_new_tokens,
        chunk_length=options.chunk_length,
        top_p=options.top_p,
        repetition_penalty=options.repetition_penalty,
        temperature=options.temperature,
        streaming=streaming,
    )


def _iter_engine_audio(text: str, voice: str, streaming: bool) -> Iterator[tuple[int, bytes]]:
    if len(text) > _MAX_TEXT_LEN:
        raise ValueError(
            f"Text too long: {len(text)} chars exceeds {_MAX_TEXT_LEN} limit"
        )

    if _engine is None:
        raise RuntimeError("Fish Speech model not loaded")

    _seed_inference()
    request = _make_request(text, voice, streaming)

    for result in _engine.inference(request):
        if result.code == "error":
            raise RuntimeError(f"Fish Speech inference error: {result.error}")
        if result.code == "header":
            continue
        if streaming and result.code == "final":
            continue
        if isinstance(result.audio, tuple):
            sample_rate = int(result.audio[0])
            audio_payload = result.audio[1]
            if isinstance(audio_payload, bytes):
                yield sample_rate, audio_payload
            else:
                yield sample_rate, _pcm_int16_bytes(audio_payload)


def synthesize_pcm_chunks(text: str, voice: str = "default") -> Iterator[bytes]:
    """Yield streaming PCM chunks for the OpenAI `response_format: "pcm"` contract.

    CONTRACT (do not break): every yielded chunk is signed-int16 mono at
    24 kHz. The Fish Speech engine's native rate is the decoder's
    `spec_transform.sample_rate` (typically 44.1 kHz), so each engine chunk
    MUST go through `_resample_pcm_int16_to_24khz` before being yielded.
    Skipping the resample makes the agent's `AudioByteStream(24000, ...)`
    play audio ~5 semitones low (turns a female voice into a male-sounding
    one) — this regression has shipped to users before; see
    doc/cases/06-realtime-voice-first-audio-latency.md and the cookbook
    entry `fish-speech-pcm-rate-mismatch`.
    """
    if len(text) > _MAX_TEXT_LEN:
        raise ValueError(
            f"Text too long: {len(text)} chars exceeds {_MAX_TEXT_LEN} limit"
        )

    if MOCK_GPU:
        yield _make_silence_pcm()
        return

    emitted = False
    for sample_rate_hz, pcm_bytes in _iter_engine_audio(text, voice, streaming=True):
        emitted = True
        yield _resample_pcm_int16_to_24khz(pcm_bytes, sample_rate_hz)

    if not emitted:
        raise RuntimeError("No audio generated — check the input text")


def synthesize_wav_streamed(text: str, voice: str = "default") -> bytes:
    if len(text) > _MAX_TEXT_LEN:
        raise ValueError(
            f"Text too long: {len(text)} chars exceeds {_MAX_TEXT_LEN} limit"
        )

    if MOCK_GPU:
        return _make_silence_wav()

    chunks: list[bytes] = []
    sample_rate = _sample_rate
    for chunk_sample_rate, pcm_bytes in _iter_engine_audio(text, voice, streaming=True):
        if not chunks:
            sample_rate = chunk_sample_rate
        elif chunk_sample_rate != sample_rate:
            raise RuntimeError("Fish Speech emitted mixed sample rates")
        chunks.append(pcm_bytes)

    if not chunks:
        raise RuntimeError("No audio generated — check the input text")

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        for pcm_bytes in chunks:
            wf.writeframes(pcm_bytes)
    return buf.getvalue()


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

    options = resolve_runtime_options()
    _seed_inference()

    req = _make_request(text, voice, streaming=False)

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
