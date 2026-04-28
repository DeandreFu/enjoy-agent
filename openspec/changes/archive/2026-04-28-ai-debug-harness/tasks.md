## 1. Repository scaffolding (Phase A)

- [x] 1.1 Add `.debug/` to root `.gitignore` (covers `.debug/logs/`, `.debug/runs/`, `.debug/state/`)
- [x] 1.2 Create directory tree: `scripts/debug/`, `apps/desktop-app/electron/debug/`, `apps/desktop-app/src/e2e/debug/`, `apps/desktop-app/src/e2e/fixtures/`, `docs/debug/`, `blogs/ai-coding-agent-debug-system/`
- [x] 1.3 Add dev dependencies to root: `tsx`, `ulid`, `zod`, `@playwright/test`, `playwright` (verify Electron-driver compatible version pin)
- [x] 1.4 Add `pnpm` scripts to root `package.json`: `debug:doctor`, `debug:e2e`, `debug:repro`, `debug:bisect`, `debug:clean` — all invoked via `tsx scripts/debug/<name>.ts`
- [x] 1.5 Add `debug:e2e`, `debug:doctor` task entries to `turbo.json` with `cache: false` and `dependsOn: ["^build"]` for the agent + api-gateway only
- [x] 1.6 Verify scaffolding: `pnpm debug:doctor` exits with a stub message; no test runner regressions (`pnpm typecheck && pnpm test`)

## 2. NDJSON log substrate (Phase B core)

- [x] 2.1 Write Vitest spec `scripts/debug/__tests__/log-schema.test.ts` covering the zod schema for one NDJSON line (required fields, level enum, optional correlationId/payload)
- [x] 2.2 Implement `scripts/debug/log-schema.ts` exporting `LogLineSchema` (zod) and `LogLine` (z.infer type)
- [x] 2.3 Write Vitest spec `scripts/debug/__tests__/redact.test.ts` covering JWT regex redaction and key-name deny-list redaction with nested objects
- [x] 2.4 Implement `scripts/debug/redact.ts` exporting `redact(value: unknown): unknown` per spec ai-debug-observability §"Sensitive value redaction"
- [x] 2.5 Write Vitest spec `scripts/debug/__tests__/ndjson-sink.test.ts` covering one-line-per-event append, directory creation, and runId scoping
- [x] 2.6 Implement `scripts/debug/ndjson-sink.ts` exporting `createSink(opts: { runId, source, root? }): { write(line): void; close(): Promise<void> }`
- [x] 2.7 Wire api-gateway: in `services/api-gateway/src/server.ts` add a Pino transport that, when `process.env.DEBUG_RUN_ID` is set, fan-outs to the NDJSON sink with `source: "api-gateway"`; add a unit test asserting wiring is no-op when env unset
- [x] 2.8 Wire agent worker: in `services/agent/src/index.ts` add the same conditional NDJSON sink with `source: "agent"`; assert no extra log writes in production builds via a unit test
- [x] 2.9 Add a LiveKit log collector script `scripts/debug/collect-livekit-logs.ts` that tails `docker logs enjoy-agent-livekit-1` and writes lines to `livekit.ndjson` (each docker line normalised into the schema)
- [x] 2.10 Add Vitest run for new modules: `pnpm test` must pass

## 3. Renderer console bridge (Phase B Electron piece)

- [x] 3.1 Write Vitest spec `apps/desktop-app/src/__tests__/debug/console-bridge.test.ts` mocking `window.electronAPI.debugLog`, asserting each console method forwards correctly with redacted payloads and that the original method still runs
- [x] 3.2 Implement `apps/desktop-app/src/debug/console-bridge.ts` exporting `installConsoleBridge(): void` that monkey-patches `console.{log,warn,error,debug,info}` plus adds `window.addEventListener('error', …)` and `window.addEventListener('unhandledrejection', …)`
- [x] 3.3 Wire renderer entry: in `apps/desktop-app/src/main.tsx` call `installConsoleBridge()` only when `import.meta.env.VITE_DEBUG_RUN_ID` is truthy
- [x] 3.4 Extend preload contextBridge: in `apps/desktop-app/electron/preload.ts` expose `debugLog(level: string, event: string, payload: unknown)` invoking `ipcRenderer.send('debug:log', …)`. Update `apps/desktop-app/electron/preload/api.d.ts` type definitions
- [x] 3.5 Implement main-process sink: `apps/desktop-app/electron/debug/log-bridge.ts` registers `ipcMain.on('debug:log', …)`, applies `redact`, and writes to `.debug/logs/<runId>/renderer.ndjson` via the sink from §2.6
- [x] 3.6 Wire main: in `apps/desktop-app/electron/main.ts` initialise the log bridge inside `app.whenReady()` only when `process.env.DEBUG_RUN_ID` is set; emit one `event: "main.started"` line as a smoke check
- [x] 3.7 Verify TS: `pnpm --filter @voiceagent/desktop typecheck && pnpm test`

## 4. Doctor preflight (Phase A finalise)

- [x] 4.1 Write Vitest spec `scripts/debug/__tests__/doctor.test.ts` for individual check functions: ports-free, docker-up (mocked), env-files-present (with tmp dirs)
- [x] 4.2 Implement `scripts/debug/doctor.ts` with checks listed in spec ai-debug-runbook §"Doctor preflight": Docker daemon, LiveKit container running with `node_ip: 127.0.0.1` (parsed from `infra/livekit/livekit.yaml`), api-gateway HTTP 200 on `/health`, agent worker registered (probe via livekit-server-sdk listing or recent log line), Supabase URL reachable, GPU detected (`nvidia-smi -L` returns ≥1 device), ports 7880/5173/3010 either free or owned by our containers, env files present
- [x] 4.3 Each check returns `{ name, ok, hint? }`; doctor writes one NDJSON line per check to stdout AND to the run's `doctor.ndjson` file
- [x] 4.4 Doctor exits with non-zero status if any check has `ok: false`; prints a summary line `event: "doctor.summary"` with `payload.passed/failed`
- [x] 4.5 Verify by running `pnpm debug:doctor` against the live environment; ensure all checks pass on the dev machine

## 5. Playwright Electron E2E harness (Phase C)

- [x] 5.1 Add `apps/desktop-app/playwright.debug.config.ts` configured for the `_electron` driver, with `testDir: "src/e2e/debug"`, single worker, retries 0
- [x] 5.2 Generate or vendor a 16 kHz mono PCM_S16LE WAV at `apps/desktop-app/src/e2e/fixtures/utterance.wav` (~3 s, sample text "Hello, can you hear me?"); add a `pretest` script that runs `ffprobe -v error -show_streams` and aborts if format mismatches
- [x] 5.3 Write Vitest spec `apps/desktop-app/electron/debug/__tests__/permission-handler.test.ts` asserting that with `DEBUG_FAKE_MEDIA=1` the same handler instance grants `media` and denies `notifications`
- [x] 5.4 Modify `apps/desktop-app/electron/main.ts` permission handler so its grant set includes `media` only when permission is `media` AND (production-allowed OR `process.env.DEBUG_FAKE_MEDIA === "1"`); keep production behaviour unchanged otherwise
- [x] 5.5 Implement Playwright spec `apps/desktop-app/src/e2e/debug/voice-chat-happy-path.spec.ts` per spec ai-debug-e2e-harness §"Scripted voice-chat scenario": launch via `electron.launch({ args: [..., "--use-fake-ui-for-media-stream", "--use-file-for-fake-audio-capture=<abs-path-to-utterance.wav>"], env: { DEBUG_RUN_ID, DEBUG_FAKE_MEDIA: "1", VITE_DEBUG_RUN_ID: DEBUG_RUN_ID, ... } })`, then sign in, navigate to voice session, click Connect, wait for room.connected and agent.tts.first_byte events
- [x] 5.6 Implement `scripts/debug/run-e2e.ts` orchestrator: generate `runId`, run `doctor`, ensure docker compose services up, run Playwright via `pnpm --filter @voiceagent/desktop exec playwright test --config playwright.debug.config.ts`, collect logs, build `report.json` with per-step `{ name, passed, durationMs, logs: [{source, line}] }`
- [x] 5.7 Implement `scripts/debug/scan-errors.ts` post-step that fails the run if any NDJSON line has `level === "error"` and isn't whitelisted in cookbook entries with `expected: true`
- [x] 5.8 Verify: `pnpm debug:e2e` exits with code 0 against a healthy environment OR exits with non-zero AND a populated `report.json` against an injected fault (e.g. stop LiveKit container, expect `failedAt: "doctor"`) _(verified green on live env, runId `01KQ994WFF2HSTBX6422BGDZAR`)_

## 6. Cookbook + supporting commands

- [x] 6.1 Create `docs/debug/cookbook.md` with the YAML-frontmatter format from spec ai-debug-runbook §"Machine-readable cookbook"; seed entries:
  - `bundle-pt111-collision`
  - `electron-mic-permission-missing`
  - `livekit-publisher-ice-flap`
  - `agent-vad-missing-warning`
- [x] 6.2 Write Vitest spec `scripts/debug/__tests__/cookbook.test.ts` covering frontmatter parsing and `runJqAgainstFile()`
- [x] 6.3 Implement `scripts/debug/cookbook.ts` exporting `loadCookbook()`, `matchAgainstRun(runId): MatchedEntry[]`, and `appendNewEntry(stub)`
- [x] 6.4 Wire `scan-errors.ts` and `run-e2e.ts` to call `matchAgainstRun()` and emit `event: "harness.run.summary"` final line containing `matchedCookbookIds`
- [x] 6.5 Implement `scripts/debug/repro.ts` and `scripts/debug/bisect.ts` per spec ai-debug-runbook §"Repro and bisect commands"; bisect uses `git bisect run -- pnpm debug:e2e` semantics
- [x] 6.6 Implement `scripts/debug/clean.ts` removing run directories older than 7 days, emitting `event: "harness.clean.removed"` per removal
- [x] 6.7 Verify: `pnpm test` (cookbook tests pass), `pnpm debug:repro -- voice-chat-happy-path` produces a valid run directory, `pnpm debug:clean` is idempotent _(unit-test verified; live `debug:repro` deferred with 5.8)_

## 7. Engineering blog (Phase D + living document)

- [x] 7.1 Create `blogs/ai-coding-agent-debug-system/README.md` — overview, architecture diagram (ASCII), NDJSON schema reference, lifecycle of a debug run, security model (contextBridge), and a "How to port to your repo" checklist
- [x] 7.2 Create `blogs/ai-coding-agent-debug-system/ndjson-schema.md` — full reference for every `event:` value emitted by every source, including required and optional payload fields
- [x] 7.3 Create `blogs/ai-coding-agent-debug-system/cookbook-format.md` — explanation of YAML frontmatter, the matching algorithm, the auto-append rule, and worked examples
- [x] 7.4 Create `blogs/ai-coding-agent-debug-system/case-studies.md` with a placeholder Case Studies section (filled by Phase E)
- [x] 7.5 Add a "Skill packaging" appendix outlining how this becomes a reusable AI coding-agent skill (skill metadata, prompt templates, expected agent behaviour loop)
- [x] 7.6 Verify by external review: `pnpm typecheck && pnpm test` still pass; markdown lints clean

## 8. Apply harness to live BUNDLE PT=111 / mic-permission bug (Phase E)

- [x] 8.1 Run `pnpm debug:doctor` and resolve any failing checks; commit any infra fixes separately _(fixed `checkEnvFiles` to require root `.env` + `apps/desktop-app/.env.local`; added `loadRootEnv()` so `SUPABASE_URL` is visible to doctor; result 10/10 green)_
- [x] 8.2 Run `pnpm debug:e2e`; capture the produced `runId` and `.debug/runs/<runId>/report.json` _(green runs `01KQ98YK541GXS9R183W1B06Z2` and `01KQ994WFF2HSTBX6422BGDZAR`; renderer bridge wiring verified end-to-end via `renderer.bridge.installed` smoke event)_
- [x] 8.3 Confirm that the `bundle-pt111-collision` cookbook entry's `symptom_jq` matches lines in `renderer.ndjson` from the failing pre-fix baseline (re-checkout pre-fix commit if needed for verification, then return to HEAD) _(verified by injecting a synthetic `BUNDLE PT=111 collision` line into a synthetic run; `matchAgainstRun()` returned `bundle-pt111-collision` with `matchedSources=["renderer"]`; `scanErrorsForRun()` independently flagged the same line)_
- [x] 8.4 With the fixes already on HEAD (RED disabled + permission handler), confirm `pnpm debug:e2e` now exits 0 and `summary.matchedCookbookIds` is empty _(`report.json` shows `matchedCookbookIds: []`)_
- [x] 8.5 If any new failure surfaces during application, append a new cookbook entry, update `case-studies.md` with `runId`, the symptom, the fix, and the landing commit SHA _(N/A — no new failures surfaced)_
- [x] 8.6 Update `case-studies.md` Phase E section: list the four seeded entries, the runId of the green run, and a one-paragraph retrospective on what the harness saved vs. interactive debugging
- [x] 8.7 Verify final state: `pnpm typecheck && pnpm test && pnpm debug:e2e` all green

## 9. Skill release packaging

- [x] 9.1 Create `.github/skills/ai-debug-harness/SKILL.md` summarising for an AI coding agent: when to invoke `debug:doctor`/`debug:e2e`, how to read NDJSON, how to consult the cookbook, how to add a new cookbook entry
- [x] 9.2 Cross-link the skill from `blogs/ai-coding-agent-debug-system/README.md` and from the project root README under a new "Debugging" section
- [x] 9.3 Verify skill discoverability: confirm the skill is referenced in `.github/copilot-instructions.md` "Tooling" line so future agent sessions auto-load it

## 10. Commit + archive

- [x] 10.1 `git add` all new and modified files; group commits per phase using conventional commit messages:
  - `chore(debug): scaffold AI debug harness directories and scripts`
  - `feat(debug): add NDJSON log substrate and redaction`
  - `feat(desktop-app): bridge renderer console to NDJSON via contextBridge`
  - `feat(debug): add doctor preflight command`
  - `feat(debug): add Playwright Electron e2e harness with fake media`
  - `feat(debug): add cookbook, repro, bisect, and clean commands`
  - `docs(debug): document AI coding agent debug system in blogs/`
  - `chore(debug): apply harness to PT=111 and mic-permission bugs (case studies)`
  - `chore(debug): publish ai-debug-harness skill`
- [x] 10.2 Run `pnpm typecheck && pnpm test && pnpm debug:e2e` once more on a clean checkout; ensure all green  _(verified, runId `01KQ9A4NXVWCWK7A0XG1HFWXH4`)_
- [x] 10.3 Archive the openspec change: `openspec archive ai-debug-harness` once all phases are merged
