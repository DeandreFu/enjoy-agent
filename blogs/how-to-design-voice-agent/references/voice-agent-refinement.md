# doc/11-voice-agent-refinement.md
# Voice AI Agent: Production Refinement Guide
# Audience: AI Coding Agent (GitHub Copilot / Claude)
# Context: Demo is working (Electron + LiveKit + @livekit/agents). Now polish for production.

---

## Priority Order

Implement in this exact sequence. Each phase unblocks the next.

```
Phase 1: Recognition accuracy (foundation — everything depends on this)
Phase 2: Interaction quality (barge-in, feedback, latency perception)
Phase 3: UI/UX (minimal, state-driven)
Phase 4: Multi-agent architecture (work task execution)
Phase 5: Resilience & production hardening
```

---

## Phase 1: Speech Recognition Accuracy

### 1.1 Hot-word injection into Whisper

**File**: `services/whisper-api/src/transcribe.py`

Modify the transcription call to accept and inject a dynamic `initial_prompt` from the request body.

API contract change — add optional field to `POST /v1/audio/transcriptions`:
```
X-Initial-Prompt: <string>   (custom header, or add to multipart form)
```

The Agent service builds this prompt per-session from:
- User's name and role (from Supabase user profile)
- Active task context (current project names, tool names in use)
- Static vocabulary list stored in `packages/shared-types/src/vocabulary.ts`

```typescript
// packages/shared-types/src/vocabulary.ts
// AI Coding Agent: populate this list and keep it updated
export const DOMAIN_VOCABULARY = [
  // Tech terms commonly misrecognized
  'LiveKit', 'Supabase', 'Electron', 'Pipecat', 'TypeScript',
  'monorepo', 'Turborepo', 'Fastify', 'Prisma', 'WebRTC',
  // Add user-specific terms via user profile in Supabase
] as const
```

**Expected outcome**: 30-40% improvement in domain-specific term recognition.

### 1.2 Confidence scoring + active clarification

**File**: `services/agent/src/session.ts`

faster-whisper returns per-segment `avg_logprob`. Expose this in whisper-api response:
```json
{ "text": "...", "confidence": 0.87, "segments": [...] }
```

In the Agent session pipeline, when `confidence < 0.75`:
- Do NOT pass transcript to LLM for execution
- Instead, trigger a clarification prompt: "我听到的是「{transcript}」，请确认？"
- Only proceed after user confirms or corrects

**Threshold configuration** in `.env`:
```
WHISPER_CONFIDENCE_THRESHOLD=0.75
WHISPER_CONFIRM_ON_LOW_CONFIDENCE=true
```

### 1.3 Language detection and code-switching

**File**: `services/whisper-api/src/transcribe.py`

Do not hardcode `language="zh"`. Use `language=None` to enable auto-detection per segment.
This handles Chinese sentences with embedded English terms correctly.

### 1.4 Audio preprocessing pipeline

**File**: `services/whisper-api/src/transcribe.py`

Before passing audio to the model, apply:
1. **Noise reduction**: `noisereduce` library, profile-based
2. **AGC (automatic gain control)**: normalize RMS to -20dBFS
3. **Resampling**: ensure 16kHz mono before Whisper (even if LiveKit sends different rate)

```
pip install noisereduce librosa soundfile
```

---

## Phase 2: Interaction Quality

### 2.1 Barge-in: two-level detection

**File**: `services/agent/src/session.ts` + `apps/desktop/electron/main/livekit.manager.ts`

**Level 1 — Energy threshold (immediate, <50ms)**:
When the local audio track's RMS energy exceeds `BARGE_IN_ENERGY_THRESHOLD` during TTS playback:
- Immediately pause TTS audio queue (do not wait for VAD)
- Set agent state to `LISTENING`
- Show visual indicator: "listening..." in desktop UI

**Level 2 — VAD confirmation (deliberate)**:
When Silero VAD confirms a full speech segment:
- Cancel current TTS output completely
- Clear LLM context window of the response being generated
- Process new user input normally

```typescript
// packages/shared-types/src/constants.ts — add:
export const AUDIO = {
  BARGE_IN_ENERGY_THRESHOLD: 0.015,  // RMS, tune per environment
  BARGE_IN_MIN_DURATION_MS: 150,     // avoid triggering on coughs/clicks
  VAD_SILENCE_THRESHOLD_MS: 600,     // wait this long before sending to STT
  VAD_SPEECH_PAD_MS: 200,            // pad start/end of speech segments
} as const
```

### 2.2 Perceived latency: the "thinking" feedback loop

The real latency target is < 800ms total. The perceived latency target is "feels instant."
These are different problems. Solve perceived latency first.

**Immediate feedback chain** (implement all three):

```
User stops speaking (VAD detects silence)
  → within 200ms: play a short "认知音" (subtle click/chime, ~100ms audio file)
  → within 200ms: desktop UI transitions to "thinking" state (animated indicator)
  → STT processing begins in parallel with feedback

STT result ready
  → LLM streaming begins
  → within 100ms of first LLM token: TTS begins generating first audio chunk

First TTS audio chunk ready (~300ms after LLM starts)
  → play immediately, do not buffer entire response
```

**Audio feedback files**: `apps/desktop/resources/audio/`
- `thinking.mp3` — subtle ~100ms chime, plays when AI starts processing
- `done.mp3` — soft completion sound when AI finishes speaking (optional)

Do not use system beeps. Commission or source license-free minimal UI sounds.

### 2.3 Real-time transcription display

**File**: `apps/desktop/src/components/TranscriptDisplay.tsx`

Show the last 3 lines of rolling transcript in the desktop floating panel.
Color coding:
- User speech: white text
- AI response text: slightly dimmer (gray-300 equivalent)
- Low-confidence segments: amber/yellow underline

This serves double duty: visual feedback of "AI is listening" + user self-correction mechanism.

**Update whisper-api** to support streaming partial transcripts via SSE or WebSocket for real-time display. Use `@livekit/agents` `TranscriptionSegment` events if available in 1.x.

### 2.4 Confirmation before irreversible actions

**File**: `services/agent/src/agent.ts`

Add to system prompt (non-negotiable constraint):
```
RULE: Before executing any action that cannot be undone — including but not limited to:
deleting files, sending messages, committing code, submitting forms, making API calls
that modify data — you MUST first state what you are about to do in one sentence and
ask for explicit user confirmation. Wait for "yes", "confirm", "go ahead", or equivalent.
Do not proceed on ambiguous responses.
```

Add a `requiresConfirmation: true` flag to high-risk tools in `services/agent/src/tools/desktop.ts`.
The bridge processor checks this flag and triggers a `TOOL_CONFIRM` IPC dialog on desktop.

### 2.5 Wake word integration

**File**: `apps/desktop/electron/main/wakeword.ts` (new file)

Use `openwakeword` (Python, Apache 2.0) as a sidecar process, OR evaluate
`@picovoice/porcupine-node` (Node.js, commercial license with free tier).

For MVP, implement a simpler alternative: keyboard shortcut toggle (e.g., `Cmd+Shift+Space`)
that starts/stops listening. Wake word can be Phase 2 enhancement.

```typescript
// electron/main/ipc.ts — add:
// IPC.VOICE_TOGGLE = 'voice:toggle'   (globalShortcut trigger)
// IPC.VOICE_WAKE   = 'voice:wake'     (future: wakeword trigger)
```

---

## Phase 3: Desktop UI Design Spec

### Design Philosophy

**Principle**: "State is content." Every pixel on screen during a voice session communicates session state. No decorative elements.

**Reference**: macOS Dynamic Island behavior — small when idle, expands when active.

### Component: `FloatingOrb`

**File**: `apps/desktop/src/components/FloatingOrb.tsx`

A persistent floating element, always visible when agent is connected.

```
States and visual mapping:

IDLE:        12px circle, color: #3D3D3D (dark gray), no animation
             Position: bottom-right corner, 20px from edges

LISTENING:   20px circle, color: #4A90E2 (blue), gentle pulse animation
             Scale: 1.0 → 1.15 → 1.0, duration: 1.2s, ease-in-out, infinite

THINKING:    16px circle, color: #8B8B8B (gray), rotating arc animation
             Use CSS conic-gradient rotation, duration: 1.0s

SPEAKING:    Dynamic size based on audio level (min 16px, max 32px)
             color: #52C41A (green), morphing shape following audio waveform
             Use Web Audio API AnalyserNode on TTS output track

ERROR:       16px circle, color: #FF4D4F (red), 3x quick pulse then idle
```

On click: toggle expanded panel (see below).

### Component: `SessionPanel`

**File**: `apps/desktop/src/components/SessionPanel.tsx`

Expands from FloatingOrb on click. Collapses back when clicking outside.

```
Dimensions: 320px wide, variable height (max 400px)
Position: anchored above FloatingOrb
Background: rgba(20, 20, 20, 0.92) with backdrop-filter: blur(20px)
Border: 1px solid rgba(255,255,255,0.08)
Border-radius: 16px

Contents (top to bottom):
1. Status line: "Listening..." / "Thinking..." / "Speaking..." — 12px, gray-400
2. Transcript area (last 3 turns, scrollable):
   - User turn: right-aligned, white text, 13px
   - AI turn: left-aligned, gray-300 text, 13px
   - Max 2 lines per turn, ellipsis overflow
3. Active task line (if task running): "Executing: search_workspace..." — 11px, amber
4. Action bar (bottom):
   - [Interrupt] button: only visible when AI is speaking
   - [Stop] button: end session
   Buttons: minimal, text only, 11px, hover underline
```

### Electron Window Config

**File**: `apps/desktop/electron/main/index.ts`

```typescript
// FloatingOrb window — always on top, no frame, click-through when idle
const orbWindow = new BrowserWindow({
  width: 60,
  height: 60,
  frame: false,
  transparent: true,
  alwaysOnTop: true,
  skipTaskbar: true,
  resizable: false,
  webPreferences: { contextIsolation: true, nodeIntegration: false },
})

// Session panel — separate window, appears on click
const panelWindow = new BrowserWindow({
  width: 320,
  height: 400,
  frame: false,
  transparent: true,
  alwaysOnTop: true,
  skipTaskbar: true,
  resizable: false,
})
```

Position panel relative to orb position. Both windows communicate via IPC.

### Tray Icon Integration

Add system tray icon as the primary "management" UI:
- Tray icon reflects state (same color coding as orb)
- Right-click menu: Start Session, End Session, Settings, Quit
- This removes need for a main app window for most interactions

---

## Phase 4: Multi-Agent Architecture (Work Task Execution)

### Architecture

```
User Voice Input
      │
      ▼
┌─────────────────┐
│  Chat Agent     │  ← Talks to user, understands intent
│  (gpt-4o)       │  ← Decomposes task, presents options
│                 │  ← Reports results back in voice
└────────┬────────┘
         │ task specification (structured JSON)
         ▼
┌─────────────────┐
│ Coordinator     │  ← Breaks task into subtasks
│ Agent           │  ← Monitors execution progress
│ (gpt-4o-mini)   │  ← Detects failures, reports to Chat Agent
└────────┬────────┘
         │ subtask assignments
         ▼
┌─────────────────┐
│ Executor Agent  │  ← Calls desktop tools
│ (gpt-4o-mini)   │  ← File ops, search, LLM-on-file, etc.
│                 │  ← Returns results with success/failure
└─────────────────┘
```

### Implementation Files

**File**: `services/agent/src/agents/chat-agent.ts`
- Handles voice I/O with user
- Extracts intent as `TaskSpec` (Zod schema in shared-types)
- Always confirms before delegating: "I'll ask the executor to [action]. OK?"
- Receives `ExecutionReport` and summarizes in voice

**File**: `services/agent/src/agents/coordinator-agent.ts`
- Receives `TaskSpec`, breaks into `SubTask[]`
- Spawns executor, monitors with timeout
- On failure: returns `FailureReport` to chat agent with context
- Does NOT interact with user directly

**File**: `services/agent/src/agents/executor-agent.ts`
- Receives `SubTask`, calls desktop tools via bridge
- Returns structured `ExecutionResult` (success/failure/partial)
- Timeout per subtask: `AGENT_TOOL_TIMEOUT_MS`

**File**: `packages/shared-types/src/agents.ts` (new)
```typescript
// Add these types:
// TaskSpec, SubTask, ExecutionResult, ExecutionReport, FailureReport
// All inter-agent messages use these types, validated with Zod
```

### Agent Communication

Agents communicate via structured messages in the LLM context, NOT via separate network calls.
All three agents run within the same `@livekit/agents` worker process.
Use `llm.ChatContext` passing between agents within a single Job.

---

## Phase 5: Production Hardening

### 5.1 GPU memory management

**File**: `services/whisper-api/src/main.py` + `services/fish-speech-api/src/main.py`

Both services must:
- Expose `GET /health` with `{ vram_used_mb, vram_total_mb, model_loaded, queue_depth }`
- When `vram_free_mb < 1024`: return `503 Service Unavailable` with `Retry-After: 5`
- Implement request queue with max depth = 10, reject beyond with 429

**File**: `services/agent/src/session.ts`

Handle 503 from STT/TTS:
- Retry up to 3 times with 1s backoff
- If all retries fail: respond to user via text-to-speech fallback using OpenAI TTS API
- Log failure to Supabase `tool_executions` table

### 5.2 Session state recovery

**File**: `services/agent/src/session.ts`

Store session state snapshot in Redis every 30s:
```
Key: session:state:{sessionId}
Value: { turnCount, lastUserIntent, activeTask, contextSummary }
TTL: 3600s
```

On reconnect (LiveKit `RoomEvent.Reconnected`):
- Restore state from Redis
- Greet user: "我们刚才在讨论 [lastUserIntent]，继续吗？"

### 5.3 Context window management

**File**: `services/agent/src/session.ts`

Sliding window strategy:
- Keep last 10 turns verbatim
- Summarize older turns via a dedicated `gpt-4o-mini` call every 20 turns
- Store summary in Redis session state
- Inject summary as system message at start of context

### 5.4 Error communication to user

Never let the user face silence. Define response for every failure mode:

| Failure | User hears |
|---------|-----------|
| STT timeout (>3s) | "我没有收到你的声音，请再说一次" |
| LLM timeout (>8s) | "我还在想，请稍等" (play immediately at 5s) |
| Tool execution fail | "这个操作遇到了问题：[reason]，需要你来决定怎么处理" |
| Network disconnect | "连接中断了，正在重连..." |
| GPU OOM | "我现在有点忙，30秒后再试试？" |

All error messages stored in `packages/shared-types/src/error-messages.ts`.
Never hardcode strings in agent code.

---

## Key Technical Constraints (AI Coding Agent: enforce these)

1. **Whisper confidence check before every LLM call** — no exceptions, even in tests
2. **Confirmation dialog before every irreversible tool execution** — enforced at BridgeProcessor level, not just prompt
3. **TTS must stream** — first audio chunk must play before full response is generated
4. **FloatingOrb state machine** — all state transitions go through a typed state machine, no ad-hoc state flags
5. **All agent-to-agent messages are typed** — `TaskSpec`, `SubTask`, `ExecutionResult` from shared-types with Zod validation
6. **No silent failures** — every error path has a user-facing audio response
7. **Session state in Redis** — never rely on in-memory state surviving reconnects

---

## Go-To-Market: Scenario Prioritization

Focus initial commercial launch on **one** scenario. Recommended: **Electron work assistant**.

Rationale:
- Shortest path to willingness to pay (B2B/prosumer pays for productivity tools)
- Desktop context gives AI meaningful tool access (files, search, LLM-on-file)
- Lower regulatory risk than healthcare/mental health scenarios
- Clear ROI framing: "save 2 hours per day of context-switching"

Mobile scenarios (cooking, mental health, elderly companion) are valid but require:
- Mental health: regulatory compliance, clinical partnerships, liability framework
- Elderly: accessibility testing, caregiver authorization flows, family management UI
- Cooking: lower monetization ceiling, high volume needed

**Defensive moat strategy**:
1. Deep workspace integration (calendar, email, code repos, documents) = high switching cost
2. Persistent user memory across sessions (Supabase long-term storage) = personalization moat
3. Customizable AI persona per user = emotional attachment
4. Team/organization features = network effects

**What the big AI labs won't do** (at least not soon):
- Deep local file system access with user-approved tool execution
- Persistent cross-session memory with user data ownership (on-premise)
- Customized persona and voice tied to a specific user's preferences
- Organization-level agent coordination (your work stays within your org's data boundary)
