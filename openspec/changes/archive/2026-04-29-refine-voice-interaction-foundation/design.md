## Context

VoiceAgent already has the core realtime architecture in place: Electron and React Native clients connect to LiveKit rooms, the Node.js agent service runs the STT -> LLM -> TTS loop through LiveKit Agents, Whisper and Fish Speech are exposed through OpenAI-compatible HTTP APIs, and the desktop app can receive voice events and execute local tools through Electron IPC and LiveKit DataChannel messages.

The current production gap is interaction reliability. A commercial voice work assistant cannot proceed from uncertain speech into tool execution, cannot start work before the user finishes a hesitant utterance, cannot ignore interruption, and cannot fail silently when STT, LLM, TTS, network, GPU, or tools degrade.

This design keeps the existing LiveKit-based architecture and adds gates, shared contracts, and validation around the voice loop.

## Goals / Non-Goals

**Goals:**

- Add confidence-aware STT behavior and clarification before LLM/tool execution.
- Add dynamic recognition context for domain vocabulary and mixed Chinese-English use.
- Add turn-taking policy that distinguishes speech end from intent completion.
- Add barge-in behavior for user interruption during TTS.
- Add voice-appropriate long-result summarization policy.
- Add user-facing failure feedback for recoverable pipeline failures.
- Extend desktop feedback and debug scenarios so the behavior is visible and testable.

**Non-Goals:**

- Do not redesign the entire Electron desktop surface; that belongs to `redesign-desktop-voice-surface`.
- Do not implement high-risk desktop tool confirmation policy; that belongs to `harden-desktop-tool-execution`.
- Do not introduce a new agent framework or replace LiveKit Agents.
- Do not add WhatsApp/SIP provider integrations in this change.
- Do not change Supabase auth or database ownership rules.

## Decisions

### Decision: Keep LiveKit Agents as the realtime voice spine

The implementation SHALL preserve the existing LiveKit room, AgentSession, DataChannel, and voice-event architecture. Voice interaction refinement will be added as policy and contract layers around the existing STT, LLM, TTS, and desktop feedback paths.

Alternative considered: migrate the voice loop to OpenAI Realtime Agents. Rejected because it would couple the product to one realtime provider, reduce the value of self-hosted Whisper/Fish Speech, complicate Chinese and local provider routing, and weaken the private deployment story.

### Decision: Gate low-confidence transcripts before LLM planning

Whisper responses SHALL include confidence metadata. The agent service SHALL evaluate transcript confidence before invoking the LLM or desktop tools. Low-confidence transcripts SHALL emit a clarification event and wait for user confirmation or correction.

Alternative considered: display confidence only in the desktop UI while still passing transcripts to the LLM. Rejected because UI-only confidence still allows wrong tool execution and does not protect remote bridge sessions.

### Decision: Build STT recognition context from shared and session-specific vocabulary

The agent service SHALL construct recognition context from shared domain vocabulary, workspace/tool names, and active session context, and pass it to Whisper through an explicit request field or header.

Alternative considered: maintain only static Whisper prompts. Rejected because workspace names, user vocabulary, and task-specific tool names change per session and are exactly the terms most likely to be misrecognized.

### Decision: Add a Holding state between speech end and execution

The agent SHALL treat VAD speech end as a candidate boundary, not as permission to execute. A Holding state SHALL allow brief continuation, self-correction, or clarification before LLM/tool work starts.

Alternative considered: only tune VAD silence thresholds. Rejected because silence duration alone cannot distinguish a complete request from a hesitant or underspecified one.

### Decision: Implement two-level barge-in semantics

During TTS, local speech energy SHALL trigger quick pause/listening feedback, and VAD-confirmed speech SHALL cancel the current assistant output and process the new user turn.

Alternative considered: wait for final VAD before changing UI or audio behavior. Rejected because users experience that as the assistant talking over them.

### Decision: Split voice summary from visual details

Long tool results SHALL be converted into short speech-ready summaries while full details remain in UI/logs. This prevents TTS stalls and makes voice responses useful.

Alternative considered: read complete tool output aloud. Rejected because long lists are hard to follow, can be clipped, and have already been identified as a demo failure mode.

### Decision: Surface recoverable failures as voice events and user messages

Recoverable STT, LLM, TTS, network, GPU, and tool failures SHALL map to user-facing messages. The system SHALL avoid silent failure by emitting typed voice events that the desktop UI can render and the debug harness can capture.

Alternative considered: rely on logs and developer diagnostics. Rejected because production users need immediate feedback and a next action, not just logs.

### Decision: Keep Electron security boundaries unchanged

Desktop UI changes and interruption controls SHALL use the existing Electron contextBridge model through `window.electronAPI`; renderer code SHALL NOT import or expose `ipcRenderer` directly. Any main-process behavior required by this change must be mediated by typed IPC wrappers.

Alternative considered: add direct renderer IPC shortcuts for fast interruption controls. Rejected because it violates the Electron security constraint: `nodeIntegration: false`, `contextIsolation: true`, and renderer-main communication only through the preload contextBridge.

## Risks / Trade-offs

- Confidence metadata can be provider-specific -> Normalize to a simple shared confidence model and keep raw segment data optional for diagnostics.
- Clarification can slow down fluent conversations -> Apply thresholds and only clarify below confidence or intent-completion gates.
- Holding state can feel laggy -> Use visible feedback and tuned timeout defaults; prioritize avoiding wrong execution over shaving a few hundred milliseconds.
- Barge-in can false-trigger on noise -> Use two-level behavior: energy pauses, VAD confirmation cancels.
- Speech-shaped summaries can hide useful details -> Preserve full details in UI/logs and offer follow-up choices.
- More voice event variants increase schema complexity -> Use Zod discriminated unions in shared protocol packages and add focused tests.

## Migration Plan

1. Add shared constants and schemas behind backward-compatible optional fields.
2. Extend Whisper API response with confidence while preserving existing `text` response behavior.
3. Add agent-side confidence and turn-taking gates with conservative defaults enabled by env configuration.
4. Extend desktop rendering to show new states without removing existing transcript/state/error rendering.
5. Add debug scenarios and fixture-based tests.
6. Tune thresholds using local E2E harness output.

Rollback strategy:

- Disable confidence clarification with `WHISPER_CONFIRM_ON_LOW_CONFIDENCE=false` while keeping confidence telemetry.
- Revert turn-taking thresholds through environment defaults without changing client builds.
- Keep old desktop event variants accepted so older agents and newer clients can coexist during deployment.
- If barge-in behavior proves unstable, disable cancellation while retaining visual interruption events for diagnostics.

## Open Questions

- Which exact confidence transform should map faster-whisper `avg_logprob` into a normalized 0-1 confidence score?
- Should partial transcripts come from Whisper streaming, LiveKit transcription events, or final-only events for this first change?
- What default threshold best balances Chinese daily speech and technical mixed-language commands?
- Which audio preprocessing dependencies are acceptable for the deployed GPU image size and startup time?
