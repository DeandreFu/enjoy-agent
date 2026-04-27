import io
import os
import wave

import pytest
from httpx import AsyncClient, ASGITransport

os.environ.setdefault("MOCK_GPU", "true")

from src.main import app  # noqa: E402


def is_valid_wav(data: bytes) -> bool:
    """Check if bytes start with a valid RIFF WAV header."""
    return data[:4] == b"RIFF" and data[8:12] == b"WAVE"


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
