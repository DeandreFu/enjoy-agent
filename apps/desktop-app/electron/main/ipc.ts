import { BrowserWindow, ipcMain } from "electron";
import Store from "electron-store";
import { IPC } from "@voiceagent/shared-types";
import { executeTool, getRecentExecutions } from "./tool.executor.js";
import {
  registerDevice,
  handleConnected,
  handleDisconnect,
} from "./livekit.manager.js";
import { getDeviceId } from "./device.js";

const store = new Store<Record<string, string>>();

/**
 * Registers all IPC handlers. Must be called once during app setup.
 * win() returns the current BrowserWindow (may change during lifecycle).
 */
export function registerIpcHandlers(getWin: () => BrowserWindow | null): void {
  // --- electron-store key/value persistence ---
  ipcMain.handle("store:set", (_event, key: string, value: string): void => {
    store.set(key, value);
  });

  ipcMain.handle("store:get", (_event, key: string): string | null => {
    return (store.get(key) as string | undefined) ?? null;
  });

  // --- Device ---
  ipcMain.handle(IPC.DEVICE_GET_ID, (): string => {
    return getDeviceId();
  });

  // --- Workspace ---
  ipcMain.handle(IPC.WORKSPACE_READ, async (_event, filePath: string) => {
    const win = getWin();
    return executeTool("read_file", { path: filePath }, win);
  });

  ipcMain.handle(IPC.WORKSPACE_LIST, async (_event, dir: string = ".") => {
    const win = getWin();
    return executeTool("list_files", { directory: dir }, win);
  });

  // --- Tool execution ---
  ipcMain.handle(
    IPC.TOOL_EXECUTE,
    async (_event, toolName: string, params: Record<string, unknown>) => {
      const win = getWin();
      return executeTool(toolName, params, win);
    },
  );

  // --- Tool audit log ---
  ipcMain.handle("tool:get-history", (_event, limit?: number) => {
    return getRecentExecutions(limit);
  });

  // --- Bridge ---
  ipcMain.handle(IPC.BRIDGE_ACCEPT, async (_event, sessionId: string) => {
    const win = getWin();
    if (win) {
      win.webContents.send(IPC.BRIDGE_INCOMING, {
        type: "accepted",
        sessionId,
      });
    }
  });

  ipcMain.handle(IPC.BRIDGE_REJECT, async (_event, sessionId: string) => {
    const win = getWin();
    if (win) {
      win.webContents.send(IPC.BRIDGE_INCOMING, {
        type: "rejected",
        sessionId,
      });
    }
  });

  ipcMain.handle(IPC.BRIDGE_END, async (_event, sessionId: string) => {
    const win = getWin();
    if (win) {
      win.webContents.send(IPC.BRIDGE_INCOMING, { type: "ended", sessionId });
    }
  });

  // --- LiveKit lifecycle (called from renderer) ---
  ipcMain.on("livekit:connected", () => {
    handleConnected();
  });

  ipcMain.on("livekit:disconnected", () => {
    const win = getWin();
    if (win) {
      handleDisconnect(win);
    }
  });

  // --- Device registration (renderer provides auth token) ---
  ipcMain.handle(
    "device:register",
    async (_event, authToken: string, deviceName?: string) => {
      await registerDevice(authToken, deviceName);
    },
  );
}
