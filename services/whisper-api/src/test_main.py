import io
import os
import struct
import wave

import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport

os.environ.setdefault("MOCK_GPU", "true")

from src.main import app  # noqa: E402


def make_wav_bytes(duration_s: float = 0.1, sample_rate: int = 16000) -> bytes:
    """Generate a minimal valid WAV file in memory."""
    num_samples = int(sample_rate * duration_s)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00" * num_samples)
    return buf.getvalue()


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
async def test_transcription_mock_gpu(transport):
    wav_bytes = make_wav_bytes()
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/transcriptions",
            files={"file": ("audio.wav", wav_bytes, "audio/wav")},
            data={"model": "whisper-1"},
        )
    assert resp.status_code == 200
    assert resp.json()["text"] == "[mock transcription]"
    assert resp.json()["confidence"] == 1.0
    assert resp.json()["segments"][0]["text"] == "[mock transcription]"


@pytest.mark.asyncio
async def test_transcription_with_language(transport):
    wav_bytes = make_wav_bytes()
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/transcriptions",
            files={"file": ("audio.wav", wav_bytes, "audio/wav")},
            data={"model": "whisper-1", "language": "zh"},
        )
    assert resp.status_code == 200
    assert "text" in resp.json()


@pytest.mark.asyncio
async def test_transcription_accepts_initial_prompt_form_field(transport):
    wav_bytes = make_wav_bytes()
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/transcriptions",
            files={"file": ("audio.wav", wav_bytes, "audio/wav")},
            data={
                "model": "whisper-1",
                "initial_prompt": "LiveKit Supabase Electron TypeScript",
            },
        )
    assert resp.status_code == 200
    assert resp.json()["text"] == "[mock transcription]"


@pytest.mark.asyncio
async def test_transcription_accepts_initial_prompt_header(transport):
    wav_bytes = make_wav_bytes()
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/transcriptions",
            headers={"X-Initial-Prompt": "BridgeProcessor AgentSession"},
            files={"file": ("audio.wav", wav_bytes, "audio/wav")},
            data={"model": "whisper-1"},
        )
    assert resp.status_code == 200
    assert resp.json()["confidence"] == 1.0


@pytest.mark.asyncio
async def test_transcription_omits_language_for_auto_detection(transport, monkeypatch):
    import src.main as m

    captured = {}

    def fake_transcribe_audio(audio_bytes, language=None, initial_prompt=None):
        captured["language"] = language
        captured["initial_prompt"] = initial_prompt
        return {
            "text": "帮我查 LiveKit dispatch",
            "confidence": 0.87,
            "segments": [],
        }

    monkeypatch.setattr(m, "transcribe_audio", fake_transcribe_audio)
    wav_bytes = make_wav_bytes()
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/transcriptions",
            files={"file": ("audio.wav", wav_bytes, "audio/wav")},
            data={"model": "whisper-1"},
        )

    assert resp.status_code == 200
    assert captured["language"] is None
    assert captured["initial_prompt"] is None
    assert resp.json()["confidence"] == 0.87


def test_mock_transcription_returns_segment_diagnostics():
    from src.transcribe import transcribe_audio

    result = transcribe_audio(make_wav_bytes(), initial_prompt="LiveKit")
    assert result["text"] == "[mock transcription]"
    assert result["confidence"] == 1.0
    assert result["segments"] == [
        {
            "text": "[mock transcription]",
            "confidence": 1.0,
            "avg_logprob": 0.0,
        }
    ]


def test_whisper_runtime_options_default_to_3060_realtime_profile(monkeypatch):
    from src.transcribe import resolve_runtime_options

    monkeypatch.delenv("WHISPER_COMPUTE_TYPE", raising=False)
    monkeypatch.delenv("WHISPER_BEAM_SIZE", raising=False)
    monkeypatch.delenv("WHISPER_VAD_FILTER", raising=False)
    monkeypatch.delenv("WHISPER_CPU_THREADS", raising=False)
    monkeypatch.delenv("WHISPER_NUM_WORKERS", raising=False)

    options = resolve_runtime_options()

    assert options.compute_type == "float16"
    assert options.beam_size == 5
    assert options.vad_filter is False
    assert options.cpu_threads == 4
    assert options.num_workers == 1


def test_whisper_runtime_options_clamp_invalid_values(monkeypatch):
    from src.transcribe import resolve_runtime_options

    monkeypatch.setenv("WHISPER_COMPUTE_TYPE", "int8")
    monkeypatch.setenv("WHISPER_BEAM_SIZE", "99")
    monkeypatch.setenv("WHISPER_VAD_FILTER", "false")
    monkeypatch.setenv("WHISPER_CPU_THREADS", "0")
    monkeypatch.setenv("WHISPER_NUM_WORKERS", "8")

    options = resolve_runtime_options()

    assert options.compute_type == "int8"
    assert options.beam_size == 10
    assert options.vad_filter is False
    assert options.cpu_threads == 1
    assert options.num_workers == 4

    monkeypatch.setenv("WHISPER_COMPUTE_TYPE", "bad")
    monkeypatch.setenv("WHISPER_BEAM_SIZE", "bad")
    assert resolve_runtime_options().compute_type == "float16"
    assert resolve_runtime_options().beam_size == 5


@pytest.mark.asyncio
async def test_transcription_missing_file(transport):
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/transcriptions",
            data={"model": "whisper-1"},
        )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_auth_skipped_when_no_key_set(transport, monkeypatch):
    monkeypatch.delenv("WHISPER_API_KEY", raising=False)
    import src.main as m
    m.WHISPER_API_KEY = ""
    wav_bytes = make_wav_bytes()
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/transcriptions",
            files={"file": ("audio.wav", wav_bytes, "audio/wav")},
        )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_auth_enforced_when_key_set(transport, monkeypatch):
    import src.main as m
    m.WHISPER_API_KEY = "secret-key"
    wav_bytes = make_wav_bytes()
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/transcriptions",
            headers={"Authorization": "Bearer wrong-key"},
            files={"file": ("audio.wav", wav_bytes, "audio/wav")},
        )
    assert resp.status_code == 401
    m.WHISPER_API_KEY = ""


@pytest.mark.asyncio
async def test_auth_valid_key_accepted(transport, monkeypatch):
    import src.main as m
    m.WHISPER_API_KEY = "secret-key"
    wav_bytes = make_wav_bytes()
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/v1/audio/transcriptions",
            headers={"Authorization": "Bearer secret-key"},
            files={"file": ("audio.wav", wav_bytes, "audio/wav")},
        )
    assert resp.status_code == 200
    m.WHISPER_API_KEY = ""
