import { test, expect, _electron as electron } from "@playwright/test";
import type { Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, "../../../..");
const appRoot = path.resolve(currentDir, "../..");
const electronEntry = path.resolve(appRoot, "dist-electron/main.js");
const screenshotDir = path.resolve(appRoot, "test-results");

type BrowserWindowSnapshot = {
  width: number;
  height: number;
  alwaysOnTop: boolean;
  resizable: boolean;
};

async function captureIslandScreenshot(
  page: Page,
  fileName: string,
): Promise<void> {
  fs.mkdirSync(screenshotDir, { recursive: true });
  await page.screenshot({
    path: path.join(screenshotDir, fileName),
    omitBackground: true,
  });
}

async function expectNoDocumentOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => ({
    innerWidth,
    innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
    clientWidth: document.documentElement.clientWidth,
    clientHeight: document.documentElement.clientHeight,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.innerHeight);
  expect(metrics.clientWidth).toBe(metrics.innerWidth);
  expect(metrics.clientHeight).toBe(metrics.innerHeight);
}

test.describe("Floating island acceptance", () => {
  test("launches as a compact island and captures acceptance screenshots", async () => {
    test.setTimeout(60_000);
    const configHome = fs.mkdtempSync(
      path.join(os.tmpdir(), "voiceagent-floating-island-"),
    );
    const electronConfigDir = path.join(configHome, "Electron");
    fs.mkdirSync(electronConfigDir, { recursive: true });
    fs.writeFileSync(
      path.join(electronConfigDir, "config.json"),
      JSON.stringify({ authToken: "e2e-auth-token" }),
      "utf8",
    );
    const app = await electron.launch({
      args: [electronEntry],
      cwd: repoRoot,
      env: {
        ...process.env,
        NODE_ENV: "test",
        XDG_CONFIG_HOME: configHome,
      },
    });

    try {
      const page = await app.firstWindow();
      await page.waitForLoadState("domcontentloaded");
      await page.waitForSelector('[data-testid="floating-island-orb-button"]', {
        timeout: 10_000,
      });

      const windowSnapshot = await app.evaluate(
        (electronModule: typeof import("electron")): BrowserWindowSnapshot => {
          const [window] = electronModule.BrowserWindow.getAllWindows();
          if (!window) throw new Error("No Electron window found");
          const bounds = window.getBounds();
          return {
            width: bounds.width,
            height: bounds.height,
            alwaysOnTop: window.isAlwaysOnTop(),
            resizable: window.isResizable(),
          };
        },
      );
      expect(windowSnapshot).toMatchObject({
        width: 360,
        height: 360,
        alwaysOnTop: true,
        resizable: false,
      });

      await expect(page.getByTestId("floating-island-root")).toHaveAttribute(
        "data-phase",
        "collapsed",
      );
      await expect(page.getByTestId("floating-island-panel")).toHaveCount(0);
      await expectNoDocumentOverflow(page);
      await captureIslandScreenshot(page, "floating-island-collapsed.png");

      await page.getByTestId("floating-island-orb-button").click();
      await expect(page.getByTestId("floating-island-root")).toHaveAttribute(
        "data-phase",
        "expanded",
      );
      await expect(page.getByTestId("floating-island-panel")).toBeVisible();
      await expect(page.locator('[data-slot="card"]')).toHaveCount(0);
      await expect(page.locator("[role='dialog']")).toHaveCount(0);
      await expectNoDocumentOverflow(page);
      await captureIslandScreenshot(page, "floating-island-expanded.png");

      await app.evaluate((electronModule: typeof import("electron")): void => {
        electronModule.ipcMain.removeHandler("tool:confirmations:list");
        electronModule.ipcMain.handle("tool:confirmations:list", () => [
          {
            id: "confirm-e2e-1",
            toolName: "write_file",
            paramsPreview: "report.md",
            riskLevel: "high",
            reason: "E2E confirmation check",
            requestedAt: Date.now(),
          },
        ]);
      });
      await page.reload();
      await page.waitForSelector(
        '[data-testid="floating-island-confirmation"]',
        {
          timeout: 10_000,
        },
      );
      await app.evaluate((electronModule: typeof import("electron")): void => {
        electronModule.ipcMain.removeHandler("tool:confirmations:list");
        electronModule.ipcMain.handle("tool:confirmations:list", () => []);
      });
      await expect(page.getByTestId("floating-island-root")).toHaveAttribute(
        "data-phase",
        "expanded-sticky",
      );
      await expect(
        page.getByTestId("floating-island-confirmation"),
      ).toBeVisible();
      await expect(page.locator("[role='dialog']")).toHaveCount(0);
      await expectNoDocumentOverflow(page);
      await captureIslandScreenshot(page, "floating-island-tool-confirm.png");

      await app.evaluate((electronModule: typeof import("electron")): void => {
        electronModule.ipcMain.removeHandler("island:interrupt");
        Reflect.set(globalThis, "__floatingIslandInterruptCount", 0);
        electronModule.ipcMain.handle("island:interrupt", () => {
          const current = Number(
            Reflect.get(globalThis, "__floatingIslandInterruptCount") ?? 0,
          );
          Reflect.set(
            globalThis,
            "__floatingIslandInterruptCount",
            current + 1,
          );
        });
      });
      await page.getByTestId("floating-island-interrupt").click();
      await expect(
        page.getByTestId("floating-island-confirmation"),
      ).toHaveCount(0);
      await expect
        .poll(() =>
          app.evaluate((): number =>
            Number(
              Reflect.get(globalThis, "__floatingIslandInterruptCount") ?? 0,
            ),
          ),
        )
        .toBe(1);

      const existingWindowCount = app.windows().length;
      await page.evaluate(async () => {
        await window.electronAPI.island.showToast({
          title: "桌面查询完成",
          detail: "已查到十四个项目。",
        });
      });
      await expect
        .poll(() => app.windows().length, { timeout: 10_000 })
        .toBeGreaterThan(existingWindowCount);
      const toastPage = app.windows().at(-1);
      if (!toastPage) throw new Error("Toast window was not created");
      await toastPage.waitForSelector("text=桌面查询完成", { timeout: 10_000 });
      await captureIslandScreenshot(toastPage, "floating-island-toast.png");
    } finally {
      await app.close();
    }
  });
});
