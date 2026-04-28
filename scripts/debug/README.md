# scripts/debug

AI coding-agent debug harness entry points. All commands are run as
`pnpm debug:<name>` from the repo root and dispatch to one TypeScript
file in this directory via `tsx`.

| Command             | Script       | Purpose                                                    |
| ------------------- | ------------ | ---------------------------------------------------------- |
| `pnpm debug:doctor` | `doctor.ts`  | Preflight checks: docker, livekit, gpu, env files, ports.  |
| `pnpm debug:e2e`    | `run-e2e.ts` | Full scripted Playwright + Electron voice-chat scenario.   |
| `pnpm debug:repro`  | `repro.ts`   | Re-run a single named scenario.                            |
| `pnpm debug:bisect` | `bisect.ts`  | `git bisect run` driver around `debug:e2e`.                |
| `pnpm debug:clean`  | `clean.ts`   | Remove `.debug/runs/*` and `.debug/logs/*` older than 7 d. |

See `blogs/ai-coding-agent-debug-system/README.md` for the full design.
