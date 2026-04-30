import type {
  ToolAuditEntry,
  ToolConfirmationRequest,
} from "@voiceagent/voice-protocol";

// Type declarations for window.electronAPI (exposed via contextBridge in preload.ts)
export interface ElectronAPI {
  // Device
  getDeviceId: () => Promise<string>;
  registerDevice: (authToken: string, deviceName?: string) => Promise<string>;

  // Workspace file access
  readFile: (filePath: string) => Promise<string>;
  listFiles: (directory?: string) => Promise<ListFilesResult>;

  // Tool execution (AI-driven, goes through confirmation dialogs)
  executeTool: (
    toolName: string,
    params: Record<string, unknown>,
  ) => Promise<unknown>;
  getToolHistory: (limit?: number) => Promise<ToolAuditEntry[]>;
  getPendingToolConfirmations: () => Promise<ToolConfirmationRequest[]>;
  respondToToolConfirmation: (response: {
    id: string;
    approved: boolean;
    respondedAt?: number;
  }) => Promise<boolean>;

  // Event listeners (main → renderer)
  onBridgeIncoming: (
    callback: (payload: BridgeIncomingPayload) => void,
  ) => void;
  onToolConfirmationRequest: (
    callback: (payload: ToolConfirmationRequest) => void,
  ) => void;
  onVoiceStatus: (callback: (status: string) => void) => void;
  onLiveKitConnect: (
    callback: (info: { deviceId: string; apiUrl: string }) => void,
  ) => void;
  onIslandInterruptRequest: (callback: () => void) => void;
  onIslandCompletionHint: (callback: () => void) => void;

  // Lifecycle notifications (renderer → main)
  notifyLiveKitConnected: () => void;
  notifyLiveKitDisconnected: () => void;
  sendBridgeCallRequest: (payload: {
    sessionId: string;
    fromUserId: string;
  }) => void;

  // Bridge call actions
  acceptBridge: (sessionId: string) => Promise<void>;
  rejectBridge: (sessionId: string) => Promise<void>;
  endBridge: (sessionId: string) => Promise<void>;

  // electron-store persistence
  storeSet: (key: string, value: string) => Promise<void>;
  storeGet: (key: string) => Promise<string | null>;

  // Debug logging bridge
  debugLog: (level: string, event: string, payload: unknown) => void;

  // Floating-island IPC (orb window). Each call returns void on success;
  // payload validation happens in main and rejection surfaces as a thrown error.
  island: {
    expand: () => Promise<void>;
    collapse: () => Promise<void>;
    interrupt: () => Promise<void>;
    setPosition: (position: { x: number; y: number }) => Promise<void>;
    openConsole: () => Promise<void>;
    showToast: (payload: { title: string; detail?: string }) => Promise<void>;
    notifySpeakingFinished: () => Promise<void>;
    notifyToolStarted: () => Promise<void>;
  };
}

export type BridgeIncomingPayload =
  | { type: "call-request"; sessionId: string; fromUserId: string }
  | { type: "accepted"; sessionId: string }
  | { type: "rejected"; sessionId: string }
  | { type: "ended"; sessionId: string };

export type ToolExecution = ToolAuditEntry;

export type ListFilesResult = {
  directory: string;
  totalEntries: number;
  entries: Array<{ name: string; isDirectory: boolean }>;
  omittedEntries: number;
  truncated: boolean;
};

declare global {
  interface Window {
    electronAPI: ElectronAPI;
    toastAPI: {
      getPayload: () => Promise<{ title: string; detail?: string }>;
      dismiss: (payload: { openConsole: boolean }) => Promise<void>;
    };
  }
}
