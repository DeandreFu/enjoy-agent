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
const TOAST_DEBOUNCE_MS = 1_500;

export const TOAST_DEBOUNCE_CHANNELS = {
  speakingFinished: "voice:speaking-finished",
  toolStarted: "voice:tool-started",
} as const;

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
  /** Lightweight in-window completion hint; avoids creating a toast window for routine turns. */
  notifyCompletionHint?: () => void;
  /** Lazy console-window creator. Returns the resolved window or null on error. */
  openConsoleWindow: () => Promise<void>;
  /** Toast surface presenter; main spawns the toast window. */
  showToast: (payload: { title: string; detail?: string }) => Promise<void>;
};

export type ToastDebouncer = {
  onSpeakingFinished: () => void;
  onToolStarted: () => void;
  dispose: () => void;
};

export function createToastDebouncer(input: {
  showToast: (payload: { title: string; detail?: string }) => Promise<void>;
  showLightHint?: () => void;
  delayMs?: number;
}): ToastDebouncer {
  let pendingTimer: NodeJS.Timeout | null = null;

  const clearPending = (): void => {
    if (!pendingTimer) return;
    clearTimeout(pendingTimer);
    pendingTimer = null;
  };

  return {
    onSpeakingFinished: () => {
      clearPending();
      pendingTimer = setTimeout(() => {
        pendingTimer = null;
        if (input.showLightHint) {
          input.showLightHint();
          return;
        }
        void input.showToast({ title: "任务完成", detail: "语音任务已结束。" });
      }, input.delayMs ?? TOAST_DEBOUNCE_MS);
    },
    onToolStarted: clearPending,
    dispose: clearPending,
  };
}

/**
 * Registers all island-related IPC handlers exactly once.
 * Returns an unregister function for clean teardown in tests.
 */
export function registerIslandIpc(deps: RegisterDeps): () => void {
  const handlers: Array<{ channel: string }> = [];
  const toastDebouncer = createToastDebouncer({
    showToast: deps.showToast,
    showLightHint: deps.notifyCompletionHint,
  });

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

  handle(TOAST_DEBOUNCE_CHANNELS.speakingFinished, async () => {
    toastDebouncer.onSpeakingFinished();
  });

  handle(TOAST_DEBOUNCE_CHANNELS.toolStarted, async () => {
    toastDebouncer.onToolStarted();
  });

  return (): void => {
    handlers.forEach(({ channel }) => ipcMain.removeHandler(channel));
    toastDebouncer.dispose();
  };
}

export const __test = {
  PositionSchema,
  ToastPayloadSchema,
  ORB_WIDTH,
  ORB_HEIGHT,
  TOAST_DEBOUNCE_MS,
};
