## Why

The desktop app currently has functional IPC/LiveKit plumbing but all three screens (Dashboard, VoiceSession, IncomingCall) use raw inline `style={}` objects with placeholder content. Users cannot authenticate, the voice session provides no real feedback, and the Supabase auth + API Gateway integration is unfinished. Now that the dev environment (Tailwind CSS v4, shadcn-ui, Vitest, CI/CD) is established, we can build the real UI and wire up every screen to the running backend services.

## What Changes

- Replace all inline-styled pages with Tailwind + shadcn-ui components following `design-system/MASTER.md`
- Add **Login page** — Supabase email/password auth, renders when no session; token stored in Zustand + `electron-store`
- Rebuild **Dashboard** — shows device ID, real connection badge, and a "Connect" button that triggers the LiveKit join flow
- Rebuild **VoiceSession** — animated VoiceOrb (pulsing ring on audio activity), real `connectionStatus` + `deviceId` header, tool-call sidebar with shadcn `ScrollArea` + `Badge`
- Rebuild **IncomingCall** — full-screen dark overlay with caller info, shadcn `Avatar`, animated ring, Accept/Reject `Button` (green/red variants)
- Implement `useAuth` hook — wraps Supabase `onAuthStateChange`, exposes `session`, `signIn`, `signOut`; persists session token to `electron-store` via IPC so main process can use it for API gateway calls
- Wire `useDesktopSession.connect()` to be called automatically after successful auth

## Capabilities

### New Capabilities

- `auth-flow`: Login screen → Supabase sign-in → session persisted; app auto-navigates to Dashboard on success; token forwarded to main via IPC
- `dashboard-ui`: Redesigned Dashboard with real status badge, device ID display, and Connect/Disconnect control
- `voice-session-ui`: Redesigned VoiceSession with VoiceOrb (custom domain component), live connection header, tool-call activity panel
- `incoming-call-ui`: Redesigned IncomingCall full-screen overlay with animated caller ring, shadcn Avatar, Accept/Reject buttons
- `voice-orb-component`: Bespoke `VoiceOrb` component (animated SVG ring + inner glow) not covered by shadcn-ui — sole custom component in this change

### Modified Capabilities

_(none — all existing screens are replaced, not extending existing specs)_

## Impact

- **`apps/desktop-app/src/pages/`**: All three pages (Dashboard, VoiceSession, IncomingCall) fully rewritten
- **`apps/desktop-app/src/hooks/useAuth.ts`**: New hook (Supabase + electron-store persistence)
- **`apps/desktop-app/src/components/VoiceOrb.tsx`**: New domain-specific custom component
- **`apps/desktop-app/src/components/ui/`**: Consumes Button, Badge, Card, Avatar, ScrollArea, Separator, Skeleton, Tooltip (pre-installed by `desktop-dev-environment`)
- **`apps/desktop-app/src/App.tsx`**: Add `"login"` page state; gate Dashboard/VoiceSession behind auth check
- **`apps/desktop-app/electron/preload.ts`**: Add `storeSet`/`storeGet` for auth token persistence via `electron-store`
- **`apps/desktop-app/electron/main/ipc.ts`**: Handle `store:set` / `store:get` channels
- **`apps/desktop-app/src/__tests__/`**: Unit tests for `useAuth`, `VoiceOrb`, `IncomingCall`, `Dashboard`
