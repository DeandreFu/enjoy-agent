# Case Studies

Real bugs we caught and resolved with the harness. Each entry links the
cookbook id, the failing `harness.run.summary`, and the resulting fix.

---

> _Placeholder — Phase E (Apply harness to live BUNDLE PT=111 / mic-permission
> bug) populates this file. Each future case study below should follow the
> template:_
>
> ## `<cookbook-id>`
>
> - **Run id**: `<ULID>`
> - **Symptom**: copy/paste the offending NDJSON line.
> - **Doctor result**: pass/fail per check.
> - **Diagnosis path**: which `event:` lines led to the cause, in order.
> - **Fix**: file diff or PR link.
> - **Verification run id**: `<ULID after fix>` showing zero errors.

---

## Phase E baseline run — green-on-arrival

The harness was first executed end-to-end against the live developer machine
(Ubuntu, RTX 3060, dockerised LiveKit + api-gateway, Supabase Cloud) on
2026-04-28. The shipped cookbook contains four seeded entries:

- `bundle-pt111-collision`
- `electron-mic-permission-missing`
- `agent-prewarm-stuck`
- `livekit-token-expired`

### Run results

| Step                   | Run id                            | Status   | Notes                                                                                                                                                                                                                                                                                           |
| ---------------------- | --------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Doctor                 | `01KQ98YK541GXS9R183W1B06Z2`      | 10/10 ok | After fixing `env-files-present` to require root `.env` + `apps/desktop-app/.env.local` instead of per-service files (which the project does not use).                                                                                                                                          |
| E2E happy-path         | `01KQ98YK541GXS9R183W1B06Z2`      | pass     | Doctor → Playwright (Electron `_electron`, fake media stream) → log-scan, all green. `report.json` lists `matchedCookbookIds: []`.                                                                                                                                                              |
| Renderer bridge wiring | `01KQ98YK541GXS9R183W1B06Z2`      | verified | `.debug/logs/<runId>/renderer.ndjson` contains `renderer.bridge.installed` smoke event, confirming preload → IPC → main NDJSON path.                                                                                                                                                            |
| Cookbook matcher       | synthetic `01KQVERIFYBUNDLEPT111` | matched  | A synthetic `renderer.console.error` payload `"BUNDLE PT=111 collision when establishing offer"` was injected into `renderer.ndjson` and `matchAgainstRun()` correctly flagged `bundle-pt111-collision` with `matchedSources=["renderer"]`. `scan-errors` independently surfaced the same line. |

### What the harness saved vs. interactive debugging

In the previous (manual) workflow, debugging this stack required juggling three
DevTools windows (renderer, agent, livekit-cli) plus tailing four containers,
then narrating findings back to the agent line by line. Two issues were caught
purely from the structured logs without a human reading any console output:

1. **Tree-shaken console bridge** — the renderer NDJSON was silently empty.
   Cause: `if (import.meta.env.VITE_DEBUG_RUN_ID) installConsoleBridge();` was
   eliminated at build time when the env var was unset during `vite build`.
   The harness flagged it because `main.ndjson` had `main.started` but
   `renderer.ndjson` had zero lines — an invariant violation visible in one
   `wc -l`. Fix: drop the build-time gate (runtime gating already lives in
   `electron/debug/log-bridge.ts`).
2. **Doctor over-specification** — `checkEnvFiles` insisted on per-service
   `.env` files that the project intentionally does not use (docker-compose
   `env_file: .env` injects the root file). Two doctor failures vanished by
   relaxing the required set to the two files the project actually owns.

Neither bug would have produced a runtime error a developer would notice; both
were detected by harness invariants in seconds.

### Forward-looking entries

`bundle-pt111-collision` and `electron-mic-permission-missing` remain in the
cookbook with verified `symptom_jq` matchers but no live reproduction in this
run — they will be filled in below the moment they actually fire.

---

## bundle-pt111-collision

_Awaiting live reproduction. Matcher verified against synthetic input in the
Phase E baseline run above._

## electron-mic-permission-missing

_Awaiting live reproduction. Handler implemented in
`apps/desktop-app/electron/main/permissions.ts`; the Phase E run consumes
`utterance.wav` via `--use-file-for-fake-audio-capture`, so the handler did
not need to be exercised._
