import { test, expect, _electron as electron } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, "../../../..");
const electronEntry = path.resolve(currentDir, "../../dist-electron/main.js");

test.describe("Desktop app smoke", () => {
  test("launches Electron and exposes the VoiceAgent window title", async () => {
    const electronApp = await electron.launch({
      args: [electronEntry],
      cwd: repoRoot,
      env: {
        ...process.env,
        NODE_ENV: "test",
      },
    });

    const appWindow = await electronApp.firstWindow();
    await appWindow.waitForLoadState("domcontentloaded");

    await expect(appWindow).toHaveTitle(/VoiceAgent/);

    await electronApp.close();
  });
});
