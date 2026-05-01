import { spawn, type ChildProcess } from "node:child_process";
import readline from "node:readline";
import { createSink } from "./ndjson-sink.js";
import type { LogLine, LogLevel, LogSource } from "./log-schema.js";

export const MODEL_SERVICE_SOURCES = [
  "whisper-api",
  "fish-speech-api",
] as const;
export type ModelServiceSource = (typeof MODEL_SERVICE_SOURCES)[number];

export type CollectDockerLogsOptions = {
  runId: string;
  repoRoot: string;
  source: Extract<LogSource, "agent" | "livekit" | ModelServiceSource>;
  serviceName: string;
};

function inferLevel(raw: string): LogLevel {
  const lower = raw.toLowerCase();
  if (
    lower.includes("error") ||
    lower.includes("exception") ||
    lower.includes("traceback")
  ) {
    return "error";
  }
  if (lower.includes("warn")) return "warn";
  if (lower.includes("debug")) return "debug";
  return "info";
}

export function normaliseDockerLogLine(
  raw: string,
  runId: string,
  source: Extract<LogSource, "agent" | "livekit" | ModelServiceSource>,
): LogLine {
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    const rawLevel = String(
      obj["level"] ?? obj["severity"] ?? "info",
    ).toLowerCase();
    const level: LogLevel =
      rawLevel === "debug" || rawLevel === "warn" || rawLevel === "error"
        ? rawLevel
        : "info";
    return {
      ts: String(obj["ts"] ?? obj["time"] ?? new Date().toISOString()),
      level,
      source,
      runId,
      event: String(obj["event"] ?? obj["msg"] ?? `${source}.line`),
      payload: obj,
    };
  } catch {
    return {
      ts: new Date().toISOString(),
      level: inferLevel(raw),
      source,
      runId,
      event: `${source}.line`,
      payload: { text: raw },
    };
  }
}

export function collectDockerServiceLogs(
  options: CollectDockerLogsOptions,
): ChildProcess {
  const sink = createSink({
    runId: options.runId,
    source: options.source,
    root: `${options.repoRoot}/.debug`,
  });
  const proc = spawn(
    "docker",
    [
      "compose",
      "logs",
      "-f",
      "--no-log-prefix",
      "--tail",
      "0",
      options.serviceName,
    ],
    { cwd: options.repoRoot, stdio: ["ignore", "pipe", "pipe"] },
  );

  const write = (raw: string): void => {
    if (!raw.trim()) return;
    sink.write(normaliseDockerLogLine(raw, options.runId, options.source));
  };
  readline.createInterface({ input: proc.stdout }).on("line", write);
  readline.createInterface({ input: proc.stderr }).on("line", write);
  proc.once("close", () => {
    void sink.close();
  });
  return proc;
}

export function stopCollectors(processes: ChildProcess[]): void {
  for (const proc of processes) {
    if (!proc.killed) proc.kill("SIGTERM");
  }
}
