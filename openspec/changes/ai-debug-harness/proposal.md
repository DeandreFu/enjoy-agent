## Why

Interactive debugging of this stack (Electron renderer + Electron main +
LiveKit SFU + agent worker + api-gateway + Supabase) burns developer time:
each iteration requires a human to launch Electron, click through auth,
grant OS-level mic permission, watch a Chromium console, and correlate
logs from six processes. Recent BUNDLE codec / mic-permission bugs cost
multiple full sessions because the AI coding agent could not (a) reproduce
the failure on its own, (b) see the renderer console, or (c) confirm a fix
without the developer.

We need a debug engineering environment that lets the AI coding agent
drive end-to-end reproduction, capture every relevant signal in one
place, and verify fixes autonomously — so the developer only validates
the final result.

## What Changes

- Add a unified, machine-readable log pipeline: every process (Electron
  main, Electron renderer/Chromium console, agent worker, api-gateway,
  LiveKit server, browser-side WebRTC stats) emits NDJSON to
  `.debug/logs/<run-id>/<source>.ndjson` with a shared schema (timestamp,
  level, source, event, payload, runId, correlationId).
- Add an autonomous E2E harness (`pnpm debug:e2e`) that boots the full
  stack (docker compose + agent + api-gateway + Electron in headless
  Playwright with `--use-fake-ui-for-media-stream` + a synthetic WAV mic
  feed), executes a scripted voice-chat scenario, and writes a single
  `.debug/runs/<run-id>/report.json` summarising pass/fail per step with
  pointers into the per-source NDJSON.
- Add a `pnpm debug:doctor` command that runs preflight checks (ports,
  containers, models loaded, GPU available, env vars present) and emits
  the same NDJSON schema so the AI agent can `grep` for the first
  failing precondition before running anything else.
- Add a symptom-to-cause cookbook (`docs/debug/cookbook.md`) the AI
  agent consults when a step fails — entries link directly to the log
  selectors that confirm the diagnosis.
- Add an Electron permission + media test seam: a `DEBUG_FAKE_MEDIA=1`
  env var flips main.ts to grant `media` permission unconditionally and
  flips the renderer to use `getUserMedia` with a deterministic synthetic
  source, so the harness never depends on a real microphone or OS prompt.
- Document the entire system in `blogs/ai-coding-agent-debug-system/`
  as a transferable engineering pattern (target audience: any AI-driven
  monorepo with mixed Electron/web/native + WebRTC/LLM backends), and
  treat that document as **living** — every blocker hit while applying
  the harness to VoiceAgent is recorded back into it as a case study.
- **BREAKING**: nothing user-facing breaks; debug harness is dev-only,
  gated by `NODE_ENV !== "production"` and the `.debug/` artifact tree
  is `.gitignore`d.

## Capabilities

### New Capabilities

- `ai-debug-observability`: A unified NDJSON log pipeline + correlation
  ID propagation across Electron main/renderer, Node services, the
  agent worker, and the LiveKit server, plus an in-process IPC tracer
  and a renderer→main log bridge so a single `grep` over `.debug/logs/`
  reconstructs any session.
- `ai-debug-e2e-harness`: A scripted, headless Playwright + Electron
  driver with deterministic fake-media injection, full-stack lifecycle
  scripts (`up`, `seed`, `run`, `collect`, `down`), and a JSON pass/fail
  report that is the AI coding agent's primary verification artifact.
- `ai-debug-runbook`: A turnkey `pnpm debug:*` command surface (`doctor`,
  `e2e`, `repro`, `bisect`) backed by a symptom-to-cause cookbook that
  is mechanically linked to log selectors so the AI agent can move from
  "test failed" to "this fix" without human guidance.

### Modified Capabilities

<!-- None. The existing voice-session-ui, dashboard-ui, auth-flow specs
     do not change behavior; the harness is additive infrastructure. -->

## Impact

- **New files**: `scripts/debug/*.ts`, `apps/desktop-app/electron/debug/*`,
  `apps/desktop-app/playwright.debug.config.ts`,
  `apps/desktop-app/src/e2e/debug/*.spec.ts`, `docs/debug/cookbook.md`,
  `blogs/ai-coding-agent-debug-system/*`.
- **Modified**: `apps/desktop-app/electron/main.ts` (debug-mode permission
  - log bridge), `apps/desktop-app/src/main.tsx` (renderer console →
    bridge), `services/agent/src/index.ts` (NDJSON sink), `services/api-gateway/src/server.ts`
    (NDJSON sink), root `package.json` (debug scripts), root `turbo.json`
    (`debug:*` task pipeline), `.gitignore` (`.debug/`).
- **Dependencies added (dev only)**: `playwright`, `@playwright/test` (if
  not already pinned in desktop-app), `pino` for NDJSON in Node services
  (already used by Fastify), no new runtime deps.
- **Out of scope**: production observability (Sentry/OTel), CI
  integration of the harness (follow-up change), Windows/macOS Electron
  packaging quirks (Linux-first), mobile app debugging (future change
  reusing the same NDJSON schema).
