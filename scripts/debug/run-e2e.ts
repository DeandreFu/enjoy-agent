/**
 * scripts/debug/run-e2e.ts — orchestrator for `pnpm debug:e2e`.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-e2e-harness/spec.md
 *           §"Single-command end-to-end debug run".
 */

import { execSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ulid } from "ulid";
import { createSink } from "./ndjson-sink.js";
import { findRepoRoot, resolveRunPaths } from "./paths.js";
import { matchAgainstRun } from "./cookbook.js";
import { scanErrorsForRun } from "./scan-errors.js";
import type { LogLine } from "./log-schema.js";
import {
  ensureDoctorPreflight,
  type DoctorPreflightResult,
} from "./doctor-state.js";
import {
  collectDockerServiceLogs,
  stopCollectors,
} from "./model-service-logs.js";
import { buildRoiMetrics, type StepResult } from "./report.js";

async function runStep<T>(
  name: string,
  fn: () => Promise<T> | T,
): Promise<{ result: StepResult; value: T | null }> {
  const start = Date.now();
  try {
    const value = await fn();
    return {
      result: {
        name,
        passed: true,
        durationMs: Date.now() - start,
        logs: [],
      },
      value,
    };
  } catch (err) {
    return {
      result: {
        name,
        passed: false,
        durationMs: Date.now() - start,
        logs: [],
        error: (err as Error).message,
      },
      value: null,
    };
  }
}

async function main(): Promise<void> {
  const runId = ulid();
  const runStartedAt = Date.now();
  const root = findRepoRoot();
  const paths = resolveRunPaths(runId, root);
  fs.mkdirSync(paths.logsDir, { recursive: true });
  fs.mkdirSync(paths.runDir, { recursive: true });

  const sink = createSink({
    runId,
    source: "harness",
    root: path.join(root, ".debug"),
  });
  const log = (line: Omit<LogLine, "ts" | "source" | "runId">): void => {
    const full: LogLine = {
      ts: new Date().toISOString(),
      source: "harness",
      runId,
      ...line,
    };
    sink.write(full);
    process.stdout.write(`${JSON.stringify(full)}\n`);
  };

  log({ level: "info", event: "harness.run.start", payload: { runId } });
  const collectors = [
    collectDockerServiceLogs({
      runId,
      repoRoot: root,
      source: "agent",
      serviceName: "agent",
    }),
    collectDockerServiceLogs({
      runId,
      repoRoot: root,
      source: "livekit",
      serviceName: "livekit",
    }),
    collectDockerServiceLogs({
      runId,
      repoRoot: root,
      source: "whisper-api",
      serviceName: "whisper-api",
    }),
    collectDockerServiceLogs({
      runId,
      repoRoot: root,
      source: "fish-speech-api",
      serviceName: "fish-speech-api",
    }),
  ];

  const steps: StepResult[] = [];
  let failedAt: string | null = null;
  let doctorPreflight: DoctorPreflightResult | null = null;
  let errorHits: Awaited<ReturnType<typeof scanErrorsForRun>> = [];

  // 1. Doctor
  const doctor = await runStep("doctor", () => {
    doctorPreflight = ensureDoctorPreflight(root, runId, "quick");
    return doctorPreflight;
  });
  steps.push(doctor.result);
  if (!doctor.result.passed) failedAt = "doctor";

  // 2. Playwright
  if (!failedAt) {
    const pw = await runStep("playwright", () => {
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
      if (res.status !== 0) throw new Error(`playwright exited ${res.status}`);
      return null;
    });
    steps.push(pw.result);
    if (!pw.result.passed) failedAt = "playwright";
  }

  // 3. Error scan
  if (!failedAt) {
    const scan = await runStep("log-scan", async () => {
      errorHits = await scanErrorsForRun(runId, root);
      if (errorHits.length > 0) {
        throw new Error(
          `Found ${errorHits.length} unwhitelisted error log(s).`,
        );
      }
      return null;
    });
    steps.push(scan.result);
    if (!scan.result.passed) failedAt = "log-scan";
  }

  // 4. Cookbook match (always run, even on success — for matched ids).
  let matchedCookbookIds: string[] = [];
  try {
    const matches = await matchAgainstRun(runId, root);
    matchedCookbookIds = matches.map((m) => m.id);
  } catch {
    matchedCookbookIds = [];
  }

  const status: "pass" | "fail" = failedAt === null ? "pass" : "fail";
  stopCollectors(collectors);
  const report = {
    runId,
    status,
    failedAt,
    steps,
    matchedCookbookIds,
    roi: buildRoiMetrics({
      runId,
      steps,
      doctorPreflight,
      errorHits,
      matchedCookbookIds,
      totalDurationMs: Date.now() - runStartedAt,
      attempt: Number(process.env["DEBUG_ITERATION_ATTEMPT"] ?? "") || null,
    }),
  };
  fs.writeFileSync(paths.reportPath, JSON.stringify(report, null, 2));

  log({
    level: status === "pass" ? "info" : "error",
    event: "harness.run.summary",
    payload: {
      runId,
      status,
      failedAt,
      reportPath: paths.reportPath,
      matchedCookbookIds,
    },
  });

  await sink.close();
  process.exit(status === "pass" ? 0 : 1);
}

void main();

// Suppress unused — execSync is kept for future shell hooks.
void execSync;
