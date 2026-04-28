/**
 * Vitest spec for the renderer console bridge.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Renderer console bridge over contextBridge".
 */

import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
  type Mock,
} from "vitest";
import { installConsoleBridge } from "../../debug/console-bridge.js";

type DebugLogFn = (level: string, event: string, payload: unknown) => void;

describe("installConsoleBridge", () => {
  const origConsole = {
    log: console.log,
    warn: console.warn,
    error: console.error,
    info: console.info,
    debug: console.debug,
  };

  let debugLog: Mock;

  beforeEach(() => {
    debugLog = vi.fn();
    (
      window as unknown as { electronAPI: { debugLog: DebugLogFn } }
    ).electronAPI = {
      debugLog: debugLog as unknown as DebugLogFn,
    };
  });

  afterEach(() => {
    console.log = origConsole.log;
    console.warn = origConsole.warn;
    console.error = origConsole.error;
    console.info = origConsole.info;
    console.debug = origConsole.debug;
    (window as unknown as { electronAPI?: unknown }).electronAPI = undefined;
  });

  it("forwards console.error with renderer.console.error event", () => {
    installConsoleBridge();
    console.error("BUNDLE collision");
    expect(debugLog).toHaveBeenCalledWith(
      "error",
      "renderer.console.error",
      expect.objectContaining({ text: "BUNDLE collision" }),
    );
  });

  it("forwards each console method to the bridge", () => {
    installConsoleBridge();
    console.log("a");
    console.warn("b");
    console.info("c");
    console.debug("d");
    const events = debugLog.mock.calls.map((c: unknown[]) => c[1]);
    expect(events).toContain("renderer.console.log");
    expect(events).toContain("renderer.console.warn");
    expect(events).toContain("renderer.console.info");
    expect(events).toContain("renderer.console.debug");
  });

  it("still calls the original console method", () => {
    const origError = vi.fn();
    console.error = origError;
    installConsoleBridge();
    console.error("X");
    expect(origError).toHaveBeenCalledWith("X");
  });

  it("survives debugLog throwing", () => {
    debugLog.mockImplementation(() => {
      throw new Error("ipc dead");
    });
    installConsoleBridge();
    expect(() => console.error("survives")).not.toThrow();
  });

  it("forwards window 'error' events", () => {
    installConsoleBridge();
    window.dispatchEvent(
      new ErrorEvent("error", { message: "boom", filename: "f.ts", lineno: 1 }),
    );
    const events = debugLog.mock.calls.map((c: unknown[]) => c[1]);
    expect(events).toContain("renderer.window.error");
  });

  it("emits a renderer.bridge.installed smoke event", () => {
    installConsoleBridge();
    const events = debugLog.mock.calls.map((c: unknown[]) => c[1]);
    expect(events).toContain("renderer.bridge.installed");
  });
});
