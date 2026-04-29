## Why

The current demo proves that Electron, LiveKit, Whisper, Fish Speech, and the agent service can form a working voice loop, but production use is still fragile: speech can be misrecognized, long or hesitant utterances can execute too early, TTS can continue after the user interrupts, and failures can leave the user facing silence.

This change establishes the voice interaction foundation required before commercial desktop work automation: the system must hear reliably, wait for complete intent, remain interruptible, summarize speech output appropriately, and always surface recoverable errors.

## What Changes

- Add STT confidence and clarification behavior so low-confidence transcripts do not proceed into LLM planning or desktop tool execution.
- Add dynamic speech-recognition context for domain vocabulary, workspace terms, tool names, and mixed Chinese-English usage.
- Add turn-taking controls for hesitant or incomplete utterances, including a visible holding state before execution.
- Add barge-in behavior so user speech during TTS quickly pauses or cancels the current assistant response.
- Add speech-shaped response rules so long tool results are summarized for voice while details remain available in UI/logs.
- Add user-facing failure feedback for STT, LLM, TTS, tool, network, and GPU pressure cases.
- Extend debug coverage with deterministic regression scenarios for confidence gating, premature execution, interruption, and long-list speech output.

## Capabilities

### New Capabilities

- `speech-recognition-confidence`: Covers dynamic STT context, confidence metadata, low-confidence clarification, and code-switching/domain vocabulary behavior.
- `voice-turn-taking-control`: Covers holding state, no-rush execution, barge-in, and speech-shaped long-result handling.
- `voice-interaction-failure-feedback`: Covers user-facing recovery messages and event/log behavior for voice pipeline failures.

### Modified Capabilities

- `desktop-voice-session`: Extends the desktop session feedback contract to display holding, clarification, confidence, interruption, and recoverable failure states.
- `ai-debug-e2e-harness`: Extends debug scenarios to validate the new voice interaction foundation end to end.

## Impact

- `services/whisper-api/`: transcription request/response contract, language handling, audio preprocessing, confidence metadata.
- `services/agent/`: STT/LLM/TTS session configuration, confidence gates, turn-taking policy, barge-in handling, speech-shaped summaries, failure mapping.
- `packages/shared-types/`: shared vocabulary, audio thresholds, voice interaction constants, and user-facing error messages.
- `packages/voice-protocol/`: voice event schema extensions for confidence, clarification, holding, interruption, and failure states as needed.
- `apps/desktop-app/`: voice session state rendering and interruption/confirmation feedback through the existing contextBridge-only IPC model.
- `scripts/debug/` and `apps/desktop-app/src/e2e/`: deterministic regression coverage for voice foundation scenarios.
