/**
 * scripts/debug/repro.ts — `pnpm debug:repro -- <scenario>`.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-runbook/spec.md
 *           §"Repro and bisect commands".
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { ulid } from "ulid";
import { findRepoRoot, resolveRunPaths } from "./paths.js";
import {
  ensureDoctorPreflight,
  type DoctorPreflightResult,
} from "./doctor-state.js";
import { createSink } from "./ndjson-sink.js";
import type { LogLine } from "./log-schema.js";
import { matchAgainstRun } from "./cookbook.js";
import { scanErrorsForRun } from "./scan-errors.js";
import { buildRoiMetrics, type StepResult } from "./report.js";
import {
  DESKTOP_LIST_FILES_SCENARIO,
  parseScenarioArg,
  runDesktopListFilesVoiceRepro,
  type DesktopListFilesEvidence,
} from "./desktop-list-files-repro.js";
import {
  isVoiceInteractionReproScenario,
  runVoiceInteractionRepro,
  type VoiceInteractionReproEvidence,
} from "./voice-interaction-repros.js";

async function runStep<T>(
  name: string,
  fn: () => Promise<T> | T,
): Promise<{ result: StepResult; value: T | null }> {
  const start = Date.now();
  try {
    const value = await fn();
    return {
      result: { name, passed: true, durationMs: Date.now() - start, logs: [] },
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
  const scenario = parseScenarioArg(process.argv.slice(2));
  if (!scenario) {
    process.stderr.write("Usage: pnpm debug:repro -- <scenario>\n");
    process.exit(2);
  }
  const runId = ulid();
  const runStartedAt = Date.now();
  const root = findRepoRoot();
  const paths = resolveRunPaths(runId, root);
  fs.mkdirSync(paths.logsDir, { recursive: true });
  fs.mkdirSync(paths.runDir, { recursive: true });
  const sink = createSink({ runId, source: "harness", root: `${root}/.debug` });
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

  log({
    level: "info",
    event: "harness.run.start",
    payload: { runId, scenario },
  });

  const steps: StepResult[] = [];
  let failedAt: string | null = null;
  let doctorPreflight: DoctorPreflightResult | null = null;
  let evidence:
    | DesktopListFilesEvidence
    | VoiceInteractionReproEvidence
    | null = null;
  let errorHits: Awaited<ReturnType<typeof scanErrorsForRun>> = [];

  const doctor = await runStep("doctor", () => {
    doctorPreflight = ensureDoctorPreflight(root, runId, "quick");
    return doctorPreflight;
  });
  steps.push(doctor.result);
  if (!doctor.result.passed) failedAt = "doctor";

  if (!failedAt) {
    const repro = await runStep("repro", async () => {
      if (scenario === DESKTOP_LIST_FILES_SCENARIO) {
        evidence = await runDesktopListFilesVoiceRepro(runId, root);
        return evidence;
      }
      if (isVoiceInteractionReproScenario(scenario)) {
        evidence = await runVoiceInteractionRepro(runId, root, scenario);
        return evidence;
      }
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
          "-g",
          scenario,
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
      if (res.status !== 0) throw new Error(`repro exited ${res.status}`);
      return null;
    });
    steps.push(repro.result);
    if (!repro.result.passed) failedAt = "repro";
  }

  if (!failedAt) {
    const scan = await runStep("log-scan", async () => {
      errorHits = await scanErrorsForRun(runId, root);
      if (errorHits.length > 0)
        throw new Error(
          `Found ${errorHits.length} unwhitelisted error log(s).`,
        );
      return null;
    });
    steps.push(scan.result);
    if (!scan.result.passed) failedAt = "log-scan";
  }

  let matchedCookbookIds: string[] = [];
  try {
    const matches = await matchAgainstRun(runId, root);
    matchedCookbookIds = matches.map((match) => match.id);
  } catch {
    matchedCookbookIds = [];
  }

  const status: "pass" | "fail" = failedAt === null ? "pass" : "fail";
  const report = {
    runId,
    status,
    failedAt,
    scenario,
    steps,
    matchedCookbookIds,
    evidence,
    roi: buildRoiMetrics({
      runId,
      scenario,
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
      scenario,
    },
  });
  await sink.close();
  process.exit(status === "pass" ? 0 : 1);
}

void main();
