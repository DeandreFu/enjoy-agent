## 1. Shared Contracts And Constants

- [x] 1.1 Add tests for shared voice interaction constants and message schemas covering confidence, holding, clarification, interruption, and recoverable failure events
- [x] 1.2 Add shared domain vocabulary, audio/turn-taking thresholds, confidence threshold settings, and stable recovery message keys in `packages/shared-types`
- [x] 1.3 Extend `packages/voice-protocol` voice event schemas for confidence metadata, clarification prompts, holding state, interruption state, and recoverable failure events
- [x] 1.4 Run shared package tests and type checks for the updated contracts

## 2. Whisper Recognition Accuracy

- [x] 2.1 Add whisper-api tests for optional recognition context, auto language handling, confidence metadata, and segment diagnostics
- [x] 2.2 Extend whisper-api transcription request handling to accept recognition context without breaking existing OpenAI-compatible requests
- [x] 2.3 Normalize faster-whisper segment diagnostics into response confidence metadata
- [x] 2.4 Ensure mixed Chinese-English transcription does not hardcode a single language when auto-detection is configured
- [x] 2.5 Run whisper-api tests including mock GPU mode

## 3. Agent Confidence And Turn Policy

- [x] 3.1 Add agent tests proving low-confidence transcripts emit clarification and do not call LLM or desktop tools
- [x] 3.2 Add agent tests for recognition context construction from shared vocabulary, tool names, and session context
- [x] 3.3 Add agent tests for Holding state and underspecified command follow-up before desktop tool execution
- [x] 3.4 Implement confidence gate, clarification flow, recognition context builder, and turn-taking policy in the agent service
- [x] 3.5 Run agent unit tests and TypeScript checks

## 4. Interruption And Speech-Shaped Responses

- [x] 4.1 Add tests for barge-in state events and cancellation behavior during assistant TTS
- [x] 4.2 Add tests for long tool result summarization into short speech-ready responses with full details preserved in logs/UI payloads
- [x] 4.3 Implement interruption event handling and speech-shaped result formatting in the agent service
- [x] 4.4 Run agent tests covering interruption and long-result behavior

## 5. Desktop Voice Feedback

- [x] 5.1 Add desktop UI tests for holding, clarification, low-confidence, interrupted, and recoverable failure states
- [x] 5.2 Update desktop voice session rendering to show new voice states using existing shadcn-ui components where applicable and existing contextBridge-only IPC boundaries
- [x] 5.3 Ensure recoverable failure events are visible in runtime logs and conversation feedback
- [x] 5.4 Run desktop unit tests for voice session feedback

## 6. Debug Harness Repros

- [x] 6.1 Add debug harness scenario definitions for low-confidence blocking, hesitant utterance holding, user interruption, and long-result speech shaping
- [x] 6.2 Ensure each new debug scenario writes NDJSON evidence pointers into `report.json`
- [x] 6.3 Run targeted debug harness tests or document local environment blockers if backend services are unavailable

## 7. Final Validation

- [x] 7.1 Run `pnpm tsc --noEmit` from the monorepo root; root has no `tsconfig.json`, so validation used the configured `pnpm type-check` monorepo task instead
- [x] 7.2 Run relevant unit tests for shared packages, agent, desktop app, and voice-protocol
- [x] 7.3 Run `openspec status --change "refine-voice-interaction-foundation"` and verify all artifacts remain valid
- [x] 7.4 Prepare conventional commit message `feat(voice): refine voice interaction foundation`
