import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  session,
  systemPreferences,
} from "electron";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { registerIpcHandlers } from "./main/ipc.js";
import { handleBridgeCallRequest } from "./main/bridge.handler.js";
import { startLogBridge } from "./debug/log-bridge.js";
import { createPermissionHandler } from "./main/permissions.js";
import {
  loadIslandPosition,
  registerIslandIpc,
  saveIslandPosition,
} from "./main/island.ipc.js";
import { IPC } from "@voiceagent/shared-types";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

process.env["APP_ROOT"] = path.join(__dirname, "..");

export const VITE_DEV_SERVER_URL = process.env["VITE_DEV_SERVER_URL"];
export const MAIN_DIST = path.join(process.env["APP_ROOT"], "dist-electron");
export const RENDERER_DIST = path.join(process.env["APP_ROOT"], "dist");

process.env["VITE_PUBLIC"] = VITE_DEV_SERVER_URL
  ? path.join(process.env["APP_ROOT"], "public")
  : RENDERER_DIST;

const ORB_WIDTH = 360;
const ORB_HEIGHT = 360;
const DEFAULT_ISLAND_HOTKEY = "CommandOrControl+Shift+Space";
const FALLBACK_ISLAND_HOTKEY = "Alt+Shift+Space";
const TOAST_WIDTH = 360;
const TOAST_HEIGHT = 72;
const TOAST_OFFSET = 8;

let win: BrowserWindow | null = null;
let consoleWindow: BrowserWindow | null = null;
let toastWindow: BrowserWindow | null = null;
let toastPayload: { title: string; detail?: string } = { title: "任务完成" };

function toggleOrbVisibility(): void {
  if (!win) return;
  if (win.isVisible()) {
    win.hide();
    return;
  }
  win.showInactive();
}

function registerIslandHotkey(): void {
  const configuredHotkey =
    process.env["VOICE_ISLAND_HOTKEY"] ?? DEFAULT_ISLAND_HOTKEY;
  const registered = globalShortcut.register(
    configuredHotkey,
    toggleOrbVisibility,
  );
  if (!registered && configuredHotkey !== FALLBACK_ISLAND_HOTKEY) {
    globalShortcut.register(FALLBACK_ISLAND_HOTKEY, toggleOrbVisibility);
  }
}

async function openConsoleWindow(): Promise<void> {
  if (consoleWindow && !consoleWindow.isDestroyed()) {
    consoleWindow.show();
    consoleWindow.focus();
    return;
  }

  consoleWindow = new BrowserWindow({
    width: 1024,
    height: 720,
    minWidth: 820,
    minHeight: 560,
    title: "VoiceAgent Console",
    webPreferences: {
      preload: path.join(__dirname, "preload.mjs"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  consoleWindow.on("closed", () => {
    consoleWindow = null;
  });

  if (VITE_DEV_SERVER_URL) {
    await consoleWindow.loadURL(`${VITE_DEV_SERVER_URL}/console.html`);
  } else {
    await consoleWindow.loadFile(path.join(RENDERER_DIST, "console.html"));
  }
}

async function showToastWindow(payload: {
  title: string;
  detail?: string;
}): Promise<void> {
  toastPayload = payload;
  if (toastWindow && !toastWindow.isDestroyed()) {
    toastWindow.destroy();
  }

  const [orbX, orbY] = win?.getPosition() ?? [0, 0];
  toastWindow = new BrowserWindow({
    width: TOAST_WIDTH,
    height: TOAST_HEIGHT,
    x: orbX,
    y: Math.max(0, orbY - TOAST_HEIGHT - TOAST_OFFSET),
    frame: false,
    transparent: true,
    resizable: false,
    focusable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.mjs"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  toastWindow.on("closed", () => {
    toastWindow = null;
  });

  if (VITE_DEV_SERVER_URL) {
    await toastWindow.loadURL(`${VITE_DEV_SERVER_URL}/toast.html`);
  } else {
    await toastWindow.loadFile(path.join(RENDERER_DIST, "toast.html"));
  }
}

function createWindow(): void {
  const position = loadIslandPosition();
  win = new BrowserWindow({
    width: ORB_WIDTH,
    height: ORB_HEIGHT,
    x: position.x,
    y: position.y,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.mjs"),
      // Security: nodeIntegration disabled, contextIsolation enabled
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // Persist position when the user drags the orb.
  let movePersistTimer: NodeJS.Timeout | null = null;
  win.on("move", () => {
    if (!win) return;
    const [x, y] = win.getPosition();
    if (movePersistTimer) clearTimeout(movePersistTimer);
    movePersistTimer = setTimeout(() => saveIslandPosition({ x, y }), 400);
  });

  if (VITE_DEV_SERVER_URL) {
    void win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    void win.loadFile(path.join(RENDERER_DIST, "index.html"));
  }
}

app.whenReady().then(() => {
  // Initialise the AI debug log bridge before the renderer loads so the
  // very first console line is captured. No-op if DEBUG_RUN_ID is unset.
  startLogBridge(process.env["APP_ROOT"] ?? __dirname);

  // Grant microphone (and speaker) access to the renderer. Electron does NOT
  // auto-prompt for media permissions like a browser; without these handlers
  // navigator.mediaDevices.getUserMedia silently fails and no OS prompt
  // appears. We restrict approval to the dev server / packaged file origin.
  //
  // Production code path is identical to debug; the DEBUG_FAKE_MEDIA branch
  // sits inside the same handler instance so the spec/production handler
  // is exercised in tests.
  const permissionHandler = createPermissionHandler({
    fakeMedia: process.env["DEBUG_FAKE_MEDIA"] === "1",
  });
  session.defaultSession.setPermissionRequestHandler(
    (_webContents, permission, callback) => {
      callback(permissionHandler.shouldGrant(permission));
    },
  );
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) =>
    permissionHandler.shouldGrant(permission),
  );

  // On macOS the OS itself gates microphone access; ask once at startup.
  if (process.platform === "darwin") {
    void systemPreferences.askForMediaAccess("microphone");
  }

  createWindow();

  if (!win) return;

  // Register all IPC handlers, passing a getter for the current window
  registerIpcHandlers(() => win);

  // Floating-island IPC: hard-stop interrupt, position persistence, console + toast.
  // Console + toast windows are not implemented in this slice; placeholders log a hint.
  registerIslandIpc({
    getOrbWindow: () => win,
    notifyRendererInterrupt: () => {
      if (win) win.webContents.send("island:execute-interrupt");
    },
    notifyCompletionHint: () => {
      if (win) win.webContents.send("island:completion-hint");
    },
    openConsoleWindow,
    showToast: showToastWindow,
  });

  ipcMain.handle("toast:get-payload", () => toastPayload);
  ipcMain.handle(
    "toast:dismiss",
    async (_event, payload: { openConsole: boolean }) => {
      if (toastWindow && !toastWindow.isDestroyed()) toastWindow.destroy();
      if (payload.openConsole) await openConsoleWindow();
    },
  );

  registerIslandHotkey();

  // Forward bridge call-request events from renderer to bridge handler
  win.webContents.on(
    "ipc-message",
    (_event: Electron.Event, channel: string, ...args: unknown[]) => {
      if (channel === "bridge:call-request" && win) {
        handleBridgeCallRequest(
          win,
          args[0] as { sessionId: string; fromUserId: string },
        );
      }
    },
  );

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
    win = null;
  }
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

// Suppress "unused" import warning — IPC is used transitively via registerIpcHandlers
void IPC;
