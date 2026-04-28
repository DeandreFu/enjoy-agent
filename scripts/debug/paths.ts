/**
 * scripts/debug/paths.ts
 *
 * Resolves filesystem locations for the AI debug harness. Centralised so
 * that all scripts, the renderer log bridge, and tests agree on where
 * `.debug/logs/<runId>/` and `.debug/runs/<runId>/` live.
 *
 * Strict — no `any`, all functions return explicit types.
 */

import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

/**
 * Repo root (the directory containing this monorepo's root `package.json`).
 * Walks up from the current file until a `pnpm-workspace.yaml` is found.
 */
export function findRepoRoot(startDir?: string): string {
  let dir = startDir ?? path.dirname(fileURLToPath(import.meta.url));
  // Walk up at most 8 levels.
  for (let i = 0; i < 8; i += 1) {
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  // Fallback: process cwd.
  return process.cwd();
}

export type RunPaths = {
  root: string;
  debugDir: string;
  logsDir: string;
  runDir: string;
  reportPath: string;
};

export function resolveRunPaths(runId: string, repoRoot?: string): RunPaths {
  const root = repoRoot ?? findRepoRoot();
  const debugDir = path.join(root, ".debug");
  const logsDir = path.join(debugDir, "logs", runId);
  const runDir = path.join(debugDir, "runs", runId);
  return {
    root,
    debugDir,
    logsDir,
    runDir,
    reportPath: path.join(runDir, "report.json"),
  };
}
