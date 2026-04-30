# doc/12-ui-design-spec.md
# VoiceAgent Desktop — UI Design Specification
# Audience: AI Coding Agent (GitHub Copilot / Claude)
# Status: Authoritative. All visual decisions in this file are final for MVP.

---

## 0. Design Philosophy (read before touching any component)

### Core Cognitive Shift

This is NOT a chat interface with voice input.
This is a STATE VISUALIZER that happens to use voice as its primary I/O.

The screen's job: reduce cognitive anxiety.
The question every pixel must answer: "does this tell the user something about the system's state?"
If no → delete it.

### The Three States Users Need to Know

```
Is the AI listening to me?     → Listening state (blue)
Is the AI working on something? → Thinking state (gray rotating)
Is the AI talking to me?        → Speaking state (green breathing)
```

Everything else is secondary.

### Minimalism Definition (project-specific)

NOT "few elements."
YES "zero noise."

A complex waveform animation = zero information, high visual noise. Wrong.
A breathing dot = one bit of information (active/idle), zero noise. Right.

### The Copilot Trap (avoid this)

Do not build a chat bubble UI with voice attached.
The "AI chat" mental model is wrong for this use case.
If you see yourself adding message bubbles, avatars, timestamps — stop. Wrong direction.

### Product Emotion

The user should feel:
- "It's there when I need it" (presence without intrusion)
- "It understood me" (confirmation via visual/audio feedback)
- "I'm in control" (user always has interrupt + stop)
- "It's fast" (perceived responsiveness, not just real latency)

Anti-goals:
- Impressive (it should be invisible, not impressive)
- Feature-rich looking (density = cognitive load)
- Cute (this is a professional work tool)

---

## 1. Component Inventory

Two components. No more.

```
OrbWindow       — always-visible floating dot (12-32px)
PanelWindow     — expands on click, 320×auto, max 440px
```

Both are separate Electron `BrowserWindow` instances.
System tray icon is the configuration/management surface (not a UI component).

---

## 2. Color System

### State Colors (semantic, non-negotiable)

| State | Hex | CSS var name | Usage |
|-------|-----|-------------|-------|
| Idle | `#3D3D3D` | `--orb-idle` | Waiting, ready, no activity |
| Listening | `#378ADD` | `--orb-listen` | Receiving user audio |
| Thinking | `#888780` | `--orb-think` | STT + LLM processing |
| Speaking | `#1D9E75` | `--orb-speak` | TTS audio output |
| Error | `#E24B4A` | `--orb-error` | Any failure state |
| Task | `#EF9F27` | `--orb-task` | Background tool execution |

### Surface Colors

All surfaces use Electron's `backgroundColor: 'rgba(0,0,0,0)'` with CSS controlling appearance.

```css
:root {
  --surface-panel:   rgba(18, 18, 18, 0.92);
  --surface-card:    rgba(28, 28, 28, 0.96);
  --border-subtle:   rgba(255, 255, 255, 0.07);
  --border-normal:   rgba(255, 255, 255, 0.12);
  --text-primary:    rgba(255, 255, 255, 0.92);
  --text-secondary:  rgba(255, 255, 255, 0.52);
  --text-tertiary:   rgba(255, 255, 255, 0.30);
}
```

Panel is dark-only. Rationale: it floats over user's work (which may be light or dark). Dark panel = always sufficient contrast, never blends into dark content, creates clear visual separation from any background.

Do not add a light mode variant to OrbWindow or PanelWindow.

### Typography

Font: System default (SF Pro on macOS, Segoe UI on Windows, Inter on Linux).
Do not import custom fonts — adds latency, breaks offline use.

```
Font scale (px):
  11  — meta labels, status text (uppercase, 0.04em tracking)
  12  — secondary content, task names, button text
  13  — transcript lines (primary content weight)
  14  — unused in MVP
  15  — unused in MVP
```

Weight: 400 (regular) and 500 (medium) only.
Never use 600 or 700 — too heavy for ambient UI.

---

## 3. OrbWindow Specification

### Electron Window Config

```typescript
new BrowserWindow({
  width: 48,
  height: 48,
  x: screenWidth - 68,     // 20px from right edge
  y: screenHeight - 68,    // 20px from bottom edge
  frame: false,
  transparent: true,
  backgroundColor: 'rgba(0,0,0,0)',
  alwaysOnTop: true,
  skipTaskbar: true,
  resizable: false,
  movable: true,            // user can reposition
  webPreferences: {
    contextIsolation: true,
    nodeIntegration: false,
    preload: path.join(__dirname, '../preload/index.js'),
  },
})
```

### Orb Size by State

```
idle:      12px diameter  (small, recessive)
listening: 20px diameter  (active, visible but not alarming)
thinking:  16px diameter  (medium, working)
speaking:  16-32px dynamic (min 16, max 32, driven by audio level)
error:     16px diameter  (same as thinking, different color + animation)
```

Orb is centered in a 48×48 transparent window. Click target = full 48×48.
The orb itself is smaller — visual breathing room prevents accidental clicks.

### Animations

All animations are CSS only. No JS animation libraries.

#### Idle
```css
.orb-idle {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--orb-idle);
  /* no animation — stillness communicates "ready but passive" */
}
```

#### Listening
```css
.orb-listen {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--orb-listen);
  animation: orb-pulse 1.2s ease-in-out infinite;
}

@keyframes orb-pulse {
  0%, 100% { transform: scale(1);    opacity: 1;    }
  50%       { transform: scale(1.18); opacity: 0.82; }
}
```

Duration: 1.2s (not 1.0s — slightly slower feels calmer, less anxious)

#### Thinking
```css
.orb-think {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: conic-gradient(
    transparent 0deg 270deg,
    var(--orb-think) 270deg 360deg
  );
  animation: orb-spin 0.9s linear infinite;
}

@keyframes orb-spin {
  to { transform: rotate(360deg); }
}
```

Conic gradient spinner, NOT a border-based spinner. Avoids subpixel rendering artifacts.

#### Speaking
Audio-reactive size. JS reads RMS from Web Audio API AnalyserNode on the TTS audio track.

```javascript
// Pseudo-logic — implement in OrbWindow renderer
function updateOrbFromAudioLevel(rmsLevel) {
  // rmsLevel: 0.0 – 1.0 (normalized)
  const minSize = 16
  const maxSize = 32
  const size = minSize + (rmsLevel * (maxSize - minSize))
  orbEl.style.width  = `${size}px`
  orbEl.style.height = `${size}px`
}
```

CSS transition on size change:
```css
.orb-speak {
  border-radius: 50%;
  background: var(--orb-speak);
  transition: width 60ms ease-out, height 60ms ease-out;
  /* 60ms: fast enough to feel reactive, slow enough to not strobe */
}
```

#### Error
```css
.orb-error {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--orb-error);
  animation: orb-error-pulse 1.4s ease-in-out 3;
  /* plays 3 times then stops — error acknowledged, returns to idle */
}

@keyframes orb-error-pulse {
  0%, 100%  { opacity: 1;   transform: scale(1); }
  35%       { opacity: 0.15; transform: scale(0.9); }
}
```

After animation completes (3 × 1.4s = 4.2s), transition to Idle state.

### State Transition Timing

All state transitions use CSS `transition` on the `background-color` property.

```css
.orb {
  transition:
    background-color 200ms ease-in-out,
    width 150ms ease-in-out,
    height 150ms ease-in-out;
}
```

200ms cross-fade between state colors. Never instant — abrupt color changes are alarming.

### State Machine (TypeScript)

```typescript
// packages/shared-types/src/ui-states.ts
export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error'

export const ORB_STATE_TRANSITIONS: Record<OrbState, OrbState[]> = {
  idle:      ['listening'],
  listening: ['thinking', 'idle'],
  thinking:  ['speaking', 'error', 'idle'],
  speaking:  ['listening', 'idle'],
  error:     ['idle'],
}
// AI Coding Agent: enforce valid transitions only. Log invalid transitions as warnings.
```

IPC channel `IPC.ORB_STATE_CHANGE` carries `{ state: OrbState; audioLevel?: number }`.
OrbWindow renderer subscribes and updates CSS classes accordingly.

---

## 4. PanelWindow Specification

### When It Appears / Disappears

- Appears: user clicks OrbWindow
- Disappears: user clicks outside PanelWindow, or clicks Orb again (toggle)
- Does NOT auto-appear on session events (would be intrusive)
- Exception: incoming bridge call → panel auto-opens with incoming call UI

### Electron Window Config

```typescript
new BrowserWindow({
  width: 320,
  height: 440,            // auto-resizes to content, max 440
  frame: false,
  transparent: true,
  backgroundColor: 'rgba(0,0,0,0)',
  alwaysOnTop: true,
  skipTaskbar: true,
  resizable: false,
  movable: false,
  show: false,            // hidden until needed
  webPreferences: {
    contextIsolation: true,
    nodeIntegration: false,
    preload: path.join(__dirname, '../preload/index.js'),
  },
})
```

Position: anchored 8px above OrbWindow's top edge, right-aligned to OrbWindow.

### Panel Layout

```
┌─────────────────────────────────┐  ← border-radius: 16px
│  ● Speaking        ×            │  ← header: 44px height
├─────────────────────────────────┤  ← border: 0.5px var(--border-subtle)
│                                 │
│  [User turn, right-aligned]     │  ← transcript area
│  [AI turn, left-aligned]        │    min-height: 80px, max-height: 200px
│  [Current partial transcript_]  │    overflow-y: auto
│                                 │
├─────────────────────────────────┤
│  ◉  search_workspace("Q1 ...")  │  ← task bar (only when task active)
├─────────────────────────────────┤
│                  [打断]  [结束]  │  ← action row: 44px height
└─────────────────────────────────┘
```

Total width: 320px fixed.
Backdrop: `backdrop-filter: blur(20px) saturate(180%)` on panel surface.

### Panel CSS

```css
.panel {
  width: 320px;
  background: var(--surface-panel);
  border: 0.5px solid var(--border-subtle);
  border-radius: 16px;
  overflow: hidden;       /* clips child radius edges */
  font-family: system-ui, sans-serif;
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 16px;
  height: 44px;
  border-bottom: 0.5px solid var(--border-subtle);
}

.panel-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
  /* color set by JS matching current OrbState */
}

.panel-status-text {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-primary);
  flex: 1;
}

.panel-close {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  color: var(--text-tertiary);
  cursor: pointer;
  border-radius: 50%;
}
.panel-close:hover { background: var(--border-subtle); }
```

### Transcript Component

```css
.transcript {
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 80px;
  max-height: 200px;
  overflow-y: auto;
  scrollbar-width: none;         /* hide scrollbar — auto-scroll handles it */
}

.turn-user {
  font-size: 13px;
  color: var(--text-primary);
  text-align: right;
  line-height: 1.5;
  max-width: 85%;
  align-self: flex-end;
}

.turn-ai {
  font-size: 13px;
  color: var(--text-secondary);
  text-align: left;
  line-height: 1.5;
  max-width: 85%;
  align-self: flex-start;
}

.turn-partial {
  /* Currently-being-recognized speech — underline indicates in-progress */
  border-bottom: 1.5px solid var(--orb-listen);
  display: inline-block;
}

.turn-low-confidence {
  /* Whisper confidence < 0.75 — amber underline signals uncertainty */
  border-bottom: 1.5px solid var(--orb-task);
}
```

Transcript auto-scrolls to bottom on new content.
Maximum 6 turns displayed. Older turns are removed from DOM (not archived).
Line clamp: `display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;`

### Task Bar Component

Visible only when `activeTask !== null`.

```css
.task-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 12px;
  padding: 8px 12px;
  background: var(--surface-card);
  border: 0.5px solid var(--border-subtle);
  border-radius: 8px;
  margin-bottom: 8px;
}

.task-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--orb-task);
  flex-shrink: 0;
  animation: orb-pulse 1.2s ease-in-out infinite;
}

.task-text {
  font-size: 12px;
  color: var(--text-secondary);
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: var(--font-mono, monospace);  /* mono for tool/code names */
}
```

Task text format: `toolName("first 24 chars of params...")`
Truncate params at 24 chars + ellipsis.

### Action Row

```css
.action-row {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 8px 16px 14px;
}

.btn {
  font-size: 12px;
  padding: 5px 14px;
  border-radius: 6px;
  cursor: pointer;
  font-family: system-ui;
  border: 0.5px solid;
  background: transparent;
  transition: opacity 100ms ease;
}
.btn:active { opacity: 0.7; }

.btn-interrupt {
  color: var(--orb-error);
  border-color: var(--orb-error);
}
.btn-interrupt:hover { background: rgba(226, 75, 74, 0.08); }

/* Only show interrupt button when state === 'speaking' */
.btn-interrupt[data-hidden="true"] { display: none; }

.btn-stop {
  color: var(--text-tertiary);
  border-color: var(--border-normal);
}
.btn-stop:hover { background: var(--border-subtle); }
```

---

## 5. Toast Notification

Appears when: task completes, session ends, error resolved.
Does NOT appear for: state changes (orb handles those).

```css
.toast {
  position: fixed;
  bottom: 72px;                  /* above orb */
  right: 20px;
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--surface-panel);
  border: 0.5px solid var(--border-subtle);
  border-radius: 10px;
  padding: 10px 16px;
  font-size: 13px;
  color: var(--text-primary);
  max-width: 280px;
  animation: toast-in 200ms ease-out, toast-out 200ms ease-in 3800ms forwards;
}

@keyframes toast-in {
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes toast-out {
  from { opacity: 1; transform: translateY(0); }
  to   { opacity: 0; transform: translateY(4px); }
}
```

Auto-dismiss: 4000ms total (200ms in + 3600ms display + 200ms out).
Maximum 1 toast visible at a time. Queue if multiple arrive.

Toast dot color matches event type:
- Task complete → `var(--orb-speak)` (green)
- Error → `var(--orb-error)` (red)
- Info → `var(--orb-think)` (gray)

---

## 6. Confirmation Dialog (for irreversible actions)

NOT a native OS dialog. A floating panel styled consistently with PanelWindow.

### When it appears
Tool executor flags `requiresConfirmation: true`. IPC `TOOL_CONFIRM` triggers render.

### Design

```
┌──────────────────────────────────┐  ← border-radius: 16px
│  ⚠  确认执行                     │  ← header
├──────────────────────────────────┤
│  即将执行：                       │
│  write_file("report.md")         │  ← action in monospace
│                                  │
│  此操作无法撤销                   │  ← warning text
├──────────────────────────────────┤
│         [取消]     [确认执行]     │
└──────────────────────────────────┘
```

```css
/* Confirm dialog overlays panel window — same window, swap content */
.confirm-dialog {
  width: 320px;
  background: var(--surface-panel);
  border: 0.5px solid rgba(226, 75, 74, 0.3);  /* subtle red border for danger */
  border-radius: 16px;
  overflow: hidden;
}

.confirm-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 16px;
  border-bottom: 0.5px solid var(--border-subtle);
}

.confirm-icon {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--orb-task);  /* amber — warning, not error */
  flex-shrink: 0;
}

.confirm-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
}

.confirm-body {
  padding: 14px 16px;
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.6;
}

.confirm-action-text {
  font-family: monospace;
  font-size: 12px;
  color: var(--text-primary);
  background: var(--surface-card);
  padding: 6px 10px;
  border-radius: 6px;
  margin: 8px 0;
  display: block;
}

.confirm-warning {
  font-size: 12px;
  color: var(--orb-task);
}

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 16px 14px;
}

.btn-cancel {
  font-size: 12px;
  padding: 6px 16px;
  border-radius: 6px;
  border: 0.5px solid var(--border-normal);
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
}

.btn-confirm-exec {
  font-size: 12px;
  padding: 6px 16px;
  border-radius: 6px;
  border: 0.5px solid var(--orb-error);
  background: rgba(226, 75, 74, 0.12);
  color: var(--orb-error);
  cursor: pointer;
}
```

Keyboard: `Esc` = cancel, `Enter` = confirm (must be deliberate — require focus on confirm button).
Voice: AI reads the action aloud before showing dialog: "我将要写入文件 report.md，这无法撤销，请确认。"

---

## 7. "More Info" / Settings Surface

User wants to: change settings, view history, manage workspace, sign out.

Solution: System tray icon right-click menu. NOT a separate window.

```
Tray right-click menu:
─────────────────────
● Speaking now          ← current state (non-clickable)
─────────────────────
  Session history       → opens main settings window
  Workspace settings    → opens main settings window
  Voice settings        → opens main settings window
─────────────────────
  Sign out
  Quit VoiceAgent
```

Settings window is a normal Electron BrowserWindow (not frameless, not transparent, not always-on-top).
It is the ONE place with standard UI: tabs, forms, lists.
It does NOT need to be designed in this document — it's standard settings UI.

Tray icon states:
```
●  (filled circle) = session active, color matches OrbState
○  (empty circle) = no active session
```

---

## 8. Motion Design System

### Timing Tokens

```typescript
// packages/shared-types/src/animation.ts
export const MOTION = {
  // Micro: immediate feedback
  INSTANT:    60,   // ms — audio-reactive orb size changes
  QUICK:     100,   // ms — button hover/active
  // Transitions: state changes
  FAST:      150,   // ms — orb size transitions
  NORMAL:    200,   // ms — color transitions, panel close
  SLOW:      300,   // ms — panel open (spring feel)
  // Async: contextual appearances
  TOAST_IN:  200,   // ms
  TOAST_OUT: 200,   // ms
  TOAST_HOLD:3600,  // ms
} as const
```

### Easing

```css
:root {
  --ease-standard:  cubic-bezier(0.4, 0, 0.2, 1);   /* most transitions */
  --ease-decelerate: cubic-bezier(0, 0, 0.2, 1);    /* elements entering */
  --ease-accelerate: cubic-bezier(0.4, 0, 1, 1);    /* elements leaving */
  --ease-spring:    cubic-bezier(0.34, 1.56, 0.64, 1); /* panel open only */
}
```

Panel open uses `--ease-spring` at 300ms — slight overshoot gives "alive" feeling.
Panel close uses `--ease-accelerate` at 200ms — exits fast, no overshoot.

### Panel Open Animation

```css
.panel {
  transform-origin: bottom right;  /* grows from orb location */
  animation: panel-open 300ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
}

@keyframes panel-open {
  from {
    opacity: 0;
    transform: scale(0.85) translateY(12px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}
```

Panel close is a reversed 200ms animation applied via JS class swap.

### No Transition Anti-patterns

NEVER animate: `font-size`, `width/height` of text containers (reflow), `left/top/right/bottom`.
ALWAYS animate via: `transform`, `opacity`, `background-color`, CSS custom properties.

---

## 9. Two-Form Toggle (Orb vs. Panel)

There are exactly two forms. No third form.

| Form | Trigger | When to use |
|------|---------|-------------|
| Orb | Default, always visible | User is working, AI is ambient |
| Panel | User click on orb | User wants to interact, review transcript, interrupt |

### Transition Between Forms

The Orb does NOT disappear when Panel opens.
The Panel appears ABOVE the Orb, anchored to it.
Both are visible simultaneously when panel is open.

### Auto-collapse Rule

Panel auto-collapses to Orb after 8 seconds of inactivity in panel (no mouse movement, no new transcript).
Exception: confirmation dialog is showing — never auto-collapse with unconfirmed action.

```typescript
// packages/shared-types/src/constants.ts
export const UI = {
  PANEL_AUTO_COLLAPSE_MS: 8000,
  ORB_SIZE_IDLE_PX: 12,
  ORB_SIZE_LISTEN_PX: 20,
  ORB_SIZE_THINK_PX: 16,
  ORB_SIZE_SPEAK_MIN_PX: 16,
  ORB_SIZE_SPEAK_MAX_PX: 32,
  ORB_WINDOW_SIZE_PX: 48,
  PANEL_WIDTH_PX: 320,
  PANEL_MAX_HEIGHT_PX: 440,
  PANEL_OFFSET_FROM_ORB_PX: 8,
  TRANSCRIPT_MAX_TURNS: 6,
  TRANSCRIPT_MAX_LINES_PER_TURN: 2,
  TASK_TEXT_MAX_CHARS: 36,
} as const
```

---

## 10. Sound Design

Brief audio feedback is part of the UI. NOT optional.

| Event | Sound spec | Duration |
|-------|-----------|---------|
| AI starts processing | soft chime, ~80ms, 440Hz sine fade | 80ms |
| AI starts speaking | no sound (visual is enough) | — |
| Task complete | two-tone ascending, 220+330Hz | 120ms |
| Error | descending tone, 330→220Hz | 150ms |
| Confirmation required | gentle two-tap | 160ms |

Audio files: `apps/desktop/resources/audio/`
- `process-start.wav`
- `task-complete.wav`
- `error.wav`
- `confirm-required.wav`

All files: 24-bit PCM WAV, 44.1kHz, mono, < 200ms.
Volume: respect system volume. Default: 30% of system volume.
Mute option: in Settings (tray → Voice settings).

Play via Web Audio API in renderer process. Not via Node.js.

---

## 11. Implementation File Map

```
apps/desktop/
├── electron/
│   └── main/
│       ├── orb-window.ts          Create + manage OrbWindow
│       ├── panel-window.ts        Create + manage PanelWindow
│       └── tray.ts                System tray icon + menu
└── src/
    ├── orb/
    │   ├── Orb.tsx                OrbWindow renderer
    │   ├── orb.css                All orb animations
    │   └── useOrbState.ts         IPC subscription → CSS class mapping
    └── panel/
        ├── Panel.tsx              PanelWindow renderer root
        ├── PanelHeader.tsx        Status dot + state text + close
        ├── Transcript.tsx         Rolling transcript display
        ├── TaskBar.tsx            Active task indicator
        ├── ActionRow.tsx          Interrupt + Stop buttons
        ├── ConfirmDialog.tsx      Irreversible action confirmation
        ├── Toast.tsx              Completion notifications
        └── panel.css              All panel styles
```

---

## 12. Constraints for AI Coding Agent

1. NO inline styles in JSX/TSX. All styles in `.css` files co-located with component.
2. NO styled-components, NO emotion, NO Tailwind. Plain CSS files only. Rationale: electron-vite handles CSS natively, zero runtime overhead.
3. NO animation libraries (Framer Motion, GSAP). CSS animations only.
4. ALL motion timing values must come from `MOTION` constants in shared-types. No magic numbers.
5. ALL UI state must flow through the state machine. No direct `setState` for OrbState.
6. OrbWindow and PanelWindow are different renderer processes. They communicate via IPC only.
7. Panel transcript max 6 turns — enforce with `useEffect` that removes oldest turn when length > 6.
8. Orb audio-reactivity updates at 60fps via `requestAnimationFrame`. Use `AnalyserNode.getFloatTimeDomainData()` for RMS calculation.
9. Confirmation dialog blocks the AI pipeline — `TOOL_CONFIRM` IPC returns a Promise that resolves only when user clicks confirm/cancel.
10. Panel position is computed in main process (has screen dimensions). Renderer never reads screen dimensions directly.
