## Context

The VoiceAgent stack spans Electron 33 (main + Chromium renderer), a
Node 22 Fastify API gateway, a `@livekit/agents` Node worker, a
self-hosted LiveKit SFU running in Docker, plus Supabase for auth/db.
Each component logs to its own sink (Electron stderr, Docker stdout,
Chromium DevTools console, Pino on Fastify). Recent debugging sessions
showed three structural problems for an AI coding agent:

1. The renderer console is **invisible** to the agent — Chromium logs
   the only signal that confirms WebRTC SDP errors / mic permission
   failures, and that signal never reaches the terminal the AI watches.
2. There is **no mechanical reproduction**: every fix requires the
   developer to start Electron, log in, click Connect, accept a mic
   prompt, and visually confirm audio. The agent cannot do any of that.
3. Logs across processes are unstructured plain text with no shared
   correlation ID, so the agent cannot reliably link a renderer error
   to the LiveKit ICE flap and the agent worker dispatch event.

Constraints we must respect:

- **Electron security**: `contextIsolation: true`, `nodeIntegration:
  false` — the renderer→main log bridge must go through `contextBridge`
  exposed on `window.electronAPI`, never via direct `ipcRenderer`.
- **Strict TypeScript** and **TDD**: every new module needs a Vitest
  spec written before the implementation, and `any` is banned.
- **No new runtime dependencies in production** — the harness must
  tree-shake / be excluded under `NODE_ENV === "production"`.
- **Linux-first dev environment** (Ubuntu 24, RTX 3060) — the harness
  is built for that target; macOS support is best-effort.

## Goals / Non-Goals

**Goals**

- An AI coding agent can run a single command (`pnpm debug:e2e`) and
  receive a deterministic pass/fail signal plus structured evidence
  for any failure, without any human interaction.
- All process logs (Electron main + renderer console + agent worker +
  api-gateway + LiveKit container) land in `.debug/logs/<run-id>/` as
  NDJSON sharing one schema and one correlation ID per session.
- Reproducing a voice-chat session is fully scripted: fake mic source,
  fake auto-accepted media permission, scripted UI clicks, scripted
  utterance, scripted assertion on agent reply.
- The cookbook (`docs/debug/cookbook.md`) is structured as
  `symptom → log selector (jq query) → likely cause → fix pattern`,
  so the agent's failure-handling loop is mechanical.
- The harness is **transferable**: design and code patterns are
  documented in `blogs/ai-coding-agent-debug-system/` for reuse in
  other AI-driven monorepos.

**Non-Goals**

- Production observability (Sentry, OpenTelemetry export). The harness
  is dev-only.
- CI integration on every PR (would require GPU runners). A separate
  follow-up change handles CI smoke tests.
- Mobile (Expo) E2E. Same NDJSON schema will be reused later but
  Detox/Maestro plumbing is out of scope.
- Replacing existing Vitest unit tests; the harness is additive.
- Windows or macOS-specific Electron quirks beyond what Playwright's
  Electron driver already handles.

## Decisions

### D1. Use NDJSON files under `.debug/logs/<run-id>/<source>.ndjson` as the single log substrate

Each line is a JSON object with `{ ts, level, source, runId, correlationId?, event, ...payload }`. Per-source files (one per process) avoid cross-stream interleave races; a `runId` directory groups them.

**Alternative considered**: A single `combined.ndjson` per run.
**Rejected because**: Concurrent appenders from 5 processes need either fsync coordination or a centralised socket; per-source files with deterministic merge-on-read keeps producers trivial (just `fs.createWriteStream(.., { flags: 'a' })` or Pino transport) and lets the agent grep one source at a time.

**Alternative considered**: Stream into Loki/Vector locally.
**Rejected because**: Adds a deployment dependency for every developer; NDJSON files + `jq` are universal, free, and already part of the agent's tool surface (read_file, grep_search).

### D2. Use a shared `runId` injected via `DEBUG_RUN_ID` env var; correlation IDs are per-room

The harness generates `runId = ulid()` once before booting any process, exports `DEBUG_RUN_ID`, and every component reads it. Within a run, the LiveKit `room` name (`desktop:{deviceId}`) doubles as the cross-process `correlationId`.

**Alternative considered**: W3C traceparent / OpenTelemetry traces.
**Rejected because**: Agent + LiveKit + Chromium each need separate OTel SDK setup; we'd ship more infrastructure than the bug we're trying to debug. The room name already crosses every boundary in our system.

### D3. Renderer logs reach the agent via a contextBridge `debug:log` IPC channel — never via opening DevTools

`apps/desktop-app/electron/preload.ts` exposes `window.electronAPI.debugLog(level, event, payload)`. The renderer entry monkey-patches `console.{log,warn,error}` plus a global `unhandledrejection`/`error` listener so every browser-side log forwards to main, which appends to `.debug/logs/<run-id>/renderer.ndjson`.

**Alternative considered**: Connect to Chromium's CDP on `--remote-debugging-port=9222` and stream `Runtime.consoleAPICalled`.
**Rejected because**: CDP gives noisy mixed JSON without our schema, requires an extra long-lived process, and is fragile across Electron upgrades. The IPC bridge is 30 lines, ships with our existing security model (contextIsolation respected), and emits our schema directly.

**Security**: This decision honours the project's contextBridge constraint — the renderer never imports `electron`, only calls a single allow-listed function exposed on `window.electronAPI`.

### D4. Playwright `_electron.launch()` drives the Electron app with synthetic media

We use `playwright`'s experimental `_electron` API. Chromium flags `--use-fake-ui-for-media-stream` (auto-accept getUserMedia) and `--use-file-for-fake-audio-capture=<wav>` inject a deterministic 16 kHz mono WAV (a pre-recorded "Hello, can you hear me?" clip stored at `apps/desktop-app/src/e2e/fixtures/utterance.wav`). The harness reads `agent.ndjson` looking for `event: "agent.response.tts.first_byte"` to assert the agent replied within 10 s.

**Alternative considered**: A real microphone via `pulseaudio` virtual sink.
**Rejected because**: Non-deterministic (audio levels vary), requires PulseAudio config on Ubuntu hosts, and breaks on Wayland. Chromium's fake-audio-capture is purpose-built for this.

**Alternative considered**: Spectron.
**Rejected because**: Officially deprecated since 2022; Playwright's `_electron` is the current upstream-recommended path.

### D5. Permission grants in main are gated by `DEBUG_FAKE_MEDIA=1`

Production code path keeps the `setPermissionRequestHandler` we already added, but in debug mode it short-circuits to `callback(true)` for `media` requests **and** the renderer skips the OS prompt because Chromium's fake-UI flag is set. This keeps the production permission flow auditable while making the test deterministic.

**Alternative considered**: Removing the permission handler entirely under debug.
**Rejected because**: It would diverge the test path from production behaviour — exactly the bug we just hit. Keeping the same handler with one branch preserves coverage.

**Security**: The `DEBUG_FAKE_MEDIA` env var is only read in `app.whenReady()`; the production build pipeline must verify it is unset (asserted by `pnpm build`). No contextBridge change is needed.

### D6. `pnpm debug:doctor` is the **mandatory first step** of every harness invocation

It checks: ports 7880/7881/3010/5173 free or owned by our containers, Docker daemon up, `enjoy-agent-livekit-1` running with `node_ip: 127.0.0.1`, agent worker registered (`livekit:worker.registered` event present in last 60 s), Supabase reachable, GPU visible (`nvidia-smi`), and required env files present. Output is NDJSON `{ event: "doctor.check", name, ok, hint }` lines.

**Alternative considered**: Bake checks into `debug:e2e` itself.
**Rejected because**: The agent benefits from a separate, fast pre-flight: when `e2e` fails the agent first re-runs `doctor` and `grep '"ok":false'` to triage infrastructure-vs-code.

### D7. `docs/debug/cookbook.md` entries are **machine-readable**

Each entry has YAML frontmatter:

```yaml
---
id: bundle-pt111-collision
symptom_log: '{"event":"renderer.console.error","payload":{"text":"BUNDLE group contains a codec collision"}}'
symptom_jq: '.event=="renderer.console.error" and (.payload.text|contains("BUNDLE"))'
sources: [renderer.ndjson]
likely_cause: livekit-client emits Opus+RED on PT 111; Electron Chromium SDP rejects.
fix_pattern: 'In Room options, set publishDefaults.red = false.'
verified_in_run: <runId>
---
```

The agent's loop becomes: `jq` over each source NDJSON; for any matched symptom, read the `likely_cause` and `fix_pattern`, apply the fix, re-run `debug:e2e`. New entries are appended automatically by the harness when a previously-unseen error pattern recurs ≥2 times across runs.

**Alternative considered**: Free-form markdown the agent has to summarise.
**Rejected because**: Defeats the mechanical-loop goal; turns every failure back into an open-ended search.

### D8. The harness is shipped as a workspace-local toolchain, not a published npm package

Code lives under `scripts/debug/` (Node ESM, TS via `tsx`), `apps/desktop-app/electron/debug/`, `apps/desktop-app/src/e2e/debug/`. Turborepo task `debug:e2e` depends on `^build` only for `services/api-gateway` and `services/agent` (so production builds still happen) but reuses Vite dev for the renderer (faster iteration). No package boundary because every consumer is in this monorepo.

**Alternative considered**: Extract to `packages/debug-harness`.
**Rejected because**: Premature abstraction; the harness intentionally couples to repo-specific paths (`infra/livekit/livekit.yaml`, `services/agent/`). The blog post in `blogs/ai-coding-agent-debug-system/` documents the **pattern** for extraction once it stabilises.

## Risks / Trade-offs

- **[Risk] Chromium fake-audio-capture only accepts WAV**, not the
  raw PCM that LiveKit eventually muxes into Opus → the WAV must be
  16 kHz mono PCM_S16LE, not MP3. **Mitigation**: ship the fixture
  WAV with `ffprobe`-verified format and a `pretest` script that
  re-encodes if the source changes.
- **[Risk] Playwright `_electron` API is experimental** and may
  break on Electron 34+. **Mitigation**: pin Playwright + Electron
  versions; the cookbook has a stub entry for "playwright._electron
  fails to launch" that points to the Spectron-style fallback.
- **[Risk] NDJSON files grow unbounded** during long debugging
  sessions. **Mitigation**: each run gets its own directory; a
  `pnpm debug:clean` removes runs older than 7 days. `.debug/`
  is `.gitignore`d.
- **[Risk] The renderer console patch could swallow real errors**
  if the IPC bridge throws. **Mitigation**: the patch wraps the
  original console method in a try/catch and *always* still calls
  the original first, so DevTools (when opened) sees everything.
- **[Risk] Forwarding renderer console blindly leaks secrets**
  (auth tokens) into log files. **Mitigation**: a deny-list scrub
  step in the main-process sink redacts strings matching JWT
  (`eyJ[A-Za-z0-9_-]{20,}`), Supabase anon-key shape, and any value
  for keys named `token|password|secret|apiKey`.
- **[Trade-off]** We accept ~5 % renderer perf overhead in dev mode
  from console wrapping; it is zero in production builds.
- **[Trade-off]** The harness boots full services (not mocks).
  This makes runs slow (~30 s) but catches integration bugs that
  mocks would hide — exactly the class of bug we keep losing time on.

## Migration Plan

1. **Phase A — Infrastructure (no behaviour change)**: add `.debug/`
   to `.gitignore`, add `scripts/debug/` skeleton, add `pnpm debug:doctor`.
   Verify `doctor` passes on the current dev machine before touching
   any production code path. Rollback: delete `scripts/debug/` and
   `pnpm` script entries.
2. **Phase B — Log pipeline**: introduce the NDJSON sink + Pino
   transport in api-gateway and agent worker; add the renderer→main
   log bridge behind `DEBUG_RUN_ID != null`. Ship behind the flag so
   absence of `DEBUG_RUN_ID` is a no-op for normal `pnpm dev`.
   Rollback: revert the two service files and the preload addition;
   `electronAPI.debugLog` becomes orphaned but harmless.
3. **Phase C — E2E harness**: add Playwright config, fixture WAV,
   one `voice-chat-happy-path.spec.ts`, and the run-orchestrator
   script. Rollback: delete the spec + config; the rest of the
   pipeline still functions for ad-hoc `pnpm debug:repro` runs.
4. **Phase D — Cookbook + documentation**: seed the cookbook with the
   four bugs we just hit (BUNDLE PT=111, missing mic permission, ICE
   pair flap, missing VAD prewarm), publish the blog draft. Rollback:
   delete the docs (they are documentation only).
5. **Phase E — Apply harness to the live PT=111 / mic-permission
   bug**: run `pnpm debug:e2e`, confirm pass, commit fixes, append any
   new cookbook entries derived from the run. This is the validation
   step that proves Phase A–D are correct.

Each phase ends with a conventional commit; if any phase regresses
`pnpm test` or `pnpm typecheck`, revert that single commit — earlier
phases remain functional on their own.

## Open Questions

- Should the harness publish a small HTML report (rendered NDJSON
  timeline) for human review, or is the NDJSON+jq surface enough?
  *Initial answer*: NDJSON only; defer HTML to a later change.
- Should the cookbook auto-grow from harness runs, or require a human
  PR step to add entries? *Initial answer*: auto-append on ≥2
  occurrences, keep a `verified: false` flag until a human flips it.
- Where does Supabase logging fit (it is hosted, not in our process
  tree)? *Initial answer*: out of scope for this change; the
  cookbook covers Supabase failures via API-gateway response codes.
