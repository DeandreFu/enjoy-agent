import { chromium } from "playwright";
import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { z } from "zod";

export type DesktopSmokeOptions = {
  binary: string;
  cdpPort: number | null;
  expectedTitle: string;
  installDeb: string | null;
  launchTimeoutMs: number;
  logDir: string;
  sudoPasswordEnv: string;
};

type LogSummary = {
  hasMainProcessException: boolean;
  hasModuleNotFound: boolean;
  errorLines: string[];
};

type CdpSmokeResult = {
  title: string;
  url: string;
  bodyTextPreview: string;
  rootChildCount: number;
  rootHtmlLength: number;
};

type LogCursor = {
  path: string;
  size: number;
};

const defaultOptions: DesktopSmokeOptions = {
  binary: "/opt/VoiceAgent/voiceagent",
  cdpPort: null,
  expectedTitle: "VoiceAgent",
  installDeb: null,
  launchTimeoutMs: 15000,
  logDir: "~/.config/@voiceagent/desktop/logs",
  sudoPasswordEnv: "LOCAL_SUDO_PASSWORD",
};

const rootStateSchema = z.object({
  childCount: z.number().int().nonnegative(),
  htmlLength: z.number().int().nonnegative(),
});

function requireValue(args: string[], index: number, flag: string): string {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function parsePositiveInt(value: string, flag: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} must be a positive integer`);
  }
  return parsed;
}

export function parseDesktopSmokeArgs(args: string[]): DesktopSmokeOptions {
  const options: DesktopSmokeOptions = { ...defaultOptions };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    switch (arg) {
      case "--":
        break;
      case "--binary":
        options.binary = requireValue(args, index, arg);
        index += 1;
        break;
      case "--cdp-port":
        options.cdpPort = parsePositiveInt(requireValue(args, index, arg), arg);
        index += 1;
        break;
      case "--expected-title":
        options.expectedTitle = requireValue(args, index, arg);
        index += 1;
        break;
      case "--install-deb":
        options.installDeb = requireValue(args, index, arg);
        index += 1;
        break;
      case "--launch-timeout-ms":
        options.launchTimeoutMs = parsePositiveInt(
          requireValue(args, index, arg),
          arg,
        );
        index += 1;
        break;
      case "--log-dir":
        options.logDir = requireValue(args, index, arg);
        index += 1;
        break;
      case "--sudo-password-env":
        options.sudoPasswordEnv = requireValue(args, index, arg);
        index += 1;
        break;
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

export function buildLaunchArgs(cdpPort: number): string[] {
  return ["--enable-logging=stderr", `--remote-debugging-port=${cdpPort}`];
}

export function summarizeLogText(text: string): LogSummary {
  const errorLines = text
    .split(/\r?\n/u)
    .filter((line) =>
      /A JavaScript error occurred|Uncaught Exception|ERR_|Error:/u.test(line),
    );
  return {
    hasMainProcessException: errorLines.some((line) =>
      line.includes("A JavaScript error occurred in the main process"),
    ),
    hasModuleNotFound: errorLines.some((line) =>
      line.includes("ERR_MODULE_NOT_FOUND"),
    ),
    errorLines,
  };
}

function expandHome(inputPath: string): string {
  if (inputPath === "~") return homedir();
  if (inputPath.startsWith("~/"))
    return path.join(homedir(), inputPath.slice(2));
  return inputPath;
}

function installDeb(debPath: string, sudoPasswordEnv: string): Promise<void> {
  const password = process.env[sudoPasswordEnv];
  if (!password) {
    throw new Error(
      `${sudoPasswordEnv} is not set; refusing to prompt interactively`,
    );
  }

  return new Promise((resolve, reject) => {
    const child = spawn(
      "sudo",
      ["-S", "apt", "install", "--reinstall", "-y", debPath],
      {
        stdio: ["pipe", "inherit", "inherit"],
      },
    );
    child.stdin.write(`${password}\n`);
    child.stdin.end();
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`apt install exited with code ${code ?? "unknown"}`));
      }
    });
  });
}

function findAvailablePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => {
        if (address && typeof address === "object") {
          resolve(address.port);
        } else {
          reject(new Error("Could not allocate a local CDP port"));
        }
      });
    });
  });
}

function launchApp(
  options: DesktopSmokeOptions,
  cdpPort: number,
  output: { text: string },
): ReturnType<typeof spawn> {
  const child = spawn(options.binary, buildLaunchArgs(cdpPort), {
    env: {
      ...process.env,
      ELECTRON_ENABLE_LOGGING: "1",
      ELECTRON_ENABLE_STACK_DUMPING: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout?.on("data", (chunk: Buffer) => {
    output.text += chunk.toString("utf8");
    process.stdout.write(chunk);
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    output.text += chunk.toString("utf8");
    process.stderr.write(chunk);
  });
  return child;
}

async function waitForCdpEndpoint(
  port: number,
  timeoutMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) return;
    } catch {
      // Keep polling until the timeout; Electron needs a moment to bind CDP.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for CDP on port ${port}`);
}

async function inspectCdp(
  options: DesktopSmokeOptions,
  cdpPort: number,
): Promise<CdpSmokeResult> {
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${cdpPort}`);
  try {
    const context = browser.contexts()[0];
    const page = context?.pages()[0];
    if (!page) {
      throw new Error("CDP connected but no renderer page target was found");
    }

    const title = await page.title();
    if (title !== options.expectedTitle) {
      throw new Error(
        `Expected page title ${options.expectedTitle}, received ${title}`,
      );
    }

    const bodyText = await page.locator("body").innerText({ timeout: 5000 });
    const rootState = rootStateSchema.parse(
      await page.evaluate(`(() => {
      const root = document.querySelector("#root");
      return {
        childCount: root?.children.length ?? 0,
        htmlLength: root?.innerHTML.length ?? 0,
      };
    })()`),
    );
    if (rootState.childCount < 1 || rootState.htmlLength < 1) {
      throw new Error("Renderer root exists but no mounted app DOM was found");
    }

    return {
      title,
      url: page.url(),
      bodyTextPreview: bodyText.replace(/\s+/gu, " ").trim().slice(0, 200),
      rootChildCount: rootState.childCount,
      rootHtmlLength: rootState.htmlLength,
    };
  } finally {
    await browser.close();
  }
}

function getLogCursor(logDir: string): LogCursor {
  const mainLogPath = path.join(expandHome(logDir), "main.log");
  return {
    path: mainLogPath,
    size: existsSync(mainLogPath) ? statSync(mainLogPath).size : 0,
  };
}

function readLogSummary(cursor: LogCursor, processOutput: string): LogSummary {
  let newLogText = "";
  const mainLogPath = cursor.path;
  if (!existsSync(mainLogPath)) {
    return summarizeLogText(processOutput);
  }
  const currentLog = readFileSync(mainLogPath, "utf8");
  if (currentLog.length >= cursor.size) {
    newLogText = currentLog.slice(cursor.size);
  }
  return summarizeLogText(`${processOutput}\n${newLogText}`);
}

async function main(): Promise<void> {
  const options = parseDesktopSmokeArgs(process.argv.slice(2));

  if (options.installDeb) {
    await installDeb(options.installDeb, options.sudoPasswordEnv);
  }

  const logCursor = getLogCursor(options.logDir);
  const processOutput = { text: "" };
  const cdpPort = options.cdpPort ?? (await findAvailablePort());
  const appProcess = launchApp(options, cdpPort, processOutput);
  try {
    await waitForCdpEndpoint(cdpPort, options.launchTimeoutMs);
    const cdpResult = await inspectCdp(options, cdpPort);
    const logSummary = readLogSummary(logCursor, processOutput.text);

    if (logSummary.hasMainProcessException || logSummary.hasModuleNotFound) {
      throw new Error(
        `Installed app log contains startup errors: ${logSummary.errorLines.join(" | ")}`,
      );
    }

    console.log(
      JSON.stringify(
        {
          status: "passed",
          cdpPort,
          cdp: cdpResult,
          logs: logSummary,
        },
        null,
        2,
      ),
    );
  } finally {
    appProcess.kill("SIGTERM");
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exitCode = 1;
  });
}
