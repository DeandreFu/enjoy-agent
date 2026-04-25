import type { BrowserWindow } from "electron";
import { IPC } from "@voiceagent/shared-types";

type BridgeCallRequest = {
  sessionId: string;
  fromUserId: string;
};

type BridgeState = {
  current: BridgeCallRequest | null;
};

const state: BridgeState = { current: null };

/**
 * Handle an incoming bridge:call-request data message received from LiveKit.
 * Called when the renderer forwards a data message via IPC.
 */
export function handleBridgeCallRequest(
  win: BrowserWindow,
  payload: BridgeCallRequest,
): void {
  state.current = payload;
  win.webContents.send(IPC.BRIDGE_INCOMING, {
    type: "call-request",
    ...payload,
  });
  win.show();
  win.focus();
}

export function clearBridgeCall(): void {
  state.current = null;
}

export function getCurrentCall(): BridgeCallRequest | null {
  return state.current;
}
