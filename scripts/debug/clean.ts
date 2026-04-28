/**
 * scripts/debug/clean.ts — removes `.debug/runs/*` and `.debug/logs/*` whose
 * mtime is older than 7 days. Idempotent.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Run cleanup utility".
 */

import fs from "node:fs";
import path from "node:path";
import { findRepoRoot } from "./paths.js";
import type { LogLine } from "./log-schema.js";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function pruneDir(dir: string, now: number): string[] {
  if (!fs.existsSync(dir)) return [];
  const removed: string[] = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    let stat;
    try {
      stat = fs.statSync(full);
    } catch {
      continue;
    }
    if (!stat.isDirectory()) continue;
    if (now - stat.mtimeMs > SEVEN_DAYS_MS) {
      fs.rmSync(full, { recursive: true, force: true });
      removed.push(full);
    }
  }
  return removed;
}

function emit(line: Omit<LogLine, "ts" | "source" | "runId">): void {
  const full: LogLine = {
    ts: new Date().toISOString(),
    source: "harness",
    runId: process.env["DEBUG_RUN_ID"] ?? "clean",
    ...line,
  };
  process.stdout.write(`${JSON.stringify(full)}\n`);
}

function main(): void {
  const root = findRepoRoot();
  const debugDir = path.join(root, ".debug");
  const now = Date.now();
  const removed = [
    ...pruneDir(path.join(debugDir, "logs"), now),
    ...pruneDir(path.join(debugDir, "runs"), now),
  ];
  for (const p of removed) {
    emit({
      level: "info",
      event: "harness.clean.removed",
      payload: { path: p },
    });
  }
  emit({
    level: "info",
    event: "harness.clean.summary",
    payload: { removedCount: removed.length },
  });
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("/clean.ts")
) {
  main();
}
