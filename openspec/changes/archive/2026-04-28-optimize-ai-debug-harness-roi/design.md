## Context

The archived AI debug harness already provides doctor preflight, Playwright Electron E2E, NDJSON logs, report generation, and cookbook matching. The recent desktop voice debugging cycle showed that this foundation works, but also exposed repeated overhead and blind spots: full doctor output is too blunt for every iteration, Fish Speech and Whisper logs are not first-class NDJSON sources, the report does not quantify ROI, and the E2E harness does not cover desktop tool output that becomes unsafe for speech.

The design keeps the harness local-dev focused and preserves the existing command family. It optimizes the loop used by AI coding agents without introducing new infrastructure or changing production runtime behavior.

## Goals / Non-Goals

**Goals:**

- Reduce repeated debug overhead with freshness-aware doctor state and tiered preflight commands.
- Capture model service evidence in the same NDJSON substrate as Electron, agent, gateway, and LiveKit.
- Add ROI metrics to reports so future evaluations can compare diagnostic cost and value using real run data.
- Add a named repro for desktop file-list voice behavior, including the TTS-stall class found during manual validation.
- Keep the skill instructions aligned with the optimized workflow.

**Non-Goals:**

- Replace manual audible validation for final desktop voice acceptance.
- Add cloud telemetry, remote log upload, or production diagnostics.
- Change LiveKit room contracts, Supabase auth, Electron security posture, or model service API contracts.
- Implement new major dependencies or bump pinned core package versions.

## Decisions

### Decision: Store doctor freshness in `.debug/state/doctor-latest.json`

The doctor command will write a small local state file containing timestamp, mode, command version, relevant input hashes, and check results. Later debug commands can reuse that state only when it is recent and the inputs that affect preflight have not changed.

Alternative considered: infer freshness from the latest `.debug/logs/<runId>/doctor.ndjson`. That keeps one fewer file, but it requires scanning historical run directories and does not clearly separate reusable preflight state from per-run evidence.

### Decision: Add tiered doctor modes instead of weakening `debug:doctor`

The existing `pnpm debug:doctor` remains the full preflight. New quick and voice-path modes can be used by `debug:e2e`, `debug:repro`, or the skill when recent full evidence is available.

Alternative considered: make `debug:doctor` automatically skip checks by default. That would be surprising for humans and could hide cold-start misconfiguration. Explicit modes keep behavior legible.

### Decision: Treat Fish Speech and Whisper as first-class NDJSON sources

The log schema will accept `fish-speech-api` and `whisper-api`, and the harness will collect their Docker logs into source-specific files when `DEBUG_RUN_ID` is active. This keeps the existing per-source file model and avoids mixing model-service evidence into generic Docker logs.

Alternative considered: keep reading model logs ad hoc with `docker compose logs`. That worked during the latest investigation, but it prevented `report.json`, cookbook matching, and ROI metrics from seeing the decisive TTS signal automatically.

### Decision: Add ROI fields to `report.json` rather than a separate report format

Run reports will include timings, first failing source, unmatched error count, cookbook match count, and iteration metadata where available. This keeps AI-agent consumption in one file.

Alternative considered: add a new `.debug/runs/<runId>/roi.json`. A separate file would avoid expanding the current schema, but it would force agents to read two files for every diagnosis and make historical comparisons less direct.

### Decision: Repro the desktop file-list voice path with a bounded fixture

The new scenario should exercise the desktop tool call and speech-ready summary using a deterministic fixture or mocked file listing inside the debug harness. It should not depend on the developer's real desktop contents for pass/fail stability.

Alternative considered: use the real `~/Desktop` directory in E2E. That better mirrors manual testing, but it makes CI/local outcomes depend on private filenames, count, and TTS-unfriendly content.

### Decision: Preserve Electron contextBridge boundaries

Any renderer-side evidence needed by the harness will continue to move through `window.electronAPI.debugLog` or LiveKit data events. The debug scenario must not import Node APIs, `electron`, or `ipcRenderer` in renderer code.

Alternative considered: allow a debug-only renderer file-system helper to seed desktop files. That would be convenient, but it violates the Electron security constraint and risks hiding production bridge bugs.

## Risks / Trade-offs

- Freshness cache becomes stale or over-trusted -> include input hashes and invalidate on harness, env, compose, LiveKit config, and relevant package script changes.
- Tiered doctor hides an environment problem -> default cold-start behavior remains full doctor, and reports must record whether checks were fresh, skipped, or run.
- Model service logs contain noisy implementation details -> redact through the same sink pipeline and keep source-specific scan rules/cookbook entries.
- ROI metrics become inaccurate if commands are interrupted -> record best-effort timings with explicit missing/null fields rather than fabricating values.
- Scenario fixture diverges from real desktop behavior -> keep manual audible validation as acceptance for desktop voice changes and use the repro as regression coverage for the known failure class.

## Migration Plan

1. Add tests for doctor freshness state, mode selection, expanded log-source schema, and report ROI metrics.
2. Implement doctor mode/state support and keep `pnpm debug:doctor` equivalent to full mode.
3. Add Fish Speech and Whisper log collection to the debug orchestration and update docs/schema.
4. Add report ROI fields and cookbook matching coverage for TTS list-response stalls.
5. Add the desktop file-list voice repro scenario and wire it into `pnpm debug:repro`.
6. Update the `ai-debug-harness` skill to describe when cached/compact doctor output is acceptable.

Rollback strategy: leave existing `pnpm debug:doctor` and `pnpm debug:e2e` contracts intact. If a new mode or source collector is unstable, disable that path while retaining full doctor and the current happy-path E2E behavior.

## Open Questions

- What exact freshness window should the skill use by default: 10 minutes, 30 minutes, or same terminal session only?
- Should ROI iteration counts be inferred from repeated run IDs in one session, or set explicitly by the orchestrator?
- How much TTS audio evidence is enough for the desktop file-list scenario: first byte, nonzero duration, or an audible/manual-only checkpoint?
