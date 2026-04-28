## 1. Doctor Modes and Freshness

- [x] 1.1 Add tests for doctor freshness state writing, cache reuse, stale invalidation, and input-hash invalidation.
- [x] 1.2 Implement `.debug/state/doctor-latest.json` writing for successful doctor runs.
- [x] 1.3 Add `full`, `voice`, and `quick` doctor mode handling while preserving `pnpm debug:doctor` as full mode.
- [x] 1.4 Update `debug:e2e` and `debug:repro` to record whether doctor was run, reused, or stale.
- [x] 1.5 Verify doctor behavior with focused debug script tests.

## 2. Model-Service Observability and ROI Metrics

- [x] 2.1 Add tests for `whisper-api` and `fish-speech-api` as accepted NDJSON sources.
- [x] 2.2 Collect Whisper and Fish Speech service logs into `.debug/logs/<runId>/` source-specific NDJSON files.
- [x] 2.3 Add report ROI metrics for preflight duration, reproduction duration, scan duration, total duration, doctor mode/cache state, first failing source, unmatched error count, cookbook match count, and iteration metadata.
- [x] 2.4 Update debug schema docs and report documentation for new sources and ROI fields.
- [x] 2.5 Verify observability changes with focused debug script tests.

## 3. Desktop File-List Voice Repro and Cookbook

- [x] 3.1 Add a cookbook entry for TTS stalls caused by long, list-shaped, or digit-heavy spoken tool output.
- [x] 3.2 Add tests for cookbook matching against agent and Fish Speech TTS-stall evidence.
- [x] 3.3 Implement `debug:repro -- desktop-list-files-voice` using deterministic fixture file-list data.
- [x] 3.4 Ensure the repro records tool-call evidence, speech-shaped response evidence, and TTS first-output evidence in `report.json`.
- [x] 3.5 Verify the repro scenario locally or document why manual audible validation is still required.

## 4. Skill and Final Validation

- [x] 4.1 Update `.github/skills/ai-debug-harness/SKILL.md` with freshness-aware doctor guidance and compact-output expectations.
- [x] 4.2 Run `pnpm typecheck`.
- [x] 4.3 Run `TURBO_UI=false pnpm test`.
- [x] 4.4 Run relevant debug harness validation (`pnpm debug:doctor` and the new repro when implemented).
- [x] 4.5 Commit with conventional message `feat(debug): optimize ai debug harness roi`.
