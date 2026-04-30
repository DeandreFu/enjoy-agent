import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("electron", () => ({
  BrowserWindow: class BrowserWindow {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
  screen: {
    getPrimaryDisplay: vi.fn(() => ({
      workArea: { x: 0, y: 0, width: 1440, height: 900 },
    })),
    getAllDisplays: vi.fn(() => [
      { workArea: { x: 0, y: 0, width: 1440, height: 900 } },
    ]),
  },
}));

vi.mock("electron-store", () => ({
  default: class Store {
    public get(): undefined {
      return undefined;
    }

    public set(): void {
      return undefined;
    }
  },
}));

vi.mock("../tool.executor.js", () => ({
  getPendingToolConfirmations: vi.fn(() => []),
  respondToToolConfirmation: vi.fn(() => true),
}));

async function createDebouncer(input: {
  showToast: (payload: { title: string; detail?: string }) => Promise<void>;
  showLightHint?: () => void;
  delayMs: number;
}) {
  const { createToastDebouncer } = await import("../island.ipc.js");
  return createToastDebouncer(input);
}

describe("toast debounce", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("shows one lightweight hint for a completed speaking turn", async () => {
    const showToast = vi.fn(async (): Promise<void> => undefined);
    const showLightHint = vi.fn();
    const debouncer = await createDebouncer({
      showToast,
      showLightHint,
      delayMs: 1500,
    });

    debouncer.onSpeakingFinished();
    debouncer.onSpeakingFinished();

    await vi.advanceTimersByTimeAsync(1499);
    expect(showLightHint).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);

    expect(showLightHint).toHaveBeenCalledTimes(1);
    expect(showToast).not.toHaveBeenCalled();
  });

  it("cancels a pending toast when a new tool starts", async () => {
    const showToast = vi.fn(async (): Promise<void> => undefined);
    const debouncer = await createDebouncer({ showToast, delayMs: 1500 });

    debouncer.onSpeakingFinished();
    await vi.advanceTimersByTimeAsync(800);
    debouncer.onToolStarted();
    await vi.advanceTimersByTimeAsync(1000);

    expect(showToast).not.toHaveBeenCalled();
  });
});
