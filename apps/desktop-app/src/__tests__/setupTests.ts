import "@testing-library/jest-dom";
import { vi } from "vitest";

const mockElectronAPI = {
  getDeviceId: vi.fn().mockResolvedValue("test-device-id"),
  onBridgeIncoming: vi.fn(),
  onVoiceStatus: vi.fn(),
  onLiveKitConnect: vi.fn(),
  notifyLiveKitConnected: vi.fn().mockResolvedValue(undefined),
  notifyLiveKitDisconnected: vi.fn().mockResolvedValue(undefined),
  sendBridgeCallRequest: vi.fn().mockResolvedValue(undefined),
  acceptBridge: vi.fn().mockResolvedValue(undefined),
  rejectBridge: vi.fn().mockResolvedValue(undefined),
  readFile: vi.fn().mockResolvedValue(""),
  listFiles: vi.fn().mockResolvedValue([]),
  executeTool: vi.fn().mockResolvedValue({ result: null }),
  getToolHistory: vi.fn().mockResolvedValue([]),
  getPendingToolConfirmations: vi.fn().mockResolvedValue([]),
  respondToToolConfirmation: vi.fn().mockResolvedValue(true),
  onToolConfirmationRequest: vi.fn(),
  registerDevice: vi.fn().mockResolvedValue("test-room-token"),
  storeSet: vi.fn().mockResolvedValue(undefined),
  storeGet: vi.fn().mockResolvedValue(null),
};

Object.defineProperty(window, "electronAPI", {
  value: mockElectronAPI,
  writable: true,
});

export { mockElectronAPI };
