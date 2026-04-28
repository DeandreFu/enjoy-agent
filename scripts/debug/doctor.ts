/**
 * scripts/debug/doctor.ts
 *
 * Preflight checks for the AI debug harness. See spec
 * openspec/changes/ai-debug-harness/specs/ai-debug-runbook/spec.md
 * §"Doctor preflight command".
 *
 * Each check returns `{ name, ok, hint? }` and is emitted as one NDJSON
 * line shaped per `LogLineSchema` to both stdout and
 * `.debug/logs/<runId>/doctor.ndjson`.
 *
 * Exits 0 when every check passes; non-zero otherwise.
 */

import { ulid } from "ulid";
import { runChecks } from "./doctor-checks.js";
import { createSink } from "./ndjson-sink.js";
import { findRepoRoot } from "./paths.js";
import type { LogLine } from "./log-schema.js";
import {
  buildDoctorState,
  parseDoctorMode,
  writeDoctorState,
} from "./doctor-state.js";

async function main(): Promise<void> {
  const runId = process.env["DEBUG_RUN_ID"] ?? ulid();
  const mode = parseDoctorMode(process.argv.slice(2));
  const root = findRepoRoot();
  const sink = createSink({ runId, source: "doctor", root: `${root}/.debug` });

  const results = await runChecks(mode);
  let failed = 0;
  for (const r of results) {
    const line: LogLine = {
      ts: new Date().toISOString(),
      level: r.ok ? "info" : "error",
      source: "doctor",
      runId,
      event: "doctor.check",
      payload: r,
    };
    sink.write(line);
    process.stdout.write(`${JSON.stringify(line)}\n`);
    if (!r.ok) failed += 1;
  }

  const summary: LogLine = {
    ts: new Date().toISOString(),
    level: failed === 0 ? "info" : "error",
    source: "doctor",
    runId,
    event: "doctor.summary",
    payload: {
      mode,
      passed: results.length - failed,
      failed,
      total: results.length,
    },
  };
  sink.write(summary);
  process.stdout.write(`${JSON.stringify(summary)}\n`);

  if (failed === 0) {
    writeDoctorState(root, buildDoctorState(root, mode, results));
  }

  await sink.close();
  process.exit(failed === 0 ? 0 : 1);
}

void main();
