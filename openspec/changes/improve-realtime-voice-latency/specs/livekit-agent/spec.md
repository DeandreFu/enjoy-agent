## MODIFIED Requirements

### Requirement: TTS plugin wiring

The agent SHALL use `@livekit/agents-plugin-openai` TTS with `baseURL` pointing to `FISH_SPEECH_API_URL`, and the TTS integration SHALL forward streamed response audio to the LiveKit voice session without waiting for the full utterance when the upstream service streams chunks.

#### Scenario: FISH_SPEECH_API_URL missing throws on startup

- **WHEN** `FISH_SPEECH_API_URL` env var is not set
- **THEN** `createFishTTS()` throws an error

#### Scenario: Streamed TTS chunks reach LiveKit promptly

- **WHEN** Fish Speech returns response body chunks for an assistant utterance
- **THEN** the agent forwards audio frames to the LiveKit room before the final chunk is generated

## ADDED Requirements

### Requirement: Voice latency telemetry forwarding

The agent SHALL emit or log timing markers for first TTS request, first TTS chunk received, and first audio frame published.

#### Scenario: Agent logs first audio markers

- **WHEN** a voice turn produces assistant speech
- **THEN** debug logs contain first TTS request, first TTS chunk, and first audio publish timestamps
