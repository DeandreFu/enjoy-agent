## 1. Baseline Measurement

- [ ] 1.1 Add benchmark fields for user speech end, first UI feedback, assistant speaking start, first TTS chunk, and first renderer playback.
- [ ] 1.2 Extend debug harness NDJSON schema/cookbook with perceived-latency milestones.
- [ ] 1.3 Capture current buffered TTS baseline with `pnpm voice:bench` and a desktop debug run.
- [ ] 1.4 Verify baseline tasks with unit tests and documented sample output.

## 2. Fish Speech Streaming

- [ ] 2.1 Add tests for Fish Speech engine chunk output using a mocked streaming inference iterator.
- [ ] 2.2 Implement stream-first synthesis for `response_format: "pcm"` without waiting for final utterance audio.
- [ ] 2.3 Preserve valid full WAV output for `response_format: "wav"` by framing streamed chunks safely.
- [ ] 2.4 Add a rollback feature flag that forces the existing buffered synthesis path.
- [ ] 2.5 Run Fish Speech API tests and a local GPU smoke check.

## 3. Agent TTS Forwarding

- [ ] 3.1 Add tests or harness assertions proving streamed HTTP chunks reach the LiveKit agent before final synthesis completes.
- [ ] 3.2 Verify `@livekit/agents-plugin-openai` streams Fish Speech response bodies; if it buffers, implement a minimal custom TTS adapter.
- [ ] 3.3 Emit timing markers for first TTS request, first TTS chunk, and first audio frame publish.
- [ ] 3.4 Run agent tests and a debug E2E turn with streamed audio enabled.

## 4. Desktop Perceived-Latency UI

- [ ] 4.1 Add tests for the 200ms user-turn feedback rule and 50ms assistant-start cue rule.
- [ ] 4.2 Wire renderer cue telemetry into the debug bridge without exposing raw `ipcRenderer`.
- [ ] 4.3 Add settings-ready mute hooks for cues, while keeping default cues very short and low-volume.
- [ ] 4.4 Run desktop unit tests, lint, build, and floating-island E2E.

## 5. Validation & Finalization

- [ ] 5.1 Run OpenSpec strict validation for `improve-realtime-voice-latency`.
- [ ] 5.2 Record before/after latency numbers in `doc/cases/` or `docs/debug/`.
- [ ] 5.3 Manually validate with developer voice hardware: first feedback, first assistant cue, and first audible TTS chunk.
- [ ] 5.4 Commit as `feat(voice): improve realtime latency perception`.
