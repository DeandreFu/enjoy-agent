/**
 * scripts/debug/collect-livekit-logs.ts
 *
 * Tails `docker logs -f enjoy-agent-livekit-1` and writes each line
 * normalised into the unified NDJSON schema to
 * `.debug/logs/<runId>/livekit.ndjson`.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Unified NDJSON log substrate".
 */

import { spawn } from "node:child_process";
import readline from "node:readline";
import { ulid } from "ulid";
import { createSink } from "./ndjson-sink.js";
import { findRepoRoot } from "./paths.js";
import type { LogLine, LogLevel } from "./log-schema.js";

function inferLevel(raw: string): LogLevel {
  const lower = raw.toLowerCase();
  if (lower.includes(" error") || lower.startsWith("error")) return "error";
  if (lower.includes(" warn") || lower.startsWith("warn")) return "warn";
  if (lower.includes(" debug")) return "debug";
  return "info";
}

function normaliseLine(raw: string, runId: string): LogLine {
  // Try to parse as JSON first (livekit-server emits JSON when configured).
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    const lvl = String(obj["level"] ?? "info").toLowerCase();
    const level: LogLevel =
      lvl === "debug" || lvl === "warn" || lvl === "error" ? lvl : "info";
    return {
      ts: String(obj["ts"] ?? new Date().toISOString()),
      level,
      source: "livekit",
      runId,
      event: String(obj["msg"] ?? obj["event"] ?? "livekit.line"),
      payload: obj,
    };
  } catch {
    return {
      ts: new Date().toISOString(),
      level: inferLevel(raw),
      source: "livekit",
      runId,
      event: "livekit.line",
      payload: { text: raw },
    };
  }
}

function main(): void {
  const runId = process.env["DEBUG_RUN_ID"] ?? ulid();
  const root = findRepoRoot();
  const sink = createSink({
    runId,
    source: "livekit",
    root: `${root}/.debug`,
  });

  const proc = spawn(
    "docker",
    ["logs", "-f", "--tail", "0", "enjoy-agent-livekit-1"],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  const rl = readline.createInterface({ input: proc.stdout });
  rl.on("line", (raw: string) => sink.write(normaliseLine(raw, runId)));
  const rlErr = readline.createInterface({ input: proc.stderr });
  rlErr.on("line", (raw: string) => sink.write(normaliseLine(raw, runId)));

  const close = async (): Promise<void> => {
    proc.kill("SIGTERM");
    await sink.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void close());
  process.on("SIGTERM", () => void close());
}

main();
