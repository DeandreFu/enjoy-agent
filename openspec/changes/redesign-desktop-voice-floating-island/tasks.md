## 1. Island state reducer (TDD foundation)

- [x] 1.1 Write `apps/desktop-app/src/__tests__/lib/island-state.test.ts` covering: collapsed→expanded on listening transition, expanded→collapsed after 5000ms idle with no intent, sticky-expanded for clarifying/recovering/tool-confirmation, idle-fade opacity at ≥5000ms idle, pointer-enter restores opacity to 1.0, user `dismiss` intent collapses sticky panels, sticky persists with `autoCollapseAt: null`.
- [x] 1.2 Implement `apps/desktop-app/src/lib/island-state.ts` exporting `IslandPhase`, `IslandIntent`, `IslandState`, and a pure reducer `computeIslandState(input)` that satisfies 1.1. No React, no timers — purely functional.
- [x] 1.3 Run `pnpm --filter desktop-app test -- island-state` and confirm green.

## 2. Design tokens & color palette

- [x] 2.1 Add `--orb-idle`, `--orb-listening`, `--orb-thinking`, `--orb-speaking`, `--orb-interrupted`, `--orb-recovering`, `--orb-error` CSS custom properties to `apps/desktop-app/src/index.css` (oklch values per design.md Decision 8).
- [ ] 2.2 Add a "State-semantic exception: floating island" subsection to `design-system/voiceagent/MASTER.md` documenting the override and listing the new tokens.

## 3. Electron main: window topology

- [x] 3.1 Refactor orb window creation in `apps/desktop-app/electron/main/index.ts` (or equivalent) to a fixed 360×360 frameless transparent always-on-top window with `skipTaskbar: true` and `resizable: false`. Keep `nodeIntegration: false`, `contextIsolation: true`.
- [x] 3.2 Create `apps/desktop-app/electron/main/island.ipc.ts` with a typed channel registry: `island:expand`, `island:collapse`, `island:interrupt`, `island:setPosition`, `island:openConsole`, `toast:show`. Validate every payload with zod. Export channel name constants.
- [x] 3.3 Implement orb position persistence: read `island:position` on boot via the existing electron-store bridge; default to bottom-right of primary display; write on debounced `move` events.
- [ ] 3.4 Wire `island:interrupt` to publish `voice:user-interrupt` data to the LiveKit room and auto-deny in-flight `tool-confirmation:respond` requests via the existing executor.
- [ ] 3.5 Register a global hotkey `Ctrl+Shift+Space` (configurable, fallback `Alt+Shift+Space` if registration fails) that toggles orb visibility.
- [x] 3.6 Update the orb preload (`apps/desktop-app/electron/preload/*.ts`) to expose `window.electronAPI.island.{expand, collapse, interrupt, setPosition, openConsole, showToast}` via `contextBridge.exposeInMainWorld`. Do not expose `ipcRenderer` directly.
- [ ] 3.7 Add `apps/desktop-app/electron/main/__tests__/island.ipc.test.ts` covering channel registry shape, zod rejection of malformed payloads, and the auto-deny path of `interrupt` with a pending confirmation. Use `vi.mock()` for LiveKit and store bridges.

## 4. Renderer: VoiceOrb redesign

- [x] 4.1 Rewrite `apps/desktop-app/src/__tests__/components/VoiceOrb.test.tsx` to assert: state→fill via `--orb-{state}` class, size clamp to `[12, 32]`, opacity prop applied to wrapper, `aria-label` per state, no `framer-motion` import.
- [x] 4.2 Rewrite `apps/desktop-app/src/components/VoiceOrb.tsx` to render a single circular SVG with state-driven `--orb-*` color, optional `size` prop (default 24, clamp 12–32), `opacity` prop with 600ms transition, no decorative outer ring.
- [x] 4.3 Run `pnpm --filter desktop-app test -- VoiceOrb` and confirm green.

## 5. Renderer: FloatingIsland page

- [x] 5.1 Write `apps/desktop-app/src/__tests__/pages/FloatingIsland.test.tsx` covering: collapsed phase shows only the orb (no `Card`/`Sheet`/`Dialog`), expanded phase shows ≤3 transcript lines + task label + Interrupt button, listening transition auto-expands within 100ms, tool confirmation forces expanded-sticky and renders inline (no Dialog), Interrupt click invokes `window.electronAPI.island.interrupt()` and auto-denies a pending confirmation, idle-return collapses after 5s with no intent, drag region applied only to panel header (`-webkit-app-region: drag`).
- [x] 5.2 Create `apps/desktop-app/src/pages/FloatingIsland.tsx` consuming `useDesktopSession`, `createVoiceSurfacePresentation`, and `computeIslandState`. Render the orb in the bottom-right of the 360×360 transparent window in collapsed phase; render a 320px panel in expanded phases. Use shadcn `Button` (variant `destructive`) for Interrupt with `Tooltip`.
- [x] 5.3 Replace the legacy `VoiceSession.tsx` reference in the desktop app router with `FloatingIsland.tsx`. Delete `VoiceSession.tsx` and its test file (the prior change's surface is fully superseded).
- [x] 5.4 Verify all interactive elements (Interrupt, Allow, Deny, Dismiss) have `-webkit-app-region: no-drag` styling.

## 6. Renderer: Console window (opt-in)

- [ ] 6.1 Create `apps/desktop-app/src/pages/Console.tsx` rendering the conversation timeline, transcript review accordion, recovery/clarification panels, and tool audit log — reusing the data structures from `voice-surface.ts`. No LiveKit imports.
- [ ] 6.2 Add a Vite multi-entry config (`vite.config.ts` `build.rollupOptions.input`) for `index.html` (orb) and `console.html` (console) so the console renderer loads `Console.tsx`.
- [ ] 6.3 Implement `island:openConsole` IPC: lazily create a 1024×720 standard `BrowserWindow` loading `console.html`; reuse the same window if already open.
- [ ] 6.4 Add `apps/desktop-app/src/__tests__/pages/Console.test.tsx` asserting the timeline reads from `voice-session:messages` and renders persisted messages.

## 7. Toast surface

- [ ] 7.1 Create `apps/desktop-app/src/pages/Toast.tsx` rendering a 360×72 panel with title and optional detail; auto-dismiss timer (2500ms) and click-to-dismiss-and-open-console.
- [ ] 7.2 Add `toast.html` Vite entry; main process `toast:show` IPC creates a frameless transparent always-on-top no-focus `BrowserWindow` 8px above the orb's current position.
- [ ] 7.3 Implement debounce in `electron/main/island.ipc.ts`: track last `voice:speaking-finished` timestamp; emit `toast:show` only if no `voice:tool-started` arrives within 1500ms.
- [ ] 7.4 Add `apps/desktop-app/electron/main/__tests__/toast.debounce.test.ts` covering single-toast-on-chained-tools and re-engagement-cancels-pending-toast.

## 8. E2E and visual checks

- [ ] 8.1 Add `apps/desktop-app/src/e2e/floating-island.spec.ts` (Playwright): launch app, assert orb window is 360×360 frameless, click orb to expand, simulate listening event to auto-expand, simulate tool confirmation to render inline, click Interrupt and assert IPC fires.
- [ ] 8.2 Capture screenshots `floating-island-collapsed.png`, `floating-island-expanded.png`, `floating-island-tool-confirm.png`, `floating-island-toast.png` and save under `apps/desktop-app/test-results/`.

## 9. Validation & finalization

- [x] 9.1 Run `pnpm --filter desktop-app lint` and resolve any issues.
- [x] 9.2 Run `pnpm --filter desktop-app test` and ensure all unit tests pass.
- [ ] 9.3 Run `pnpm --filter desktop-app test:e2e -- floating-island` and ensure E2E passes.
- [ ] 9.4 Manually launch the desktop app, verify orb appears in bottom-right, expand panel works, interrupt works, idle-fade works after 5s. Record outcome in commit message.
- [ ] 9.5 Commit as `feat(desktop): floating-island voice surface` with a body summarizing the paradigm shift and listing the spec deltas.
