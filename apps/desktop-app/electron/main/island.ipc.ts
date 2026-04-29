import { BrowserWindow, ipcMain, screen } from "electron";
import Store from "electron-store";
import { z } from "zod";
import {
  respondToToolConfirmation,
  getPendingToolConfirmations,
} from "./tool.executor.js";

/**
 * Floating-island IPC channels. Centralized so the orb preload, console preload,
 * and toast preload can reuse the same channel name constants. Payloads are
 * validated with zod in main before any side effect.
 */
export const ISLAND_CHANNELS = {
  expand: "island:expand",
  collapse: "island:collapse",
  interrupt: "island:interrupt",
  setPosition: "island:setPosition",
  openConsole: "island:openConsole",
  showToast: "toast:show",
} as const;

export type IslandChannel =
  (typeof ISLAND_CHANNELS)[keyof typeof ISLAND_CHANNELS];

const PositionSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
});

const ToastPayloadSchema = z.object({
  title: z.string().min(1).max(120),
  detail: z.string().max(240).optional(),
});

const POSITION_STORE_KEY = "island:position";
const ORB_WIDTH = 360;
const ORB_HEIGHT = 360;

const positionStore = new Store<Record<string, { x: number; y: number }>>({
  name: "island-state",
});

function defaultPosition(): { x: number; y: number } {
  const display = screen.getPrimaryDisplay();
  const { workArea } = display;
  return {
    x: workArea.x + workArea.width - ORB_WIDTH - 24,
    y: workArea.y + workArea.height - ORB_HEIGHT - 24,
  };
}

function isPositionVisible(pos: { x: number; y: number }): boolean {
  const displays = screen.getAllDisplays();
  return displays.some((display) => {
    const { x, y, width, height } = display.workArea;
    return (
      pos.x + 32 >= x &&
      pos.x <= x + width - 32 &&
      pos.y + 32 >= y &&
      pos.y <= y + height - 32
    );
  });
}

export function loadIslandPosition(): { x: number; y: number } {
  const stored = positionStore.get(POSITION_STORE_KEY);
  if (
    stored &&
    typeof stored === "object" &&
    typeof stored.x === "number" &&
    typeof stored.y === "number" &&
    isPositionVisible(stored)
  ) {
    return stored;
  }
  return defaultPosition();
}

export function saveIslandPosition(pos: { x: number; y: number }): void {
  positionStore.set(POSITION_STORE_KEY, pos);
}

type RegisterDeps = {
  getOrbWindow: () => BrowserWindow | null;
  /** Called when the user requests a hard-stop interrupt; main forwards to the renderer. */
  notifyRendererInterrupt?: () => void;
  /** Lazy console-window creator. Returns the resolved window or null on error. */
  openConsoleWindow: () => Promise<void>;
  /** Toast surface presenter; main spawns the toast window. */
  showToast: (payload: { title: string; detail?: string }) => Promise<void>;
};

/**
 * Registers all island-related IPC handlers exactly once.
 * Returns an unregister function for clean teardown in tests.
 */
export function registerIslandIpc(deps: RegisterDeps): () => void {
  const handlers: Array<{ channel: string }> = [];

  const handle = (
    channel: string,
    listener: (...args: unknown[]) => unknown | Promise<unknown>,
  ): void => {
    ipcMain.handle(channel, async (_event, ...args) => listener(...args));
    handlers.push({ channel });
  };

  handle(ISLAND_CHANNELS.expand, async () => {
    const win = deps.getOrbWindow();
    if (win && !win.isVisible()) win.showInactive();
  });

  handle(ISLAND_CHANNELS.collapse, async () => {
    // Collapsing is a renderer-only concern (the panel hides; the orb stays).
    // No-op in main, kept as a registered channel for E2E observability.
  });

  handle(ISLAND_CHANNELS.interrupt, async () => {
    // 1) Auto-deny any pending tool confirmation (main-side safety net; the
    //    renderer also denies the request it knows about).
    const pending = getPendingToolConfirmations();
    for (const request of pending) {
      respondToToolConfirmation({
        id: request.id,
        approved: false,
        respondedAt: Date.now(),
      });
    }
    // 2) Tell the renderer to publish a voice:user-interrupt data message
    //    on the LiveKit room. The renderer owns the Room instance.
    if (deps.notifyRendererInterrupt) deps.notifyRendererInterrupt();
  });

  handle(ISLAND_CHANNELS.setPosition, async (raw) => {
    const parsed = PositionSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error("island:setPosition: invalid payload");
    }
    saveIslandPosition(parsed.data);
    const win = deps.getOrbWindow();
    if (win) win.setPosition(parsed.data.x, parsed.data.y);
  });

  handle(ISLAND_CHANNELS.openConsole, async () => {
    await deps.openConsoleWindow();
  });

  handle(ISLAND_CHANNELS.showToast, async (raw) => {
    const parsed = ToastPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error("toast:show: invalid payload");
    }
    await deps.showToast(parsed.data);
  });

  return (): void => {
    handlers.forEach(({ channel }) => ipcMain.removeHandler(channel));
  };
}

export const __test = {
  PositionSchema,
  ToastPayloadSchema,
  ORB_WIDTH,
  ORB_HEIGHT,
};
