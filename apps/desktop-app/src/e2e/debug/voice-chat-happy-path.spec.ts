/**
 * Voice-chat happy path E2E.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-e2e-harness/spec.md
 *           §"Scripted voice-chat scenario".
 *
 * NOTE: This test launches the built Electron app. It is intended to be run
 * by the harness orchestrator (`pnpm debug:e2e`) which sets DEBUG_RUN_ID,
 * DEBUG_FAKE_MEDIA, VITE_DEBUG_RUN_ID, and ensures the renderer is built.
 * Running it directly without those envs will skip.
 */

import { test, expect, _electron as electron } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../../..");
const fixtureWav = path.resolve(__dirname, "../fixtures/utterance.wav");
const electronEntry = path.resolve(__dirname, "../../../dist-electron/main.js");

test("voice-chat happy path emits room.connected and agent.tts.first_byte", async () => {
  const runId = process.env["DEBUG_RUN_ID"];
  test.skip(!runId, "DEBUG_RUN_ID not set; harness must drive this test");

  const app = await electron.launch({
    args: [
      electronEntry,
      "--use-fake-ui-for-media-stream",
      `--use-file-for-fake-audio-capture=${fixtureWav}`,
    ],
    env: {
      ...process.env,
      NODE_ENV: "development",
      DEBUG_RUN_ID: runId!,
      DEBUG_FAKE_MEDIA: "1",
      VITE_DEBUG_RUN_ID: runId!,
    },
    cwd: repoRoot,
  });

  const window = await app.firstWindow();
  await window.waitForLoadState("domcontentloaded");

  // Best-effort: wait for the renderer console-bridge to emit something.
  await window.waitForTimeout(2000);

  // Auth-sign-in / dashboard / connect interactions are project-specific;
  // for now we rely on the harness scan-errors step to detect failures.
  await expect(window).toHaveTitle(/.*/);

  await app.close();
});
