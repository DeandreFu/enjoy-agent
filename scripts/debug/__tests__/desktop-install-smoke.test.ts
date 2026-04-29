import { describe, expect, it } from "vitest";
import {
  buildLaunchArgs,
  parseDesktopSmokeArgs,
  summarizeLogText,
} from "../desktop-install-smoke.js";

describe("desktop install smoke", () => {
  it("parses defaults for the installed VoiceAgent build", () => {
    expect(parseDesktopSmokeArgs([])).toEqual({
      binary: "/opt/VoiceAgent/voiceagent",
      cdpPort: null,
      expectedTitle: "VoiceAgent",
      installDeb: null,
      launchTimeoutMs: 15000,
      logDir: "~/.config/@voiceagent/desktop/logs",
      sudoPasswordEnv: "LOCAL_SUDO_PASSWORD",
    });
  });

  it("parses install and CDP overrides", () => {
    expect(
      parseDesktopSmokeArgs([
        "--",
        "--install-deb",
        "release/app.deb",
        "--cdp-port",
        "9333",
        "--binary",
        "/tmp/voiceagent",
        "--expected-title",
        "Desktop",
        "--launch-timeout-ms",
        "3000",
        "--log-dir",
        "/tmp/logs",
        "--sudo-password-env",
        "DEV_SUDO_PASSWORD",
      ]),
    ).toEqual({
      binary: "/tmp/voiceagent",
      cdpPort: 9333,
      expectedTitle: "Desktop",
      installDeb: "release/app.deb",
      launchTimeoutMs: 3000,
      logDir: "/tmp/logs",
      sudoPasswordEnv: "DEV_SUDO_PASSWORD",
    });
  });

  it("builds Electron diagnostic launch arguments", () => {
    expect(buildLaunchArgs(9444)).toEqual([
      "--enable-logging=stderr",
      "--remote-debugging-port=9444",
    ]);
  });

  it("summarizes actionable log failures", () => {
    expect(
      summarizeLogText(
        `ok\nA JavaScript error occurred in the main process\nERR_MODULE_NOT_FOUND\nwarning only`,
      ),
    ).toEqual({
      hasMainProcessException: true,
      hasModuleNotFound: true,
      errorLines: [
        "A JavaScript error occurred in the main process",
        "ERR_MODULE_NOT_FOUND",
      ],
    });
  });
});
