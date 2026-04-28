/**
 * scripts/debug/ndjson-sink.ts
 *
 * Per-source NDJSON appender. Each producer (Electron main, agent worker,
 * api-gateway, doctor, harness orchestrator) calls `createSink` once with
 * its `source` label and the active `runId`; lines are written one per
 * call to `write()`.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Unified NDJSON log substrate".
 */

import fs from "node:fs";
import path from "node:path";
import type { LogLine, LogSource } from "./log-schema.js";
import { redact } from "./redact.js";

export type SinkOptions = {
  runId: string;
  source: LogSource;
  /** Repo root or arbitrary base; resolves to `<root>/logs/<runId>/<source>.ndjson`. */
  root?: string;
};

export type Sink = {
  filePath: string;
  write(line: LogLine): void;
  close(): Promise<void>;
};

export function createSink(opts: SinkOptions): Sink {
  const baseRoot = opts.root ?? path.join(process.cwd(), ".debug");
  const dir = path.join(baseRoot, "logs", opts.runId);
  const filePath = path.join(dir, `${opts.source}.ndjson`);

  let stream: fs.WriteStream | null = null;
  function open(): fs.WriteStream {
    if (stream) return stream;
    fs.mkdirSync(dir, { recursive: true });
    stream = fs.createWriteStream(filePath, { flags: "a" });
    return stream;
  }

  return {
    filePath,
    write(line: LogLine): void {
      const sanitised = redact(line) as LogLine;
      const s = open();
      s.write(`${JSON.stringify(sanitised)}\n`);
    },
    async close(): Promise<void> {
      if (!stream) return;
      const s = stream;
      stream = null;
      await new Promise<void>((resolve, reject) => {
        s.once("error", reject);
        s.end(() => resolve());
      });
    },
  };
}
