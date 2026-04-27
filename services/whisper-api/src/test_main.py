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
