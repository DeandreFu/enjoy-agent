/**
 * apps/desktop-app/electron/debug/log-bridge.ts
 *
 * Receives `debug:log` IPC messages from the renderer (forwarded by the
 * `installConsoleBridge` patch) and appends redacted NDJSON lines to
 * `.debug/logs/<DEBUG_RUN_ID>/renderer.ndjson`.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Renderer console bridge over contextBridge".
 */

import fs from "node:fs";
import path from "node:path";
import { ipcMain } from "electron";

const JWT_RE = /eyJ[A-Za-z0-9_-]{20,}(?:\.[A-Za-z0-9_-]+){0,2}/g;
const DENY_KEY_RE = /^(token|password|secret|apiKey|anonKey)$/i;

function redact(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return value.replace(JWT_RE, "[REDACTED:JWT]");
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => redact(v));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = DENY_KEY_RE.test(k) ? "[REDACTED]" : redact(v);
  }
  return out;
}

function findRepoRoot(startDir: string): string {
  let dir = startDir;
  for (let i = 0; i < 8; i += 1) {
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return startDir;
}

type LogLevel = "debug" | "info" | "warn" | "error";

function isLogLevel(value: string): value is LogLevel {
  return (
    value === "debug" || value === "info" || value === "warn" || value === "error"
  );
}

let started = false;
let stream: fs.WriteStream | null = null;

export function startLogBridge(appRoot: string): void {
  if (started) return;
  const runId = process.env["DEBUG_RUN_ID"];
  if (!runId) return;
  started = true;

  const repoRoot = findRepoRoot(appRoot);
  const dir = path.join(repoRoot, ".debug", "logs", runId);
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, "renderer.ndjson");
  stream = fs.createWriteStream(filePath, { flags: "a" });

  ipcMain.on(
    "debug:log",
    (_evt, levelRaw: unknown, event: unknown, payload: unknown) => {
      const level: LogLevel =
        typeof levelRaw === "string" && isLogLevel(levelRaw)
          ? levelRaw
          : "info";
      const line = {
        ts: new Date().toISOString(),
        level,
        source: "renderer",
        runId,
        event: typeof event === "string" ? event : "renderer.unknown",
        payload: redact(payload),
      };
      stream?.write(`${JSON.stringify(line)}\n`);
    },
  );

  // Smoke check.
  const startup = {
    ts: new Date().toISOString(),
    level: "info" as const,
    source: "main",
    runId,
    event: "main.started",
  };
  // Main has its own file so it doesn't pollute renderer.ndjson.
  const mainFile = path.join(dir, "main.ndjson");
  fs.appendFileSync(mainFile, `${JSON.stringify(startup)}\n`);
}

export function stopLogBridge(): void {
  if (!started) return;
  started = false;
  stream?.end();
  stream = null;
}
