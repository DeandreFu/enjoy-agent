## Context

The desktop app's prior `redesign-desktop-voice-surface` (commit `9809a97`) shipped a dense three-zone work surface that the user rejected at runtime review as a "chat-bubble voice version" — the very anti-pattern the design brief calls out. The surface's underlying state mapping (`apps/desktop-app/src/lib/voice-surface.ts`) is sound and transport-agnostic; the visual shell is not.

Reference paradigms the user named as good (Siri waveform, ChatGPT Voice orb, Nothing Phone Glyph) share one property: **the UI element itself is the feedback** — color/shape/motion of the orb communicates state, with no chrome around it. The user's chosen desktop port is a Dynamic Island analog: a small persistent dot, click-or-trigger to expand, collapse back, toast on completion.

Current desktop architecture: single `BrowserWindow` (1280×800, default chrome) running React 18 + Vite under Electron 33; `livekit-client` in renderer; tool execution + token signing in main; Supabase auth in renderer; conversation history persisted in `electron-store` via `storeGet/storeSet` IPC; tool confirmation as a centered `Dialog`.

## Goals / Non-Goals

**Goals:**

- Replace the work-surface shell with a floating-island shell: dot ↔ panel ↔ toast — three transient surfaces, one logical entity.
- Make the orb a state machine where every visible pixel is meaningful: color = state, opacity = recency, size = expansion phase.
- Auto-expand the panel exactly when user attention is required (own speech detected, tool confirmation, recoverable failure) — not because the user clicked into the app.
- Preserve conversation persistence and tool audit, but relocate them out of the orb's primary surface to an opt-in console window.
- Treat the design system as a _contributor_ rather than an authority on the island: state semantics outrank brand palette inside the dot.
- Keep `voice-surface.ts` as the single source of truth for state-to-presentation mapping; add only the new intents (`interrupt`, `expand`, `collapse`).

**Non-Goals:**

- Mobile app: untouched in this change.
- Agent / API gateway / Supabase: no protocol-level changes; the existing `VoiceSessionEvent` stream and confirmation IPC stay as-is.
- Removing conversation history or audit log: they migrate to the console, they do not disappear.
- Global design-system overhaul: only `--orb-*` token additions and a documentation note.
- Custom-shaped (non-rectangular) windows: cross-platform Electron support is brittle; we render the orb inside a small rectangular transparent window and rely on `transparent: true` + circular CSS to give the illusion of a free-floating dot.

## Decisions

### Decision 1: Window topology — "orb + opt-in console + transient toast"

The app boots straight into a frameless transparent always-on-top **orb window** (~360×360px to allow expanded-panel headroom; the dot itself defaults to 40px and clamps to 20–48px). A second **console window** (1024×720, standard chrome) is created _lazily_ on user request (tray menu, hotkey, or click-through from a toast) for history/settings/audit. A third **toast window** (frameless, transparent, no-focus, ~360×72px) is created on demand per task-completion event and auto-closes.

- **Alternative considered:** single window that morphs between orb and full app. Rejected: forces frameless+chromed transitions that flicker on Linux/X11, blocks always-on-top semantics for the console, and re-creates the "AI dominates the viewport" failure when history opens.
- **Alternative considered:** native macOS-style menu-bar item only (no orb window). Rejected: cross-platform inconsistency on Windows/Linux where tray ergonomics differ; the user explicitly named "screen corner dot" as the canonical surface.
- **Security:** all three windows run with `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true` where compatible, and renderer↔main only via `window.electronAPI` (contextBridge). No `ipcRenderer` exposure. Each window gets its own preload exposing only the channels it needs.

### Decision 2: Orb sizing & layout — fixed 360×360 transparent host with internal expansion

The orb window is a fixed-size transparent rectangle. Inside, the React tree renders one of two compositions:

```
┌─ orb window 360x360 (transparent, always-on-top, frameless, draggable) ─┐
│                                                                         │
│   collapsed:                       expanded:                            │
│   ─────────────                    ──────────                           │
│                                    ┌────────────────────────┐           │
│                                    │ ● live transcript line │ 320x  │   │
│            ●                       │ ● live transcript line │ ~220  │   │
│         (40px, bottom-right)       │ ● live transcript line │       │   │
│                                    │ ───────────────────── │       │   │
│                                    │ ▸ task name · ▰▰▱      │       │   │
│                                    │ [× Interrupt] [⌄]      │       │   │
│                                    └────────────────────────┘       │   │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

- Fixed window size avoids Electron resize jank and lets the click-through region be CSS-controlled (`-webkit-app-region: drag` only on the panel header, `no-drag` on interactive elements).
- The transparent margin around the visible content lets the panel grow/shrink with CSS transitions, not OS resizes.
- **Alternative considered:** dynamic `setSize`/`setBounds` on expand/collapse. Rejected: causes flicker on Wayland and breaks `alwaysOnTop` ordering on some compositors.
- **Alternative considered:** non-rectangular `setShape` window. Rejected: not supported uniformly across Electron platforms; transparent window gives the same visual outcome with simpler code.

### Decision 3: State machine — surface presentation extends `voice-surface.ts`

`VoiceSurfaceState` already covers protocol states. We add a parallel **island state** representing the visual shell, derived from surface state + user intent:

```
              [collapsed-idle]
                 │  ▲
   user click ↓  │  │  idle returns + 5s timeout
   listening ↓   │  │  user collapse
   tool prompt ↓ │  │
                 ▼  │
              [expanded-active]
                 │
   error / recover / clarify ↓ (sticky-expanded; no auto-collapse until ack)
                 ▼
              [expanded-sticky]
```

- Implemented as a pure reducer in `apps/desktop-app/src/lib/island-state.ts` with full unit-test coverage (TDD).
- Inputs: current `VoiceSurfacePresentation`, last user intent (`click`, `dismiss`, `interrupt`), idle-since timestamp.
- Output: `{ phase: "collapsed" | "expanded" | "expanded-sticky", opacity: number, autoCollapseAt: number | null }`.
- **Alternative considered:** stateful component with effects. Rejected: harder to test, easier to drift from `voice-surface.ts`'s purity discipline.

### Decision 4: Inline tool confirmation in the panel

When a `ToolConfirmationRequest` arrives, the island force-expands into `expanded-sticky` and renders the confirmation block in place of the transcript area. Approve/Deny use the same IPC contract as today (`tool-confirmation:respond`).

- **Alternative considered:** keep the centered `Dialog`. Rejected: shatters the "one logical surface" principle and forces the user back into modal-app mode.
- **Alternative considered:** native OS notification with action buttons. Rejected: lossy on Linux, unreliable focus, async ack races with agent timeouts.
- **Security:** confirmation request is validated through the existing `ToolConfirmationRequestSchema` (zod) before render — no payload trust extension.

### Decision 5: Interrupt = hard stop

The `Interrupt` button issues a single new IPC call `island:interrupt` that the main process translates into:

1. `room.localParticipant.publishData('voice:user-interrupt')` to the agent (existing protocol).
2. Cancellation of any pending tool confirmation (auto-deny in-flight requests).
3. UI transition to `interrupted` state which the orb already renders.

A tooltip on hover explains: _"Stop the current response and any running tool"_.

- **Alternative considered:** silent cancel (kill TTS only). Rejected: doesn't address the runaway-tool case the user worries about.
- **Alternative considered:** yield-turn (mic-open). Rejected: voice barge-in already does this; a button for it is redundant.

### Decision 6: Idle-fade for low noise

When `surfaceState === "idle"` and no user intent for ≥5s, the dot animates to `opacity: 0.3` over 600ms. Any state change or pointer-enter restores `opacity: 1` instantly. Implemented via the island reducer (Decision 3) — no `setTimeout` sprawl in the component.

- **Alternative considered:** completely hide on idle. Rejected: breaks the affordance — user has nowhere to click to wake it.
- **Alternative considered:** hotkey-only visibility. Rejected: hidden state is its own anxiety source.

### Decision 7: Toast as a separate transient window

Task-completion (`voice:tool-completed` with terminal status, or agent's `voice:speaking-finished` after a long task) triggers `toast:show` IPC; main creates a frameless 360×72 always-on-top no-focus window above the orb, renders the toast React entry, and closes the window after 2.5s (or click-to-dismiss).

- **Alternative considered:** toast inside the orb window. Rejected: would force orb expansion mid-collapse and visually conflict with the panel.
- **Alternative considered:** native `Notification` API. Rejected: Linux DE inconsistency and styling lockout.
- **Security:** toast preload exposes only `toast:dismiss` and the typed payload — no audit/store access.

### Decision 8: Color tokens — state palette overrides brand inside the island

Add to `apps/desktop-app/src/index.css`:

```
--orb-idle:        oklch(0.65 0   0)    /* neutral gray */
--orb-listening:   oklch(0.74 0.13 230) /* tuned cyan/blue */
--orb-thinking:    oklch(0.96 0.01 240) /* near-white */
--orb-speaking:    oklch(0.78 0.15 150) /* fresh green */
--orb-interrupted: oklch(0.72 0.18 50)  /* amber */
--orb-error:       oklch(0.65 0.20 25)  /* red */
```

Document in `design-system/voiceagent/MASTER.md` under a "State-semantic exception: floating island" section.

- **Alternative considered:** force brand violet/cyan on all states. Rejected: overloads brand color with state meaning, defeats the point of the redesign.

### Decision 9: Migration of conversation history

`voice-session:messages` storage key is preserved. The orb does NOT render the timeline. Console window (added later in tasks) reads the same key. No data migration needed; just no UI surface in the orb.

- **Rollback path:** because the storage key and IPC contracts are unchanged, reverting the change re-exposes the timeline by reverting the React tree only — no data work required.

## Risks / Trade-offs

- **[Risk] Wayland/X11 always-on-top + transparency reliability** → Mitigation: feature-detect with `app.commandLine.appendSwitch('enable-features=UseOzonePlatform')` already in use; document fallback (`alwaysOnTop: false` + draggable) for known-broken DEs in `doc/06-desktop.md`. Keep the console window as a usable fallback if the orb misbehaves.
- **[Risk] Frameless drag region accidentally covering interactive elements** → Mitigation: explicit CSS `-webkit-app-region: no-drag` on every button/input; Playwright E2E that verifies click-through on Interrupt and Allow/Deny.
- **[Risk] Multi-window IPC fanout drift** → Mitigation: centralize all new channels in a single `electron/main/island.ipc.ts` with a typed channel registry; preload uses `as const` literal channel names; main validates payloads with zod.
- **[Risk] Auto-expand on every listening event becomes its own noise** → Mitigation: only auto-expand on transition `idle → listening`, not on subsequent listening events; auto-collapse 5s after `idle` returns AND no user intent.
- **[Risk] Toast spam during chained tool calls** → Mitigation: the toast surfaces only the final user-visible task completion (debounce window 1500ms after last `voice:speaking-finished`); intermediate tool completions stay silent.
- **[Risk] Test surface explosion across three windows** → Mitigation: keep state logic (`island-state.ts`, `voice-surface.ts`) pure-functional with unit tests as the bulk of coverage; one Playwright E2E happy-path per window covers wiring.
- **[Trade-off] Console window adds a second renderer & a second LiveKit subscription model** → We do NOT mount LiveKit in the console; it reads only from the persisted store and from new read-only IPC (`history:get`, `audit:get`). LiveKit stays in the orb renderer only.

## Migration Plan

1. Land changes behind a feature flag `VITE_VOICE_ISLAND` (default true in dev, gated by env in CI for one release cycle).
2. Implementation order: `island-state.ts` (TDD) → orb window main-process changes → `FloatingIsland.tsx` → toast → console (last; lowest priority).
3. The previously committed `redesign-desktop-voice-surface` commit (`9809a97`) is **not reverted** — it lives in history. This change replaces those files in-place; git diff will show the rewrite.
4. **Rollback strategy:** because the change is largely additive (new files) plus rewrite of `VoiceSession.tsx` + `VoiceOrb.tsx`, rollback = `git revert` of the implementation commit. Storage keys, IPC contracts, voice protocol, Supabase schema all untouched, so revert is safe and stateless.

## Open Questions

- Should the orb be hidden from the OS taskbar entirely, or remain present for accessibility? (Lean: hidden, with a tray icon as the recovery affordance — but tray on Linux is fragile; revisit during task 3.x.)
- Should the console window itself be feature-flagged separately so we can ship the orb first? (Lean: yes — split tasks so the console arrives in a follow-up commit if needed; the orb is the user-visible win.)
- Final hotkey for show/hide? Suggested `Ctrl+Shift+Space` (cross-platform); confirm during implementation tasks.
