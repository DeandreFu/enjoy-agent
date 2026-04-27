## 1. Auth Foundation

- [ ] 1.1 Verify `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are in `apps/desktop-app/.env` (copy from `.env.example` if missing)
- [ ] 1.2 Create `apps/desktop-app/src/lib/supabase.ts` — singleton `createClient(url, anonKey)` with no `storage` option (token managed manually via electron-store)
- [ ] 1.3 Add `store:set` and `store:get` IPC handlers to `apps/desktop-app/electron/main/ipc.ts` using `electron-store`
- [ ] 1.4 Expose `storeSet(key, value): Promise<void>` and `storeGet(key): Promise<string | null>` in `apps/desktop-app/electron/preload.ts` via contextBridge
- [ ] 1.5 Add corresponding types to `apps/desktop-app/src/electron-api.d.ts`
- [ ] 1.6 Create `apps/desktop-app/src/hooks/useAuth.ts` — wraps `supabase.auth.onAuthStateChange`, exposes `{ session, signIn, signOut, loading }`; on session update calls `storeSet('authToken', token)`; on sign-out clears token
- [ ] 1.7 Write unit test `src/__tests__/hooks/useAuth.test.ts` — mock supabase client, assert signIn/signOut/token persistence behavior

## 2. Login Page

- [ ] 2.1 Create `apps/desktop-app/src/pages/Login.tsx` — shadcn `Card` with `CardHeader` (title "Sign in to VoiceAgent"), `CardContent` (email `Input` + password `Input`), `CardFooter` (`Button` type="submit")
- [ ] 2.2 Add form state with `useState` for email/password; call `signIn({ email, password })` on submit
- [ ] 2.3 Show error `Badge` variant `"destructive"` below form on auth error
- [ ] 2.4 Show loading state (`disabled` button + spinner) while sign-in is in flight
- [ ] 2.5 On successful sign-in, call `onSuccess()` prop to let `App.tsx` navigate to `"dashboard"`
- [ ] 2.6 Write unit test `src/__tests__/pages/Login.test.tsx` — assert form renders, error state, loading state

## 3. App.tsx Auth Gate

- [ ] 3.1 Add `"login"` to the `Page` type union in `App.tsx`
- [ ] 3.2 On mount, call `window.electronAPI.storeGet('authToken')` — if null/empty, set page to `"login"`; otherwise set page to `"dashboard"`
- [ ] 3.3 Pass `onSuccess={() => setPage("dashboard")}` to `<Login />`
- [ ] 3.4 Pass `onSignOut={() => setPage("login")}` down to Dashboard and VoiceSession headers via props or context

## 4. VoiceOrb Component

- [ ] 4.1 Create `apps/desktop-app/src/components/VoiceOrb.tsx` — SVG with outer ring (`animate-ping` when `isActive`) and inner indigo gradient circle; `role="img"` + `aria-label` per spec
- [ ] 4.2 Style: inactive = `stroke-zinc-600`; active outer ring = `fill-indigo-500/30 animate-ping`; active inner = radial gradient `from-indigo-500 to-violet-600`
- [ ] 4.3 Support `size` prop defaulting to `96` (px); all SVG dimensions scale from this
- [ ] 4.4 Write unit test `src/__tests__/components/VoiceOrb.test.tsx` — assert `animate-ping` class present when `isActive={true}`, absent when `false`; assert aria-label values

## 5. Dashboard Page

- [ ] 5.1 Rewrite `apps/desktop-app/src/pages/Dashboard.tsx` using shadcn `Card`, `Badge`, `Button`, `Skeleton`, `Tooltip`, `DropdownMenu`
- [ ] 5.2 Use `useDesktopSession` for `connectionStatus` + `deviceId`; use `useAuth` for `signOut`
- [ ] 5.3 "Connect" button reads `authToken` via `storeGet`; calls `connect(token)` or navigates to `"login"` if missing
- [ ] 5.4 "Disconnect" button calls `disconnect()` and navigates to `"dashboard"` (resets to idle)
- [ ] 5.5 Status badge: idle → gray "Disconnected", connecting → yellow "Connecting…", connected → green "● Connected", error → destructive "Error"
- [ ] 5.6 Device ID shown in `Tooltip` on a monitor icon; sign-out in `DropdownMenu` header
- [ ] 5.7 On `connectionStatus === "connected"`, show `Button` labeled "Go to Voice Session" that sets page to `"voice"`
- [ ] 5.8 Write unit test `src/__tests__/pages/Dashboard.test.tsx` — render with mocked hooks, assert badge text and button states

## 6. VoiceSession Page

- [ ] 6.1 Rewrite `apps/desktop-app/src/pages/VoiceSession.tsx` — two-column layout: center column (`VoiceOrb` + status text), right sidebar (tool-call log)
- [ ] 6.2 Pass `isActive={connectionStatus === "connected"}` to `VoiceOrb`
- [ ] 6.3 Sidebar: shadcn `ScrollArea` wrapping tool-call entries; each entry: `Badge` (tool_name), timestamp in `font-mono`, `Separator`, error in `Badge variant="destructive"`
- [ ] 6.4 Empty sidebar state: shadcn `Skeleton` lines with "Waiting for tool activity…" label
- [ ] 6.5 Header: connection `Badge` + device `Tooltip` + "Disconnect" `Button variant="outline"` → calls `disconnect()` + `onDisconnect()` prop
- [ ] 6.6 Write unit test `src/__tests__/pages/VoiceSession.test.tsx` — assert VoiceOrb receives correct `isActive`, tool entries render

## 7. IncomingCall Page

- [ ] 7.1 Rewrite `apps/desktop-app/src/pages/IncomingCall.tsx` — full-screen `bg-zinc-950 text-zinc-50`, centered column layout
- [ ] 7.2 `Avatar` with `AvatarFallback` (first 2 chars of `fromUserId` or "?")
- [ ] 7.3 Animated ring: `absolute inset-0 rounded-full bg-indigo-500/40 animate-ping` positioned around avatar wrapper
- [ ] 7.4 "Incoming Bridge Call" heading, caller ID muted text
- [ ] 7.5 Accept `Button` (`bg-green-500 hover:bg-green-600 text-white rounded-full`) + Reject `Button variant="destructive" rounded-full`
- [ ] 7.6 Both buttons `disabled` while loading; show spinner icon inside active button using `Loader2` from `lucide-react`
- [ ] 7.7 Write unit test `src/__tests__/pages/IncomingCall.test.tsx` — assert caller name renders, button states, accept/reject callbacks

## 8. Global Dark Mode + Typography

- [ ] 8.1 Add `document.documentElement.classList.add('dark')` to `apps/desktop-app/src/main.tsx` (dark-only app)
- [ ] 8.2 Add Inter + JetBrains Mono Google Fonts import to `apps/desktop-app/index.html`
- [ ] 8.3 Update `index.css`: set `font-family: 'Inter', sans-serif` on `body`; set `.font-mono { font-family: 'JetBrains Mono', monospace }`
- [ ] 8.4 Update CSS variables in `index.css` to match design-system dark tokens (background, foreground, primary, card, border)

## 9. Final Validation

- [ ] 9.1 Run `pnpm --filter @voiceagent/desktop test:unit` — all tests pass
- [ ] 9.2 Run `pnpm --filter @voiceagent/desktop dev` — app opens, shows login screen, sign-in works
- [ ] 9.3 Manual E2E: login → Dashboard (Connect) → VoiceSession (orb animates when connected) → Disconnect → back to Dashboard
- [ ] 9.4 Manual E2E: trigger bridge call from mobile simulator → IncomingCall appears → Accept → VoiceSession with active orb
- [ ] 9.5 Run `pnpm --filter @voiceagent/desktop build:local` — packaged app launches and shows login screen
- [ ] 9.6 Commit: `feat(desktop): add Tailwind/shadcn UI, auth flow, voice session, and incoming call screens`
