## Context

The backend stack is fully operational:

- **Supabase** — auth provider (email/password). Client SDK: `@supabase/supabase-js ^2.46.0`
- **API Gateway** (Fastify 5) — issues LiveKit tokens at `POST /api/rooms/desktop/register` using the Supabase JWT as Bearer
- **LiveKit** — SFU. Desktop joins room `desktop:{deviceId}`. Agent joins the same room to enable voice
- **Agent** (`@livekit/agents ^1.0.0`) — AI voice agent, connects via LiveKit, uses faster-whisper STT + Fish Speech TTS

Desktop app constraints (from copilot-instructions):

- `livekit-client` runs in renderer; `livekit-server-sdk` only in main
- Supabase client in renderer only — never in main
- All renderer↔main communication via `window.electronAPI` (contextBridge)
- `nodeIntegration: false`, `contextIsolation: true` always
- Strict TypeScript, no `any`
- shadcn reuse-first policy

Current state of UI:

- `App.tsx` manages page state (`"dashboard" | "voice" | "incoming-call"`) via `useState`
- `VoiceSession` has the LiveKit connection logic in `useDesktopSession` but no auth gating
- All pages use raw inline `style={}` with placeholder content
- No login screen, no auth flow

## Goals / Non-Goals

**Goals:**

- Add Supabase auth login screen that gates access to all other pages
- Persist the Supabase `access_token` to `electron-store` via IPC so main process can include it in API gateway requests
- Rebuild Dashboard, VoiceSession, IncomingCall pages with Tailwind + shadcn-ui following `design-system/MASTER.md` (AI-Native dark theme, Inter/JetBrains Mono fonts)
- Implement `VoiceOrb` — animated SVG component (pulsing ring + glow on audio activity), the only custom non-shadcn component
- Wire auth token into `useDesktopSession.connect()` automatically after login
- Write unit tests for all new hooks and components

**Non-Goals:**

- OAuth / SSO sign-in (email+password only for this change)
- In-app account registration (users pre-registered via Supabase dashboard)
- Desktop-to-mobile bridging UI polish (separate change after voice is validated)
- macOS/Windows specific window chrome (title bar, traffic lights) — out of scope

## Decisions

### D1: Page routing stays as `useState` (not React Router)

**Decision:** Keep the existing `useState<Page>` navigation in `App.tsx`, adding `"login"` as a new page state.

**Rationale:** The desktop app has exactly 4 screens; React Router adds unnecessary complexity. Electron has no URL bar. The existing pattern is simple and already works.

**Alternative considered:** React Router in memory mode — adds 15KB bundle, no benefit for 4 static screens.

### D2: Supabase client singleton in renderer

**Decision:** Create `src/lib/supabase.ts` that exports a singleton `createClient()` instance. Auth token is read from `electron-store` on startup via `window.electronAPI.storeGet('authToken')` to restore session across restarts.

**Rationale:** Per copilot-instructions, Supabase client lives in renderer only. `electron-store` bridges to main for persistence across restarts via a new IPC channel pair (`store:set` / `store:get`).

**Alternative considered:** Passing token through URL query param on app load — insecure, not applicable to Electron.

### D3: VoiceOrb as custom component (not shadcn)

**Decision:** `src/components/VoiceOrb.tsx` — an SVG-based animated ring that reacts to `isActive: boolean` prop. Uses CSS animation (`@keyframes pulse-ring`) via Tailwind's `animate-*` utilities + inline SVG. This is the only custom component in this change; it has no shadcn equivalent.

**Rationale:** The pulsing audio waveform orb is the signature visual of a voice AI app. No shadcn component provides animated audio feedback. All other UI elements (buttons, cards, badges, avatars) use shadcn.

### D4: Design system tokens — AI-Native Dark theme

**Decision:** Follow `design-system/MASTER.md` AI/Chatbot Platform recommendations:

- Primary: Indigo/Purple spectrum (CSS var `--color-primary: #6366f1`)
- Background: Deep dark (`#09090b` zinc-950)
- Card surface: `#18181b` zinc-900
- Foreground: `#fafafa` zinc-50
- Accent: Electric blue `#3b82f6`
- Font: `Inter` for UI text, `JetBrains Mono` for tool call log

**Rationale:** AI-Native dark theme is the top recommendation for AI/Chatbot Platform apps per the design system. It conveys technical sophistication and aligns with the app's purpose as an AI coding assistant interface.

### D5: Auth token forwarded to main via IPC on every sign-in

**Decision:** On `onAuthStateChange` event in `useAuth`, if `session` is non-null, call `window.electronAPI.storeSet('authToken', session.access_token)`. Main process reads from `electron-store` when needed for API gateway requests it makes directly.

**Rationale:** Secure, aligns with contextBridge pattern. Main never has access to Supabase SDK but can use the raw token for its own fetch calls.

## Risks / Trade-offs

| Risk                                                            | Mitigation                                                                                                                                      |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Supabase session expiry mid-session breaks LiveKit connection   | Subscribe to `onAuthStateChange` in `useAuth`; on `TOKEN_REFRESHED` update store; on `SIGNED_OUT` navigate back to login and disconnect LiveKit |
| VoiceOrb animation performance on weaker hardware               | CSS animation only (no JS RAF loop); `will-change: transform` applied; animation pauses when `isActive=false`                                   |
| `electron-store` serialization of Supabase token string is safe | Tokens are opaque strings, no structured data risks                                                                                             |
| shadcn dark mode: ensure `dark` class on `<html>`               | Set `document.documentElement.classList.add('dark')` in `main.tsx` at startup; design system is dark-only                                       |

## Migration Plan

1. Add `"login"` page state to `App.tsx` — initial page is `"login"` if no stored token
2. Create `src/lib/supabase.ts` singleton + `useAuth` hook
3. Add `store:set` / `store:get` IPC channels to preload + main/ipc.ts
4. Build Login page (shadcn Card + Input + Button) — on success navigate to `"dashboard"`
5. Rebuild Dashboard (shadcn Card + Badge + Button + Skeleton)
6. Build VoiceOrb component
7. Rebuild VoiceSession (layout: header + center orb + sidebar ScrollArea)
8. Rebuild IncomingCall (dark overlay + Avatar + Accept/Reject buttons)
9. Write unit tests for all new modules
10. Manual E2E smoke test: login → dashboard → connect → verify LiveKit room joined

**Rollback:** All changes are in `apps/desktop-app/src/`. Git revert is clean.

## Open Questions

- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` must be in `.env` — confirm these are set in the dev environment before implementing (check `.env.example`)
- Audio activity detection for VoiceOrb: LiveKit `ParticipantEvent.AudioLevel` vs simple boolean from `useDesktopSession` — design for extensibility, start with boolean prop
