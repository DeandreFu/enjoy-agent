import { ipcRenderer, contextBridge } from "electron";
import { IPC } from "@voiceagent/shared-types";

const TOOL_CONFIRMATION_REQUEST_CHANNEL = "tool:confirmation-request";

// Expose a typed, safe API to the renderer process via contextBridge
// nodeIntegration: false, contextIsolation: true — never expose ipcRenderer directly
contextBridge.exposeInMainWorld("electronAPI", {
  // Device
  getDeviceId: (): Promise<string> => ipcRenderer.invoke(IPC.DEVICE_GET_ID),

  // Workspace
  readFile: (filePath: string): Promise<string> =>
    ipcRenderer.invoke(IPC.WORKSPACE_READ, filePath),
  listFiles: (
    directory?: string,
  ): Promise<Array<{ name: string; isDirectory: boolean }>> =>
    ipcRenderer.invoke(IPC.WORKSPACE_LIST, directory),

  // Tool execution (goes through IPC for security + confirmation)
  executeTool: (
    toolName: string,
    params: Record<string, unknown>,
  ): Promise<unknown> => ipcRenderer.invoke(IPC.TOOL_EXECUTE, toolName, params),

  // Tool audit history
  getToolHistory: (limit?: number): Promise<unknown[]> =>
    ipcRenderer.invoke("tool:get-history", limit),

  getPendingToolConfirmations: (): Promise<unknown[]> =>
    ipcRenderer.invoke("tool:confirmations:list"),

  respondToToolConfirmation: (response: {
    id: string;
    approved: boolean;
    respondedAt?: number;
  }): Promise<boolean> => ipcRenderer.invoke(IPC.TOOL_CONFIRM, response),

  // Events from main to renderer
  onBridgeIncoming: (callback: (payload: unknown) => void) => {
    ipcRenderer.on(IPC.BRIDGE_INCOMING, (_event, payload) => callback(payload));
  },

  onToolConfirmationRequest: (callback: (payload: unknown) => void) => {
    ipcRenderer.on(TOOL_CONFIRMATION_REQUEST_CHANNEL, (_event, payload) =>
      callback(payload),
    );
  },

  onVoiceStatus: (callback: (status: string) => void) => {
    ipcRenderer.on(IPC.VOICE_STATUS, (_event, status) =>
      callback(status as string),
    );
  },

  onLiveKitConnect: (
    callback: (info: { deviceId: string; apiUrl: string }) => void,
  ) => {
    ipcRenderer.on("livekit:connect", (_event, info) =>
      callback(info as { deviceId: string; apiUrl: string }),
    );
  },

  onIslandInterruptRequest: (callback: () => void) => {
    ipcRenderer.on("island:execute-interrupt", () => callback());
  },

  onIslandCompletionHint: (callback: () => void) => {
    ipcRenderer.on("island:completion-hint", () => callback());
  },

  // Notify main of LiveKit lifecycle changes
  notifyLiveKitConnected: (): void => {
    ipcRenderer.send("livekit:connected");
  },

  notifyLiveKitDisconnected: (): void => {
    ipcRenderer.send("livekit:disconnected");
  },

  // Forward bridge data messages to main for dialog/routing
  sendBridgeCallRequest: (payload: {
    sessionId: string;
    fromUserId: string;
  }): void => {
    ipcRenderer.send("bridge:call-request", payload);
  },

  // Bridge actions
  acceptBridge: (sessionId: string): Promise<void> =>
    ipcRenderer.invoke(IPC.BRIDGE_ACCEPT, sessionId),
  rejectBridge: (sessionId: string): Promise<void> =>
    ipcRenderer.invoke(IPC.BRIDGE_REJECT, sessionId),
  endBridge: (sessionId: string): Promise<void> =>
    ipcRenderer.invoke(IPC.BRIDGE_END, sessionId),

  // Device registration (renderer provides Supabase JWT, returns LiveKit room token)
  registerDevice: (authToken: string): Promise<string> =>
    ipcRenderer.invoke("device:register", authToken),

  // electron-store persistence (auth token)
  storeSet: (key: string, value: string): Promise<void> =>
    ipcRenderer.invoke("store:set", key, value),
  storeGet: (key: string): Promise<string | null> =>
    ipcRenderer.invoke("store:get", key),

  // AI debug harness: renderer → main NDJSON bridge. No-op when the
  // main process has not initialised the receiving handler (i.e.
  // DEBUG_RUN_ID is unset).
  debugLog: (level: string, event: string, payload: unknown): void => {
    ipcRenderer.send("debug:log", level, event, payload);
  },

  // Floating-island IPC. Each call validates payloads in main; rejection
  // surfaces as a thrown Error in the renderer.
  island: {
    expand: (): Promise<void> => ipcRenderer.invoke("island:expand"),
    collapse: (): Promise<void> => ipcRenderer.invoke("island:collapse"),
    interrupt: (): Promise<void> => ipcRenderer.invoke("island:interrupt"),
    setPosition: (position: { x: number; y: number }): Promise<void> =>
      ipcRenderer.invoke("island:setPosition", position),
    openConsole: (): Promise<void> => ipcRenderer.invoke("island:openConsole"),
    showToast: (payload: { title: string; detail?: string }): Promise<void> =>
      ipcRenderer.invoke("toast:show", payload),
    notifySpeakingFinished: (): Promise<void> =>
      ipcRenderer.invoke("voice:speaking-finished"),
    notifyToolStarted: (): Promise<void> =>
      ipcRenderer.invoke("voice:tool-started"),
  },
});

contextBridge.exposeInMainWorld("toastAPI", {
  getPayload: (): Promise<{ title: string; detail?: string }> =>
    ipcRenderer.invoke("toast:get-payload"),
  dismiss: (payload: { openConsole: boolean }): Promise<void> =>
    ipcRenderer.invoke("toast:dismiss", payload),
});
