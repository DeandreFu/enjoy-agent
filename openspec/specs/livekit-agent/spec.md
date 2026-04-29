# livekit-agent Specification

## Purpose

TBD - created by archiving change build-base-services. Update Purpose after archive.

## Requirements

### Requirement: Voice session lifecycle

The agent SHALL connect to a LiveKit room, wait for a human participant, then start a voice pipeline with Whisper STT + OpenAI LLM + Fish Speech TTS.

#### Scenario: Session starts on participant join

- **WHEN** a human participant joins a session room
- **THEN** the agent starts the voice.AgentSession

#### Scenario: Bridge session detected from room name

- **WHEN** the room name starts with `bridge:`
- **THEN** the agent enables desktop tools and bridge processor

### Requirement: STT plugin wiring

The agent SHALL use `@livekit/agents-plugin-openai` STT with `baseURL` pointing to `WHISPER_API_URL`.

#### Scenario: WHISPER_API_URL missing throws on startup

- **WHEN** `WHISPER_API_URL` env var is not set
- **THEN** `createWhisperSTT()` throws an error

### Requirement: TTS plugin wiring

The agent SHALL use `@livekit/agents-plugin-openai` TTS with `baseURL` pointing to `FISH_SPEECH_API_URL`.

#### Scenario: FISH_SPEECH_API_URL missing throws on startup

- **WHEN** `FISH_SPEECH_API_URL` env var is not set
- **THEN** `createFishTTS()` throws an error

### Requirement: Desktop bridge tools

The agent SHALL expose desktop tools (screenshot, run-command) via LiveKit DataChannel when in bridge mode.

#### Scenario: Desktop tools registered in bridge session

- **WHEN** the room is a bridge room
- **THEN** `createDesktopTools` is called and tools are passed to the agent

### Requirement: Bridge hangup handling

The agent SHALL disconnect from the room when a `bridge:hangup` DataChannel message is received.

#### Scenario: Hangup message disconnects agent

- **WHEN** a `bridge:hangup` JSON message is received on the DataChannel
- **THEN** the agent calls `room.disconnect()`

### Requirement: VAD pre-warming

The agent SHALL load the Silero VAD model during `prewarm` to avoid cold-start latency on first session.

#### Scenario: VAD loaded before first session

- **WHEN** the worker process starts
- **THEN** `silero.VAD.load()` is called and stored in `proc.userData`

### Requirement: Production Docker image

The agent SHALL have a production Dockerfile that builds the TypeScript source and runs as a LiveKit worker.

#### Scenario: Container starts and connects to LiveKit

- **WHEN** the image is run with `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`
- **THEN** the agent worker process starts without errors
