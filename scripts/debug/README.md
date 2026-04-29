# scripts/debug

AI coding-agent debug harness entry points. All commands are run as
`pnpm debug:<name>` from the repo root and dispatch to one TypeScript
file in this directory via `tsx`.

| Command                            | Script                     | Purpose                                                                                     |
| ---------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------- |
| `pnpm debug:doctor`                | `doctor.ts`                | Full preflight checks: docker, livekit, gpu, env files, ports.                              |
| `pnpm debug:e2e`                   | `run-e2e.ts`               | Full scripted Playwright + Electron voice-chat scenario.                                    |
| `pnpm debug:desktop-install-smoke` | `desktop-install-smoke.ts` | Installed `.deb` smoke: optional install, launch, CDP page check, current startup log scan. |
| `pnpm debug:repro`                 | `repro.ts`                 | Re-run a single named scenario and write a run report.                                      |
| `pnpm debug:bisect`                | `bisect.ts`                | `git bisect run` driver around `debug:e2e`.                                                 |
| `pnpm debug:clean`                 | `clean.ts`                 | Remove `.debug/runs/*` and `.debug/logs/*` older than 7 d.                                  |

`pnpm debug:doctor` remains full mode. Scripts may request `--mode quick` or
`--mode voice`, and successful runs update `.debug/state/doctor-latest.json`.
`debug:e2e` and `debug:repro` reuse that state only when it is fresh, covers
the requested mode, and the input hash still matches.

`pnpm debug:repro -- desktop-list-files-voice` runs a deterministic fixture
scenario that records desktop tool-call evidence, speech-shaped response
evidence, and Fish Speech first-output evidence without reading the developer's
real Desktop contents.

See `blogs/ai-coding-agent-debug-system/README.md` for the full design.
