import io
import os
import sys
import types
import wave
from dataclasses import dataclass

import numpy as np
import pytest
from httpx import AsyncClient, ASGITransport

os.environ.setdefault("MOCK_GPU", "true")

from src.main import app  # noqa: E402


def is_valid_wav(data: bytes) -> bool:
    """Check if bytes start with a valid RIFF WAV header."""
    return data[:4] == b"RIFF" and data[8:12] == b"WAVE"


@dataclass
class FakeFishResult:
    code: str
    audio: tuple[int, np.ndarray] | None = None
    error: str | None = None


class FakeServeTTSRequest:
    def __init__(self, **kwargs):
        self.__dict__.update(kwargs)


def install_fake_fish_schema(monkeypatch):
    fake_schema = types.ModuleType("tools.schema")
    fake_schema.ServeTTSRequest = FakeServeTTSRequest
    fake_schema.ServeReferenceAudio = FakeServeReferenceAudio
    fake_tools = types.ModuleType("tools")
    monkeypatch.setitem(sys.modules, "tools", fake_tools)
    monkeypatch.setitem(sys.modules, "tools.schema", fake_schema)


@dataclass
class FakeServeReferenceAudio:
    audio: bytes
    text: str


@pytest.fixture
def transport():
    return ASGITransport(app=app)


@pytest.mark.asyncio
async def test_health(transport):
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["model_loaded"] is True


@pytest.mark.asyncio
async def test_speech_mock_gpu(transport):
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/speech",
            json={"model": "tts-1", "input": "Hello world", "voice": "default"},
        )
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("audio/")
    assert is_valid_wav(resp.content)


@pytest.mark.asyncio
async def test_speech_response_format_mp3(transport):
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/speech",
            json={"model": "tts-1", "input": "Hello", "response_format": "mp3"},
        )
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "audio/mpeg"
    assert is_valid_wav(resp.content)


@pytest.mark.asyncio
async def test_speech_response_format_pcm_returns_raw_24khz_pcm(transport):
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/speech",
            json={"model": "tts-1", "input": "Hello", "response_format": "pcm"},
        )
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "audio/pcm"
    assert not is_valid_wav(resp.content)
    assert len(resp.content) == 24_000 * 2


@pytest.mark.asyncio
async def test_speech_missing_input(transport):
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/speech",
            json={"model": "tts-1"},
        )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_auth_skipped_when_no_key_set(transport):
    import src.main as m
    m.FISH_SPEECH_API_KEY = ""
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/speech",
            json={"input": "Hello"},
        )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_auth_enforced_when_key_set(transport):
    import src.main as m
    m.FISH_SPEECH_API_KEY = "secret-key"
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/speech",
            headers={"Authorization": "Bearer wrong-key"},
            json={"input": "Hello"},
        )
    assert resp.status_code == 401
    m.FISH_SPEECH_API_KEY = ""


@pytest.mark.asyncio
async def test_auth_valid_key_accepted(transport):
    import src.main as m
    m.FISH_SPEECH_API_KEY = "secret-key"
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/speech",
            headers={"Authorization": "Bearer secret-key"},
            json={"input": "Hello"},
        )
    assert resp.status_code == 200
    m.FISH_SPEECH_API_KEY = ""


def test_mock_synthesize_returns_valid_wav():
    from src.tts import synthesize
    audio = synthesize("test", voice="default")
    assert is_valid_wav(audio)


def test_synthesize_pcm_chunks_streams_mocked_engine_chunks(monkeypatch):
    import src.tts as tts

    install_fake_fish_schema(monkeypatch)
    requests = []

    class FakeEngine:
        def inference(self, request):
            requests.append(request)
            yield FakeFishResult("header", (24_000, b"wav-header"))
            yield FakeFishResult("chunk", (24_000, np.array([0.25, -0.25], dtype=np.float32)))
            yield FakeFishResult("chunk", (24_000, np.array([0.5], dtype=np.float32)))
            yield FakeFishResult("final", (24_000, np.array([0.75], dtype=np.float32)))

    monkeypatch.setattr(tts, "MOCK_GPU", False)
    monkeypatch.setattr(tts, "_engine", FakeEngine())
    monkeypatch.setattr(tts, "_sample_rate", 24_000)

    chunks = list(tts.synthesize_pcm_chunks("hello", voice="default"))

    assert requests[0].streaming is True
    assert len(chunks) == 2
    assert chunks[0] == np.array([8192, -8192], dtype=np.int16).tobytes()
    assert chunks[1] == np.array([16384], dtype=np.int16).tobytes()


def test_synthesize_pcm_chunks_resamples_engine_44100_to_24khz(monkeypatch):
    import src.tts as tts

    install_fake_fish_schema(monkeypatch)

    # Engine yields 44100 Hz PCM; OpenAI PCM contract requires 24 kHz output,
    # otherwise the agent's AudioByteStream(24000, ...) plays it pitch-shifted
    # (e.g. female voice sounding male).
    samples_a = np.full(441, 0.5, dtype=np.float32)
    samples_b = np.full(441, -0.5, dtype=np.float32)

    class FakeEngine:
        def inference(self, request):
            assert request.streaming is True
            yield FakeFishResult("chunk", (44_100, samples_a))
            yield FakeFishResult("chunk", (44_100, samples_b))

    monkeypatch.setattr(tts, "MOCK_GPU", False)
    monkeypatch.setattr(tts, "_engine", FakeEngine())
    monkeypatch.setattr(tts, "_sample_rate", 44_100)

    chunks = list(tts.synthesize_pcm_chunks("hello", voice="default"))

    # Each 441 samples @44.1k = 10ms => 240 samples @24 kHz.
    assert len(chunks) == 2
    assert len(chunks[0]) == 240 * 2
    assert len(chunks[1]) == 240 * 2


def test_resample_pcm_is_identity_when_source_rate_already_24khz():
    # Regression guard: if someone refactors `_resample_pcm_int16_to_24khz`
    # into an unconditional resample, this catches the quality regression.
    from src.tts import _resample_pcm_int16_to_24khz

    pcm = np.array([0, 32_000, -32_000, 16_384],
                   dtype=np.int16).tobytes()
    assert _resample_pcm_int16_to_24khz(pcm, 24_000) == pcm


def test_resample_pcm_handles_empty_chunk():
    from src.tts import _resample_pcm_int16_to_24khz

    assert _resample_pcm_int16_to_24khz(b"", 44_100) == b""


def test_synthesize_wav_from_streamed_chunks_frames_valid_wav(monkeypatch):
    import src.tts as tts

    install_fake_fish_schema(monkeypatch)

    class FakeEngine:
        def inference(self, request):
            assert request.streaming is True
            yield FakeFishResult("chunk", (24_000, np.array([0.1, 0.2], dtype=np.float32)))
            yield FakeFishResult("chunk", (24_000, np.array([-0.1], dtype=np.float32)))
            yield FakeFishResult("final", None)

    monkeypatch.setattr(tts, "MOCK_GPU", False)
    monkeypatch.setattr(tts, "_engine", FakeEngine())
    monkeypatch.setattr(tts, "_sample_rate", 24_000)

    audio = tts.synthesize_wav_streamed("hello", voice="default")

    assert is_valid_wav(audio)
    with wave.open(io.BytesIO(audio), "rb") as wav_file:
        assert wav_file.getframerate() == 24_000
        assert wav_file.getnframes() == 3


def test_force_buffered_tts_flag_skips_streaming_engine(monkeypatch):
    import src.main as main
    import src.tts as tts

    def fail_stream(*_args, **_kwargs):
        raise AssertionError("streaming path should not be used")

    monkeypatch.setenv("FISH_SPEECH_FORCE_BUFFERED_TTS", "true")
    monkeypatch.setattr(tts, "synthesize_pcm_chunks", fail_stream)
    monkeypatch.setattr(main, "synthesize", lambda _text,
                        voice="default": tts._make_silence_wav())

    assert list(main.audio_chunks("hello", "default", "pcm"))


def test_resolve_max_new_tokens_defaults_to_interactive_bound(monkeypatch):
    from src.tts import resolve_max_new_tokens

    monkeypatch.delenv("FISH_SPEECH_MAX_NEW_TOKENS", raising=False)

    assert resolve_max_new_tokens() == 128


def test_resolve_max_new_tokens_clamps_invalid_values(monkeypatch):
    from src.tts import resolve_max_new_tokens

    monkeypatch.setenv("FISH_SPEECH_MAX_NEW_TOKENS", "4096")
    assert resolve_max_new_tokens() == 1024

    monkeypatch.setenv("FISH_SPEECH_MAX_NEW_TOKENS", "8")
    assert resolve_max_new_tokens() == 96

    monkeypatch.setenv("FISH_SPEECH_MAX_NEW_TOKENS", "32")
    assert resolve_max_new_tokens() == 96

    monkeypatch.setenv("FISH_SPEECH_MAX_NEW_TOKENS", "not-a-number")
    assert resolve_max_new_tokens() == 128


def test_fish_runtime_options_default_to_stable_3060_profile(monkeypatch):
    from src.tts import resolve_runtime_options

    monkeypatch.delenv("FISH_SPEECH_MAX_NEW_TOKENS", raising=False)
    monkeypatch.delenv("FISH_SPEECH_CHUNK_LENGTH", raising=False)
    monkeypatch.delenv("FISH_SPEECH_TOP_P", raising=False)
    monkeypatch.delenv("FISH_SPEECH_REPETITION_PENALTY", raising=False)
    monkeypatch.delenv("FISH_SPEECH_TEMPERATURE", raising=False)
    monkeypatch.delenv("FISH_SPEECH_SEED", raising=False)
    monkeypatch.delenv("FISH_SPEECH_COMPILE", raising=False)

    options = resolve_runtime_options()

    assert options.max_new_tokens == 128
    assert options.chunk_length == 120
    assert options.top_p == 0.7
    assert options.repetition_penalty == 1.2
    assert options.temperature == 0.45
    assert options.seed == 42
    assert options.compile is False


def test_fish_runtime_options_clamp_invalid_values(monkeypatch):
    from src.tts import resolve_runtime_options

    monkeypatch.setenv("FISH_SPEECH_MAX_NEW_TOKENS", "2048")
    monkeypatch.setenv("FISH_SPEECH_CHUNK_LENGTH", "5")
    monkeypatch.setenv("FISH_SPEECH_TOP_P", "1.5")
    monkeypatch.setenv("FISH_SPEECH_REPETITION_PENALTY", "0.1")
    monkeypatch.setenv("FISH_SPEECH_TEMPERATURE", "2")
    monkeypatch.setenv("FISH_SPEECH_SEED", "-7")
    monkeypatch.setenv("FISH_SPEECH_COMPILE", "true")

    options = resolve_runtime_options()

    assert options.max_new_tokens == 1024
    assert options.chunk_length == 100
    assert options.top_p == 1.0
    assert options.repetition_penalty == 0.9
    assert options.temperature == 1.0
    assert options.seed == 7
    assert options.compile is True

    monkeypatch.setenv("FISH_SPEECH_TOP_P", "bad")
    monkeypatch.setenv("FISH_SPEECH_SEED", "bad")
    assert resolve_runtime_options().top_p == 0.7
    assert resolve_runtime_options().seed == 42


def test_resolve_voice_references_loads_named_voice(tmp_path, monkeypatch):
    import src.tts as tts

    @dataclass
    class FakeServeReferenceAudio:
        audio: bytes
        text: str

    fake_schema = types.ModuleType("tools.schema")
    fake_schema.ServeReferenceAudio = FakeServeReferenceAudio
    fake_tools = types.ModuleType("tools")
    monkeypatch.setitem(sys.modules, "tools", fake_tools)
    monkeypatch.setitem(sys.modules, "tools.schema", fake_schema)

    voices_dir = tmp_path / "voices"
    voices_dir.mkdir()
    (voices_dir / "alice.wav").write_bytes(b"RIFF....WAVE")
    (voices_dir / "alice.txt").write_text("你好，这是稳定参考音色。", encoding="utf8")
    monkeypatch.setattr(tts, "MODEL_PATH", str(tmp_path))

    references = tts.resolve_voice_references("alice")

    assert len(references) == 1
    assert references[0].audio == b"RIFF....WAVE"
    assert references[0].text == "你好，这是稳定参考音色。"


def test_resolve_voice_references_ignores_missing_default_voice(tmp_path, monkeypatch):
    import src.tts as tts

    monkeypatch.setattr(tts, "MODEL_PATH", str(tmp_path))

    assert tts.resolve_voice_references("default") == []
    assert tts.resolve_voice_references("missing") == []


def test_resolve_voice_references_rejects_path_traversal(tmp_path, monkeypatch):
    import src.tts as tts

    monkeypatch.setattr(tts, "MODEL_PATH", str(tmp_path))

    with pytest.raises(ValueError, match="Invalid voice id"):
        tts.resolve_voice_references("../secret")

    with pytest.raises(ValueError, match="Invalid voice id"):
        tts.resolve_voice_references("nested/alice")
