## Why

The desktop voice session can now connect and play agent audio, but the user cannot see what the agent heard, whether it is thinking, whether transcription failed, or what was said previously. This makes normal local voice conversation feel unreliable and makes latency/GPU tuning hard to diagnose.

## What Changes

- Stream agent session events back to the desktop renderer over LiveKit data messages.
- Show a first-class conversation timeline, live transcript/status, and runtime log in the Voice Session screen.
- Persist recent conversation turns locally through the existing Electron store bridge.
- Surface STT/LLM/TTS metrics and errors in the UI so complex utterance failures are visible.
- Prepare runtime tuning for smoother local RTX 3060 voice interaction once feedback is visible.

## Impact

- `packages/voice-protocol`: add zod schemas for voice session events.
- `services/agent`: publish voice session state/transcript/message/error/metric events.
- `apps/desktop-app`: parse events, render feedback, and persist recent turns locally.
- Tests cover protocol parsing, agent event publishing, and the desktop voice UI.
