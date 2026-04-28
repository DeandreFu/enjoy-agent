/**
 * scripts/debug/repro.ts — `pnpm debug:repro -- <scenario>`.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-runbook/spec.md
 *           §"Repro and bisect commands".
 */

import { spawnSync } from "node:child_process";
import { ulid } from "ulid";
import { findRepoRoot } from "./paths.js";

function main(): void {
  const scenario = process.argv[2];
  if (!scenario) {
    process.stderr.write("Usage: pnpm debug:repro -- <scenario>\n");
    process.exit(2);
  }
  const runId = ulid();
  const root = findRepoRoot();
  const res = spawnSync(
    "pnpm",
    [
      "--filter",
      "@voiceagent/desktop",
      "exec",
      "playwright",
      "test",
      "--config",
      "playwright.debug.config.ts",
      "-g",
      scenario,
    ],
    {
      cwd: root,
      env: {
        ...process.env,
        DEBUG_RUN_ID: runId,
        DEBUG_FAKE_MEDIA: "1",
        VITE_DEBUG_RUN_ID: runId,
      },
      stdio: "inherit",
    },
  );
  process.exit(res.status ?? 1);
}

main();
