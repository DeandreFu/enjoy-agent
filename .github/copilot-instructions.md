# VoiceAgent — Copilot Instructions

TypeScript monorepo: React Native + Electron clients → Node.js AI agent via LiveKit WebRTC.
Self-hosted STT (faster-whisper) + TTS (Fish Speech) on Ubuntu / RTX 3060.
Key docs: `doc/01-architecture.md`, `doc/04-backend.md`, `doc/10-supabase.md` (overrides auth/DB).

## TypeScript

- `strict: true` always. No `any`, no `as unknown as X`.
- Runtime validation with `zod` only — no manual type guards on external data.
- `type` for plain data shapes; `interface` only for extension.
- All async functions return explicit `Promise<T>`.
- No barrel `index.ts` re-exports — use direct named imports.

## Testing (TDD)

- Write the test file **before** implementing any module.
- Tests live in `src/__tests__/` co-located with source. Use `describe` + `it`, `vi.mock()`.
- Every exported function must have at least one test.

## Backend — Fastify 5

- Fastify 5 only, never Express.
- Route schemas via `fastify-type-provider-zod`. Never `req.body as SomeType`.
- Errors: `reply.code(X).send({ error: '...' })`.

## React Native

- No `document`, `window`, `navigator.mediaDevices`, or any browser API.
- Audio: `@livekit/react-native` AudioSession APIs only.
- Navigation: Expo Router file-based routing only. No React Navigation.
- Styling: `StyleSheet` only — no styled-components, no NativeWind.
- Supabase: `AsyncStorage` as storage adapter, `detectSessionInUrl: false`.

## Electron

- All `BrowserWindow`: `nodeIntegration: false`, `contextIsolation: true`.
- Renderer ↔ main only via `window.electronAPI` (contextBridge). File I/O in main via IPC.
- `livekit-client` runs in renderer; `livekit-server-sdk` runs in main.
- Supabase client in renderer only — never in main process.

## Auth & Database — Supabase

- Auth via Supabase SDK on the client. No custom JWT issuance.
- DB reads/writes via `@supabase/supabase-js` directly from clients — not through API Gateway.
- API Gateway scope: LiveKit token signing + bridge session orchestration only.
- Supabase JWT (`getSession().access_token`) is the Bearer token for API Gateway calls.
- Schema changes in `supabase/migrations/` as numbered SQL files. Never Prisma.
- Every table: RLS enabled with policies defined.

## External API Contracts

- `whisper-api` → `POST /v1/audio/transcriptions` matching OpenAI Whisper format.
- `fish-speech-api` → `POST /v1/audio/speech` matching OpenAI TTS format.
- Both enable `baseURL` override in `@livekit/agents-plugin-openai`.

## Git

Conventional commits: `type(scope): description`
Types: `feat` `fix` `test` `docs` `refactor` `chore` — one logical change per commit.

## Pinned Versions

```
@livekit/agents               ^1.0.0
@livekit/agents-plugin-openai ^1.0.0
@livekit/agents-plugin-silero ^1.0.0
livekit-client                ^2.5.0
livekit-server-sdk            ^2.7.0
@livekit/react-native         ^2.4.0
@supabase/supabase-js         ^2.46.0
fastify                       ^5.1.0
zod                           ^3.23.0
vitest                        ^2.1.0
expo                          ~52.0.0
react-native                  0.76.3
electron                      ^33.2.0
electron-vite                 ^2.3.0
turbo                         ^2.3.0
typescript                    ^5.6.0
```

## Out of Scope

No `apps/web/`, Moshi, Pipecat, Prisma, PostgreSQL container, auth routes in API Gateway,
or custom `.env` files — generate from `.env.example` only.
