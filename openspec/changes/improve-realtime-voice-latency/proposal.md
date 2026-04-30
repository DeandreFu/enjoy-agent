## Why

Developer validation shows the desktop voice loop still feels unstable even when the UI remains usable: users need immediate feedback after they finish speaking, an audible cue when the assistant starts, and TTS playback that begins with the first generated audio instead of waiting for a full sentence.

## What Changes

- Add measurable latency-perception requirements for the desktop voice loop: visual or audio feedback within 200ms after user speech ends, and an assistant-start cue within the first 50ms of assistant speaking.
- Convert Fish Speech synthesis from full-buffer generation to streaming audio chunks where the underlying engine supports it.
- Ensure the LiveKit agent TTS path forwards streamed audio promptly instead of buffering until complete audio is available.
- Add debug/benchmark instrumentation for perceived latency milestones: user speech end, first thinking cue, first assistant cue, first TTS byte/chunk, and first audible playback.

## Capabilities

### New Capabilities

- `realtime-voice-latency`: Perceived-latency contract for user-turn feedback, assistant start cues, and streamed TTS playback.

### Modified Capabilities

- `fish-speech-api`: TTS endpoint behavior changes from full-buffer-only synthesis toward stream-first audio chunk delivery.
- `livekit-agent`: Agent TTS integration must consume/forward streamed speech audio without waiting for an entire utterance.
- `voice-session-ui`: Desktop UI must surface immediate visual/audio feedback for turn boundaries without intrusive popups.

## Impact

- `services/fish-speech-api/src/tts.py` and `services/fish-speech-api/src/main.py`: streaming synthesis API, tests, and error handling.
- `services/agent/src/plugins/fish-tts.ts` and agent session configuration: verify or replace OpenAI-compatible TTS plugin behavior when upstream streaming is insufficient.
- `apps/desktop-app/src/contexts/DesktopSessionContext.tsx` and floating island UI: latency cues, audio cue playback, and visual feedback.
- Debug tooling and benchmarks: add timing assertions and logs for first-feedback and first-audio milestones.
