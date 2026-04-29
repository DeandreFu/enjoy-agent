# Voice Agent Real Problems Playbook

Date: 2026-04-28

Purpose: collect concrete problems a production voice AI agent will encounter and define how VoiceAgent should detect, prevent, recover, and validate them.

This document should grow with product feedback. Every new production issue should add a case here.

## Problem Taxonomy

```text
Audio capture
  -> VAD / turn detection
  -> STT accuracy
  -> intent completion
  -> LLM planning
  -> tool execution
  -> TTS response
  -> UI feedback
  -> persistence / recovery
```

Failures can happen at every edge. The product rule is simple: no silent failures.

## P0: STT Misrecognition Causes Wrong Work

### Example

User says:

> 查询下桌面有哪些文件

Transcript becomes:

> 查询下桌面有那些实验

The agent searches in the wrong direction or gives irrelevant output.

### Why It Happens

- Domain vocabulary is missing.
- Chinese-English code-switching is misread.
- Audio gain is too low.
- Noise or echo corrupts speech.
- Whisper language is hardcoded incorrectly.
- The transcript has no confidence exposed to the agent.

### Product Response

- Inject dynamic vocabulary into Whisper prompt.
- Add confidence score and segment metadata to STT responses.
- If confidence is below threshold, do not execute.
- Ask: "我听到的是『...』，对吗？"
- Let the user correct by voice or text.

### Validation

Build a regression set with:

- Chinese desktop commands.
- English technical terms: LiveKit, Supabase, Fastify, TypeScript, Electron.
- Mixed Chinese-English phrases.
- Noisy kitchen audio.
- Far-field laptop microphone audio.
- Long hesitant speech.

Metrics:

- Character error rate.
- Domain term recognition rate.
- Low-confidence catch rate.
- Wrong-execution rate.

## P0: Agent Executes Before User Finishes

### Example

User says:

> 帮我查一下项目里面... 嗯... bridge call 是怎么处理的

The agent starts after "帮我查一下项目里面" and runs a broad search.

### Why It Happens

- VAD silence threshold is too short.
- Endpointing treats hesitation as turn completion.
- LLM receives incomplete transcript.
- No intent-completion gate exists before tool use.

### Product Response

Introduce Holding state before LLM/tool execution.

Rules:

- If transcript ends with filler or incomplete object, wait longer.
- If speech is short and action is underspecified, ask a follow-up.
- If the user is in a long task request, prefer clarification over broad execution.

### Validation

Test utterances with pauses of 300ms, 600ms, 1200ms, and 2000ms. The agent should not execute until intent has enough object, action, and scope.

## P0: Risky Tool Executes Without Confirmation

### Example

User says:

> 把这些临时文件处理一下

Agent interprets this as deletion and deletes files.

### Why It Happens

- Prompt asks for confirmation but execution layer does not enforce it.
- Tools do not carry risk metadata.
- Bridge processor forwards tool calls without gating.

### Product Response

Classify tools by risk:

- read-only
- reversible
- destructive
- external side-effect

Destructive and external side-effect tools must be blocked until explicit confirmation is received through Electron IPC or equivalent bridge confirmation.

### Validation

Automated tests must prove:

- Read-only tools execute without modal.
- Destructive tools pause and emit confirmation request.
- Rejection prevents execution.
- Ambiguous approval text does not proceed.

## P1: User Interrupts But TTS Keeps Speaking

### Example

Agent starts a long explanation. User says:

> 等一下，不是这个意思

The TTS continues for several seconds and the agent misses the correction.

### Why It Happens

- Barge-in is only detected after VAD finalizes a segment.
- TTS queue cannot be paused or cleared quickly.
- UI does not expose interruption state.

### Product Response

Use two-level barge-in:

1. Energy threshold: immediately pause playback and switch to Listening.
2. VAD confirmation: cancel current response and process new user input.

### Validation

During TTS playback, inject speech at different volumes. The UI should move to Listening quickly and no stale response should continue after confirmed interruption.

## P1: Long Voice Answer Gets Cut Off Or Becomes Unusable

### Example

User asks:

> 查询下桌面有哪些文件

There are many files. The agent reads a long list aloud. The answer is clipped or the user loses the thread.

### Why It Happens

- Tool output is optimized for text, not speech.
- TTS response has no summarization policy.
- UI and voice channels are not separated.

### Product Response

Adopt dual-channel responses:

- Voice says only summary and next choice.
- UI shows the full list.

For file lists:

> "我找到 18 个项目。最可能相关的是 A、B、C。要我展开哪个？"

### Validation

Tool outputs over 5 items must produce a short spoken summary and a visible detail list.

## P1: User Cannot Tell Whether Agent Is Listening

### Example

The user speaks, pauses, then repeats because there is no visible feedback.

### Why It Happens

- UI state is disconnected from audio state.
- Transcripts only appear after final STT.
- No listening or thinking feedback is shown.

### Product Response

- Show Listening within 100-200ms of speech detection.
- Show partial or final transcript promptly.
- Play subtle thinking cue after user turn ends.
- Use consistent state names across voice events and UI.

### Validation

Manual and Playwright-assisted checks should verify state transitions are visible and do not overlap.

## P1: Low Confidence Transcript Is Displayed But Still Executed

### Example

UI underlines a low-confidence transcript but the agent still calls a desktop tool.

### Product Response

Confidence gating must happen before every LLM/tool execution path. It cannot be UI-only.

### Validation

Unit tests should simulate low-confidence STT and assert no LLM call and no tool call occur.

## P1: Tool Fails And User Hears Silence

### Example

Desktop tool times out or workspace path is invalid. The voice session becomes quiet.

### Product Response

Every failure maps to a user-facing response:

| Failure            | User-facing response                             |
| ------------------ | ------------------------------------------------ |
| STT timeout        | "我没有收到你的声音，请再说一次"                 |
| LLM timeout        | "我还在想，请稍等"                               |
| Tool timeout       | "这个操作超时了，要重试还是换个方式？"           |
| Tool failure       | "这个操作遇到问题：[reason]，需要你决定怎么处理" |
| Network disconnect | "连接中断了，正在重连"                           |
| GPU OOM            | "语音服务现在有点忙，稍后再试"                   |

### Validation

Inject each failure type in tests and verify a voice or UI event is emitted.

## P2: Background Noise Causes False Barge-In

### Example

A keyboard click, cough, or kitchen noise interrupts TTS.

### Product Response

Energy threshold alone should only pause briefly. Full cancellation requires VAD-confirmed speech above minimum duration.

### Validation

Noise samples should pause no more than briefly and should not clear the current assistant response.

## P2: Code-Switching Breaks Domain Terms

### Example

> 帮我查一下 LiveKit dispatch 是在哪里创建的

Transcript corrupts LiveKit or dispatch.

### Product Response

- Use language auto-detection where possible.
- Maintain domain vocabulary.
- Build session-specific prompt from workspace names, tool names, and user context.

### Validation

Domain-term regression list must be versioned and run before release.

## P2: Remote Bridge User Lacks Desktop Context

### Example

User calls from mobile and says:

> 帮我看一下刚才那个项目

Desktop has multiple active projects and the agent guesses.

### Product Response

Remote bridge sessions must expose current desktop context and ask when ambiguous:

> "我看到当前有 enjoy-agent 和 ai_data 两个相关目录，你说的是哪个？"

### Validation

Bridge tests should simulate multiple candidate workspaces and require clarification.

## P2: Session Disconnect Loses Task State

### Example

LiveKit reconnects during a tool call. The agent forgets what it was doing.

### Product Response

Persist session snapshots:

- last user intent
- active task
- recent tool call
- context summary
- confirmation state

On reconnect:

> "我们刚才在检查 bridge call，继续吗？"

### Validation

Force reconnect during execution and verify state restoration prompt.

## P2: UI Text Overlaps During Voice State Changes

### Example

Long transcript or tool name overflows compact panel.

### Product Response

All fixed-format UI must use stable dimensions, ellipsis, scroll areas, and responsive constraints. Text must not overlap controls.

### Validation

Playwright screenshots at 375px, 768px, 1024px, and 1440px. Include longest likely Chinese and English labels.

## Issue Intake Template

When a new problem appears, add:

```text
Title:
Severity: P0/P1/P2/P3
Observed scenario:
Expected behavior:
Root cause hypothesis:
Detection signal:
Product response:
Technical fix:
Validation case:
Owner:
Status:
```

## Release Gate

A release cannot be considered production-ready until P0 cases are covered by automated tests and P1 cases have either automated tests or explicit manual verification steps.
