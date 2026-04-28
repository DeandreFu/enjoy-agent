import { app, BrowserWindow, session, systemPreferences } from "electron";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { registerIpcHandlers } from "./main/ipc.js";
import {
  initLiveKitManager,
  destroyLiveKitManager,
} from "./main/livekit.manager.js";
import { handleBridgeCallRequest } from "./main/bridge.handler.js";
import { startLogBridge } from "./debug/log-bridge.js";
import { createPermissionHandler } from "./main/permissions.js";
import { IPC } from "@voiceagent/shared-types";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

process.env["APP_ROOT"] = path.join(__dirname, "..");

export const VITE_DEV_SERVER_URL = process.env["VITE_DEV_SERVER_URL"];
export const MAIN_DIST = path.join(process.env["APP_ROOT"], "dist-electron");
export const RENDERER_DIST = path.join(process.env["APP_ROOT"], "dist");

process.env["VITE_PUBLIC"] = VITE_DEV_SERVER_URL
  ? path.join(process.env["APP_ROOT"], "public")
  : RENDERER_DIST;

let win: BrowserWindow | null = null;

function createWindow(): void {
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: path.join(process.env["VITE_PUBLIC"] ?? "", "electron-vite.svg"),
    webPreferences: {
      preload: path.join(__dirname, "preload.mjs"),
      // Security: nodeIntegration disabled, contextIsolation enabled
      nodeIntegration: false,
      contextIsolation: true,
    },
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

  // Init LiveKit manager: tells renderer to connect once loaded
  initLiveKitManager(win);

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
  destroyLiveKitManager();
  if (process.platform !== "darwin") {
    app.quit();
    win = null;
  }
});

// Suppress "unused" import warning — IPC is used transitively via registerIpcHandlers
void IPC;
