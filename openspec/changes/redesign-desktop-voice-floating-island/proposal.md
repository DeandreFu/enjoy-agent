## Why

The just-shipped desktop voice surface (`redesign-desktop-voice-surface`) reproduces the _chat-bubble voice_ failure mode: a dense, full-window work surface that fights for the user's attention. Voice AI is a co-pilot — the screen exists to lower cognitive anxiety ("am I being heard?", "is it thinking?", "did it finish?"), not to host a conversation timeline. We need to invert the paradigm: the UI is **state visualization**, not interface.

## What Changes

- **BREAKING**: Replace the three-zone work surface with a "floating island" pattern — a small always-on-top window containing a CSS-driven 12–32px state dot in a 48px click target that expands into a 320px dark-only panel on click or blocking confirmation.
- Convert the desktop's primary `BrowserWindow` into a frameless, transparent, always-on-top, draggable orb window with persisted screen position.
- Add an _optional_, opt-in **Console** window for conversation history, transcript export, audit log, and settings. The orb is the app; the console is a deliberate detour.
- Redefine the orb visual: state-driven color (gray/cyan/white/green), idle fade to ~30% opacity after 5s, restore on any state change. State colors override brand palette inside the island.
- Replace the centered tool-confirmation `Dialog` with an **inline** confirmation block inside the expanded panel — auto-expand the island when a confirmation arrives.
- Add panel open triggers: click the dot · tool confirmation arrives. Listening/thinking/speaking remain orb-only state visualizations. Auto-collapse after 8 seconds of panel inactivity.
- Add a single first-class **Interrupt** action with hard-stop semantics (cancel current utterance + abort active tool/turn).
- Add a minimal **toast** surface (frameless transient window) for task-completion notifications (auto-dismiss ~2.5s).
- Add `--orb-{idle,listening,thinking,speaking,interrupted,error}` design tokens to the desktop CSS layer; document the override in `design-system/voiceagent/MASTER.md`.
- Retire (move to console) the in-orb conversation timeline, transcript review accordion, recovery panel, activity log card, and the centered confirmation dialog.

## Capabilities

### New Capabilities

- `desktop-floating-island`: window topology, position persistence, expand/collapse state machine, idle-fade behavior, hotkey, multi-window IPC (orb ↔ console ↔ toast).
- `desktop-task-toast`: transient frameless notification surface for task-completion events with auto-dismiss and minimal styling.

### Modified Capabilities

- `voice-session-ui`: switches from dense work surface to a single-purpose floating island; live transcript shows latest 3 lines only, history relocates to opt-in console.
- `voice-orb-component`: becomes the entire window's visual content at discoverable desktop dot sizes within a 48px click target, with state-color palette, idle-opacity fade, and CSS-only state-machine-driven transitions.
- `desktop-voice-session`: window now frameless/transparent/always-on-top; tool confirmation surfaces inline in the panel; interrupt becomes a first-class IPC action; conversation persistence migrates to console window.

## Impact

- `apps/desktop-app/electron/main/`: window creation (frameless, transparent, alwaysOnTop, no taskbar), position persistence via `storeSet`, optional second `BrowserWindow` for console + transient window for toast, new IPC channels (`island:expand`, `island:collapse`, `island:interrupt`, `console:open`, `toast:show`).
- `apps/desktop-app/src/pages/VoiceSession.tsx`: rewritten as `FloatingIsland.tsx` — dot + collapsible panel, no Cards, no Sheet, no Dialog.
- `apps/desktop-app/src/components/VoiceOrb.tsx`: re-purposed to render as a 18–24px state dot with new color tokens and opacity state.
- `apps/desktop-app/src/lib/voice-surface.ts`: state mapping is reused intact; presentation actions extended with `interrupt` and `expand/collapse` intents.
- New `apps/desktop-app/src/pages/Console.tsx` (opt-in) hosting the existing conversation timeline, transcript review, recovery, activity log, and tool history.
- New `apps/desktop-app/src/pages/Toast.tsx` for the transient completion notification.
- `apps/desktop-app/src/index.css` + `design-system/voiceagent/MASTER.md`: add `--orb-*` semantic color tokens.
- Tests: replace `VoiceSession.test.tsx` assertions with island state-driven tests; add Playwright multi-window E2E (orb visible · panel expands on listening · console opens on hotkey · toast appears on completion).
- Out of scope: mobile app, agent service, design system MASTER.md global redesign, removal of conversation persistence (it migrates, doesn't disappear).
