import { describe, expect, it, vi, beforeEach } from "vitest";

type IpcHandler = (_event: unknown, ...args: unknown[]) => unknown;

const electronMock = vi.hoisted(() => {
  const handlers = new Map<string, IpcHandler>();
  return {
    handlers,
    ipcMain: {
      handle: vi.fn((channel: string, handler: IpcHandler): void => {
        handlers.set(channel, handler);
      }),
      removeHandler: vi.fn((channel: string): void => {
        handlers.delete(channel);
      }),
    },
    screen: {
      getPrimaryDisplay: vi.fn(() => ({
        workArea: { x: 0, y: 0, width: 1440, height: 900 },
      })),
      getAllDisplays: vi.fn(() => [
        { workArea: { x: 0, y: 0, width: 1440, height: 900 } },
      ]),
    },
  };
});

const executorMock = vi.hoisted(() => ({
  pending: [] as Array<{ id: string }>,
  getPendingToolConfirmations: vi.fn(() => executorMock.pending),
  respondToToolConfirmation: vi.fn(() => true),
}));

const storeMock = vi.hoisted(() => {
  const values = new Map<string, unknown>();
  return {
    values,
    Store: class Store {
      public get(key: string): unknown {
        return values.get(key);
      }

      public set(key: string, value: unknown): void {
        values.set(key, value);
      }
    },
  };
});

vi.mock("electron", () => ({
  BrowserWindow: class BrowserWindow {},
  ipcMain: electronMock.ipcMain,
  screen: electronMock.screen,
}));

vi.mock("electron-store", () => ({
  default: storeMock.Store,
}));

vi.mock("../tool.executor.js", () => ({
  getPendingToolConfirmations: executorMock.getPendingToolConfirmations,
  respondToToolConfirmation: executorMock.respondToToolConfirmation,
}));

async function loadIslandIpc(): Promise<typeof import("../island.ipc.js")> {
  vi.resetModules();
  electronMock.handlers.clear();
  storeMock.values.clear();
  executorMock.pending = [];
  executorMock.getPendingToolConfirmations.mockClear();
  executorMock.respondToToolConfirmation.mockClear();
  electronMock.ipcMain.handle.mockClear();
  electronMock.ipcMain.removeHandler.mockClear();
  return import("../island.ipc.js");
}

function getRegisteredHandler(channel: string): IpcHandler {
  const handler = electronMock.handlers.get(channel);
  if (!handler) throw new Error(`No handler registered for ${channel}`);
  return handler;
}

describe("island IPC", () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it("registers the typed island channel registry", async () => {
    const { ISLAND_CHANNELS, registerIslandIpc } = await loadIslandIpc();

    registerIslandIpc({
      getOrbWindow: () => null,
      openConsoleWindow: async () => undefined,
      showToast: async () => undefined,
    });

    expect(Object.values(ISLAND_CHANNELS).sort()).toEqual(
      [
        "island:collapse",
        "island:expand",
        "island:interrupt",
        "island:openConsole",
        "island:setPosition",
        "toast:show",
      ].sort(),
    );
    expect([...electronMock.handlers.keys()]).toEqual(
      expect.arrayContaining(Object.values(ISLAND_CHANNELS)),
    );
  });

  it("rejects invalid setPosition payloads before side effects", async () => {
    const { ISLAND_CHANNELS, registerIslandIpc } = await loadIslandIpc();
    const setPosition = vi.fn();

    registerIslandIpc({
      getOrbWindow: () => ({ setPosition }) as never,
      openConsoleWindow: async () => undefined,
      showToast: async () => undefined,
    });

    await expect(
      getRegisteredHandler(ISLAND_CHANNELS.setPosition)(null, {
        x: "bad",
        y: 20,
      }),
    ).rejects.toThrow("island:setPosition: invalid payload");
    expect(setPosition).not.toHaveBeenCalled();
    expect(storeMock.values.has("island:position")).toBe(false);
  });

  it("auto-denies pending confirmations and notifies renderer on interrupt", async () => {
    const { ISLAND_CHANNELS, registerIslandIpc } = await loadIslandIpc();
    const notifyRendererInterrupt = vi.fn();
    executorMock.pending = [{ id: "confirm-1" }, { id: "confirm-2" }];

    registerIslandIpc({
      getOrbWindow: () => null,
      notifyRendererInterrupt,
      openConsoleWindow: async () => undefined,
      showToast: async () => undefined,
    });

    await getRegisteredHandler(ISLAND_CHANNELS.interrupt)(null);

    expect(executorMock.respondToToolConfirmation).toHaveBeenCalledWith({
      id: "confirm-1",
      approved: false,
      respondedAt: expect.any(Number),
    });
    expect(executorMock.respondToToolConfirmation).toHaveBeenCalledWith({
      id: "confirm-2",
      approved: false,
      respondedAt: expect.any(Number),
    });
    expect(notifyRendererInterrupt).toHaveBeenCalledTimes(1);
  });
});
