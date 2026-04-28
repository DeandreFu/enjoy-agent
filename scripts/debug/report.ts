import type { DoctorPreflightResult } from "./doctor-state.js";
import type { ErrorHit } from "./scan-errors.js";

export type StepResult = {
  name: string;
  passed: boolean;
  durationMs: number;
  logs: Array<{ source: string; line: number }>;
  error?: string;
};

export type RoiMetrics = {
  preflightDurationMs: number;
  reproductionDurationMs: number;
  scanDurationMs: number;
  totalDurationMs: number;
  doctorMode: DoctorPreflightResult["mode"];
  doctorCacheStatus: DoctorPreflightResult["cacheStatus"];
  doctorCached: boolean;
  firstFailingSource: string | null;
  unmatchedErrorCount: number;
  matchedCookbookCount: number;
  iteration: {
    runId: string;
    scenario: string | null;
    attempt: number | null;
  };
};

export type BuildRoiMetricsOptions = {
  runId: string;
  scenario?: string | null;
  steps: StepResult[];
  doctorPreflight: DoctorPreflightResult | null;
  errorHits: ErrorHit[];
  matchedCookbookIds: string[];
  totalDurationMs: number;
  attempt?: number | null;
};

function stepDuration(steps: StepResult[], name: string): number {
  return steps.find((step) => step.name === name)?.durationMs ?? 0;
}

export function buildRoiMetrics(options: BuildRoiMetricsOptions): RoiMetrics {
  const reproductionDurationMs = options.steps
    .filter((step) => step.name !== "doctor" && step.name !== "log-scan")
    .reduce((sum, step) => sum + step.durationMs, 0);
  return {
    preflightDurationMs: stepDuration(options.steps, "doctor"),
    reproductionDurationMs,
    scanDurationMs: stepDuration(options.steps, "log-scan"),
    totalDurationMs: options.totalDurationMs,
    doctorMode: options.doctorPreflight?.mode ?? "quick",
    doctorCacheStatus: options.doctorPreflight?.cacheStatus ?? "missing",
    doctorCached: options.doctorPreflight?.cached ?? false,
    firstFailingSource: options.errorHits[0]?.source ?? null,
    unmatchedErrorCount: options.errorHits.length,
    matchedCookbookCount: options.matchedCookbookIds.length,
    iteration: {
      runId: options.runId,
      scenario: options.scenario ?? null,
      attempt: options.attempt ?? null,
    },
  };
}
