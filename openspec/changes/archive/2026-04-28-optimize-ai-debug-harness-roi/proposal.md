## Why

The AI debug harness has proven useful during real desktop voice failures, but its current loop still spends too much repeated effort on full preflight and does not capture the Fish Speech, Whisper, and ROI signals that mattered in the latest bug. This change turns that experience into a cheaper, more scenario-aware debug workflow before the next voice subsystem integration.

## What Changes

- Add freshness-aware and tiered doctor behavior so agents can choose quick, voice-path, or full preflight based on recency and risk.
- Extend debug observability to include model service logs and structured ROI metrics in run reports.
- Add a desktop file-list voice repro scenario that exercises tool call, LLM summarization, TTS synthesis, and playback-facing evidence.
- Add cookbook coverage for TTS stalls caused by long or list-shaped spoken content.
- Update the `ai-debug-harness` skill wording to prefer cached/compact doctor output when recent preflight evidence is still valid.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ai-debug-runbook`: Add tiered, freshness-aware doctor behavior and cookbook coverage expectations for recurring TTS/list-response failures.
- `ai-debug-observability`: Add model-service NDJSON sources and ROI timing/iteration metrics to `report.json`.
- `ai-debug-e2e-harness`: Add a named desktop file-list voice repro scenario that validates tool-result speech shaping.

## Impact

- `scripts/debug/doctor*.ts`, `scripts/debug/run-e2e.ts`, `scripts/debug/repro.ts`, `scripts/debug/scan-errors.ts`, and related tests.
- `scripts/debug/log-schema.ts`, debug NDJSON documentation, and report schema documentation.
- `docs/debug/cookbook.md` and `blogs/ai-coding-agent-debug-system/*`.
- `.github/skills/ai-debug-harness/SKILL.md`.
- No dependency major-version changes are expected.
