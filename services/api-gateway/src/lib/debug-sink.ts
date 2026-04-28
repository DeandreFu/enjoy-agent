/**
 * services/api-gateway/src/lib/debug-sink.ts
 *
 * Conditional NDJSON debug sink — fan-out from Pino to
 * `.debug/logs/<DEBUG_RUN_ID>/api-gateway.ndjson`. No-op when
 * `process.env.DEBUG_RUN_ID` is unset OR `process.env.NODE_ENV ===
 * "production"`.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Unified NDJSON log substrate".
 */

import fs from "node:fs";
import path from "node:path";

export type DebugSink = {
  write(level: "debug" | "info" | "warn" | "error", event: string, payload?: unknown): void;
  close(): void;
} | null;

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

function findRepoRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i += 1) {
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

export function createDebugSink(): DebugSink {
  const runId = process.env["DEBUG_RUN_ID"];
  if (!runId) return null;
  if (process.env["NODE_ENV"] === "production") return null;
  const root = findRepoRoot();
  const dir = path.join(root, ".debug", "logs", runId);
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, "api-gateway.ndjson");
  const stream = fs.createWriteStream(filePath, { flags: "a" });
  return {
    write(level, event, payload): void {
      const line = {
        ts: new Date().toISOString(),
        level,
        source: "api-gateway",
        runId,
        event,
        ...(payload === undefined ? {} : { payload: redact(payload) }),
      };
      stream.write(`${JSON.stringify(line)}\n`);
    },
    close(): void {
      stream.end();
    },
  };
}
