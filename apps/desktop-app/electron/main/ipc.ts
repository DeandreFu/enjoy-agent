import { BrowserWindow, ipcMain } from "electron";
import Store from "electron-store";
import { IPC } from "@voiceagent/shared-types";
import {
  executeTool,
  getPendingToolConfirmations,
  getRecentExecutions,
  respondToToolConfirmation,
} from "./tool.executor.js";
import { registerDevice, handleConnected } from "./livekit.manager.js";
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

  ipcMain.handle("tool:confirmations:list", () => {
    return getPendingToolConfirmations();
  });

  ipcMain.handle(
    IPC.TOOL_CONFIRM,
    (
      _event,
      response: { id: string; approved: boolean; respondedAt?: number },
    ) => {
      return respondToToolConfirmation(response);
    },
  );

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
    // The renderer owns the browser WebRTC Room lifecycle. LiveKit's client
    // handles transient reconnects internally; main must not schedule a second
    // renderer connection path after an intentional UI disconnect.
  });

  // Forward bridge call-request from renderer to renderer (main acts as relay).
  // The renderer receives the data message from LiveKit and sends it here;
  // main rebroadcasts it as BRIDGE_INCOMING so App.tsx and useBridgeIncoming
  // can show the IncomingCall screen.
  ipcMain.on(
    "bridge:call-request",
    (_event, payload: { sessionId: string; fromUserId: string }) => {
      const win = getWin();
      if (win) {
        win.webContents.send(IPC.BRIDGE_INCOMING, {
          type: "call-request",
          sessionId: payload.sessionId,
          fromUserId: payload.fromUserId,
        });
      }
    },
  );

  // --- Device registration (renderer provides auth token, returns LiveKit room token) ---
  ipcMain.handle("device:register", async (_event, authToken: string) => {
    return await registerDevice(authToken);
  });
}
