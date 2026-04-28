/**
 * Playwright config for AI debug-harness Electron E2E.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-e2e-harness/spec.md
 *           §"Scripted voice-chat scenario".
 *
 * Used by `pnpm debug:e2e` via the orchestrator at scripts/debug/run-e2e.ts.
 */

import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "src/e2e/debug",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
});
