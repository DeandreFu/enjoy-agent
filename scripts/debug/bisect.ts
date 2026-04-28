/**
 * scripts/debug/bisect.ts — `pnpm debug:bisect -- <commit-range>`.
 *
 * Wraps `git bisect run pnpm debug:e2e`. The first failing commit's SHA
 * is printed on the final stdout line.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-runbook/spec.md
 *           §"Repro and bisect commands".
 */

import { spawnSync } from "node:child_process";
import { findRepoRoot } from "./paths.js";

function main(): void {
  const range = process.argv[2];
  if (!range) {
    process.stderr.write("Usage: pnpm debug:bisect -- <bad>..<good>\n");
    process.exit(2);
  }
  const root = findRepoRoot();
  const [bad, good] = range.split("..");
  if (!bad || !good) {
    process.stderr.write("Range must be <bad>..<good>\n");
    process.exit(2);
  }

  const start = spawnSync("git", ["bisect", "start", bad, good], {
    cwd: root,
    stdio: "inherit",
  });
  if (start.status !== 0) process.exit(start.status ?? 1);

  const run = spawnSync("git", ["bisect", "run", "pnpm", "debug:e2e"], {
    cwd: root,
    stdio: "inherit",
  });
  spawnSync("git", ["bisect", "reset"], { cwd: root, stdio: "inherit" });

  process.exit(run.status ?? 1);
}

main();
