## 1. Realtime Feedback

- [x] 1.1 Add zod schemas for voice session events in `packages/voice-protocol`.
- [x] 1.2 Publish agent state, user state, transcripts, messages, metrics, and errors as LiveKit data messages.
- [x] 1.3 Parse voice session events in the desktop renderer without manual external-data guards.
- [x] 1.4 Render a conversation timeline, live status, transcript preview, and runtime log in `VoiceSession`.

## 2. Persistence

- [x] 2.1 Persist recent conversation messages locally through `window.electronAPI.storeSet`.
- [x] 2.2 Restore local conversation messages when the voice page opens.

## 3. Runtime Diagnosis

- [x] 3.1 Show STT/LLM/TTS metrics and errors in the UI.
- [x] 3.2 Use the visible feedback to diagnose complex utterance no-response cases.
- [x] 3.3 Tune endpointing/preemptive generation only after logs show the bottleneck.
- [x] 3.4 Enable desktop-room tool calls after validation showed the agent refused desktop file access.
- [x] 3.5 Cap Fish Speech generation and expose TTS speed config after logs showed runaway synthesis.
- [x] 3.6 Bound desktop file-list tool output after validation showed long listings stalled spoken replies.

## 4. Validation

- [x] 4.1 Run focused unit tests for protocol, agent, and desktop voice session UI.
- [x] 4.2 Run `pnpm debug:doctor` and a manual complex-utterance validation.
