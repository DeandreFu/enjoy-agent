# Voice Agent Product And UX

Date: 2026-04-28

## Product Shape

VoiceAgent should have two related but distinct product surfaces.

```text
React Native app                         Electron app
Daily voice companion                    Voice work assistant
Remote bridge controller                 Local execution runtime
Light conversation                       Tool progress and confirmations
Low-friction mobile access               Trust, audit, workspace context
```

The Electron app is the first commercial surface. The mobile app is the companion and remote entry point.

## Core Product Principle

State is content.

In a voice-agent application, the most important UI question is not "what page is the user on?" It is:

- Is the assistant listening?
- Is it still waiting for the user to finish?
- Did it understand correctly?
- Is it thinking?
- Is it speaking?
- Is it executing a tool?
- Does it need confirmation?
- Did something fail?

The UI should show those states directly and avoid decorative chrome.

## Desktop Interaction Model

### Desktop Primary Loop

```text
Idle
  -> user starts session
Listening
  -> VAD detects possible end of turn
Holding
  -> wait briefly for continuation or self-correction
Transcribing
  -> show partial/final transcript
Clarifying
  -> low confidence or risky ambiguity
Thinking
  -> LLM planning
Executing
  -> desktop tool call or workflow step
Confirming
  -> user approval needed
Speaking
  -> concise voice summary
Done / Idle
```

The user should always understand what the agent is doing without reading a long transcript.

### Minimal Always-On Surface

A small persistent desktop affordance should show current state. It can be an orb, tray status, or compact floating panel. The reference in the existing refinement guide is a Dynamic-Island-like shape: small when idle, expanded when active.

Recommended desktop states:

| State        | Meaning                                          | UI treatment                                 |
| ------------ | ------------------------------------------------ | -------------------------------------------- |
| Idle         | Connected but not actively processing            | Small neutral orb or tray state              |
| Listening    | Mic active and speech detected                   | Pulse, transcript preview                    |
| Holding      | User may continue speaking                       | Gentle wait indicator, no execution yet      |
| Transcribing | STT is finalizing                                | Rolling text, confidence indication          |
| Clarifying   | Agent needs confirmation of transcript or intent | Inline question with confirm/correct choices |
| Thinking     | LLM is planning                                  | Subtle animated indicator and optional sound |
| Executing    | Tool or workflow running                         | Tool name, progress, elapsed time            |
| Confirming   | Action requires explicit user approval           | Modal/sheet/dialog, never hidden             |
| Speaking     | TTS output playing                               | Audio-reactive state, interrupt affordance   |
| Error        | Recoverable failure                              | Clear reason and next choice                 |

## What Matters In Voice UX

### 1. The User Must Know They Are Being Heard

The product should show partial or recent transcript immediately. Even if full streaming STT is not available yet, show user-state and final transcript events as soon as possible.

A transcript is not just history. It is a correction surface.

### 2. The Assistant Must Not Rush

A common demo failure is early execution. The user starts with "帮我查一下..." and then pauses while thinking. If the agent executes after the first phrase, it creates expensive wrong work.

Use an explicit Holding state before execution:

```text
Speech end detected
  -> wait configured silence threshold
  -> if transcript has incomplete intent, ask or wait
  -> if confidence low, clarify
  -> if action is risky, confirm
  -> then execute
```

### 3. Voice Replies Must Be Shorter Than Text Replies

Long answers should be split:

- Voice: short summary and next decision.
- UI: details, logs, file lists, tool output.

Example:

> Voice: "桌面有 18 个项目，我看到 3 个可能相关：enjoy-agent、ai_data 和 deployment notes。要我展开哪个？"

The UI can show the full list.

### 4. Interruption Is A First-Class Control

Users interrupt because:

- The agent misunderstood.
- The answer is too long.
- They changed their mind.
- They remembered a constraint.

Interruption should stop TTS quickly and visibly move to Listening. Do not treat it as an error.

### 5. Confirmation Must Be Layered

Prompt rules are not enough. The execution layer must enforce confirmation for high-risk tools.

Recommended risk levels:

| Risk                 | Examples                                   | UX                                |
| -------------------- | ------------------------------------------ | --------------------------------- |
| Read-only            | list files, read file, search              | no modal, show progress           |
| Reversible           | create draft, generate summary             | inline confirmation optional      |
| Destructive          | delete, overwrite, commit, send            | blocking confirmation             |
| External side-effect | send email/message, submit form, API write | blocking confirmation and summary |

## Desktop Screen Design

### Keep

- Current state.
- Last user transcript.
- Latest assistant summary.
- Active tool name and progress.
- Confirmation controls.
- Stop and interrupt controls.
- Error reason and retry/cancel choice.

### Delete Or Hide By Default

- Large static welcome text.
- Marketing explanations inside the app.
- Full raw logs in the primary surface.
- Decorative cards.
- Large hero sections.
- Dense settings during active voice flow.

### Recommended Layout

```text
┌────────────────────────────────────┐
│ Listening...                       │
│                                    │
│ You: 查询下桌面有哪些文件          │
│                                    │
│ Executing: desktop_list_files      │
│ 2.1s                               │
│                                    │
│ [Stop]                 [Expand]    │
└────────────────────────────────────┘
```

For long output, expand to a panel:

```text
┌────────────────────────────────────┐
│ Result                             │
│ 18 files found                     │
│                                    │
│ Relevant                          │
│ - enjoy-agent                      │
│ - ai_data                          │
│ - deployment notes                 │
│                                    │
│ Next                               │
│ [Open enjoy-agent] [Search] [Stop] │
└────────────────────────────────────┘
```

## Mobile Product Design

Mobile should feel more conversational and lighter. It should support:

- Start voice session.
- Continue daily conversation.
- Choose a desktop device.
- Initiate a remote bridge call.
- Review concise task summaries.

Mobile should not expose heavy desktop tool logs by default. The remote bridge UX should feel like calling a trusted assistant connected to your work computer.

## IM And Telephony Direction

The long-term abstraction should be channel-based, not WhatsApp-specific.

```text
Channel adapter
  -> WhatsApp / SIP / phone / future IM
  -> normalized user message or audio stream
  -> bridge session
  -> agent orchestration
  -> desktop execution
  -> channel response
```

This avoids binding the architecture to one vendor before product behavior is stable.

## UX Acceptance Criteria

A session is acceptable only if:

- The user can tell whether the app is listening.
- The user can see or hear when speech has been captured.
- Low-confidence speech does not silently proceed to execution.
- The user can interrupt TTS.
- Long tool results are summarized by voice and shown visually.
- Risky actions require explicit confirmation.
- Failures produce a clear user-facing response.
- The UI remains readable at 375px, 768px, 1024px, and 1440px widths.

## Immediate Product Scope

First production refinement scope:

1. Recognition confidence and clarification.
2. Turn-taking and no-rush execution.
3. Barge-in and stop controls.
4. Concise voice summaries with visual details.
5. Tool progress and confirmation.
6. State-driven Electron UI.

Multi-agent orchestration should come after this foundation is stable.
