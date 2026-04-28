import { describe, expect, it } from "vitest";
import { buildRoiMetrics, type StepResult } from "../report.js";

describe("buildRoiMetrics", () => {
  it("records timing, doctor cache, diagnostic, and iteration metadata", () => {
    const steps: StepResult[] = [
      { name: "doctor", passed: true, durationMs: 10, logs: [] },
      { name: "playwright", passed: true, durationMs: 30, logs: [] },
      { name: "log-scan", passed: false, durationMs: 5, logs: [] },
    ];

    const roi = buildRoiMetrics({
      runId: "run-1",
      scenario: "desktop-list-files-voice",
      steps,
      doctorPreflight: {
        mode: "quick",
        cacheStatus: "fresh",
        cached: true,
        durationMs: 1,
      },
      errorHits: [
        {
          source: "fish-speech-api",
          line: 1,
          parsed: {
            ts: "2026-04-28T12:00:00.000Z",
            level: "error",
            source: "fish-speech-api",
            runId: "run-1",
            event: "fish-speech-api.line",
          },
        },
      ],
      matchedCookbookIds: ["tts-list-response-stall"],
      totalDurationMs: 50,
      attempt: 2,
    });

    expect(roi).toMatchObject({
      preflightDurationMs: 10,
      reproductionDurationMs: 30,
      scanDurationMs: 5,
      totalDurationMs: 50,
      doctorMode: "quick",
      doctorCacheStatus: "fresh",
      doctorCached: true,
      firstFailingSource: "fish-speech-api",
      unmatchedErrorCount: 1,
      matchedCookbookCount: 1,
      iteration: {
        runId: "run-1",
        scenario: "desktop-list-files-voice",
        attempt: 2,
      },
    });
  });
});
