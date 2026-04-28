/**
 * apps/desktop-app/src/debug/console-bridge.ts
 *
 * Forwards every renderer console method + window error/unhandledrejection
 * to the Electron main process through `window.electronAPI.debugLog`. The
 * main process appends the entries to
 * `.debug/logs/<DEBUG_RUN_ID>/renderer.ndjson`.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Renderer console bridge over contextBridge".
 *
 * Security: the renderer never imports `electron` / `ipcRenderer`. The only
 * communication path is the one allow-listed function exposed via
 * contextBridge in `electron/preload.ts`.
 */

type Level = "debug" | "info" | "warn" | "error";

type DebugLog = (level: string, event: string, payload: unknown) => void;

function getDebugLog(): DebugLog | null {
  const api = (
    window as unknown as {
      electronAPI?: { debugLog?: DebugLog };
    }
  ).electronAPI;
  if (!api || typeof api.debugLog !== "function") return null;
  return api.debugLog;
}

function safeForward(level: Level, event: string, payload: unknown): void {
  const fn = getDebugLog();
  if (!fn) return;
  try {
    fn(level, event, payload);
  } catch {
    // Bridge failure must never break the renderer.
  }
}

function stringifyArgs(args: unknown[]): string {
  return args
    .map((a) => {
      if (typeof a === "string") return a;
      try {
        return JSON.stringify(a);
      } catch {
        return String(a);
      }
    })
    .join(" ");
}

function patch(
  method: "log" | "warn" | "error" | "debug" | "info",
  level: Level,
): void {
  const current = console[method] as ((...args: unknown[]) => void) & {
    __voiceagentPatched?: boolean;
  };
  if (current.__voiceagentPatched === true) return;
  const original = current.bind(console) as (...args: unknown[]) => void;
  const wrapped = ((...args: unknown[]): void => {
    // Always invoke original first — DevTools must still see everything.
    try {
      original(...args);
    } catch {
      /* ignore */
    }
    safeForward(level, `renderer.console.${method}`, {
      text: stringifyArgs(args),
      args,
    });
  }) as typeof console.log & { __voiceagentPatched?: boolean };
  wrapped.__voiceagentPatched = true;
  console[method] = wrapped;
}

export function installConsoleBridge(): void {
  patch("log", "info");
  patch("warn", "warn");
  patch("error", "error");
  patch("debug", "debug");
  patch("info", "info");

  // Smoke event so harness runs can confirm the bridge wired through.
  // No-op when there is no main-side listener (production / dev).
  safeForward("info", "renderer.bridge.installed", {
    href: typeof window !== "undefined" ? window.location.href : null,
  });

  if (typeof window !== "undefined") {
    window.addEventListener("error", (ev: ErrorEvent) => {
      safeForward("error", "renderer.window.error", {
        message: ev.message,
        filename: ev.filename,
        lineno: ev.lineno,
        colno: ev.colno,
      });
    });
    window.addEventListener(
      "unhandledrejection",
      (ev: PromiseRejectionEvent) => {
        safeForward("error", "renderer.unhandledrejection", {
          reason:
            ev.reason instanceof Error
              ? { message: ev.reason.message, stack: ev.reason.stack }
              : ev.reason,
        });
      },
    );
  }
}
