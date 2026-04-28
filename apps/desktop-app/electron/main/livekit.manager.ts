import { BrowserWindow } from "electron";
import os from "os";
import { IPC } from "@voiceagent/shared-types";
import { getDeviceId } from "./device.js";

type BackoffState = {
  attempt: number;
  timer: ReturnType<typeof setTimeout> | null;
  aborted: boolean;
};

const BACKOFF_DELAYS = [1000, 2000, 4000, 8000, 16000, 30000];
// import.meta.env is injected by vite-plugin-electron at build time
const API_GATEWAY_URL =
  (import.meta.env["VITE_API_BASE_URL"] as string | undefined) ?? "";

let state: BackoffState = { attempt: 0, timer: null, aborted: false };

/**
 * Sends a LiveKit connection request to the renderer, which uses livekit-client
 * (browser context) to connect to the desktop:{deviceId} room.
 * Main process cannot use livekit-client (browser WebRTC) directly.
 */
export function initLiveKitManager(win: BrowserWindow): void {
  state = { attempt: 0, timer: null, aborted: false };
  scheduleConnect(win);
}

export function destroyLiveKitManager(): void {
  state.aborted = true;
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
}

function scheduleConnect(win: BrowserWindow): void {
  if (state.aborted) return;

  const deviceId = getDeviceId();
  const apiUrl = API_GATEWAY_URL;

  // Notify renderer to connect to LiveKit room for this device
  // Renderer uses livekit-client (WebRTC capable) to join the room
  win.webContents.once("did-finish-load", () => {
    win.webContents.send(IPC.VOICE_STATUS, "connecting");
    win.webContents.send("livekit:connect", {
      deviceId,
      apiUrl,
    });
  });

  if (win.webContents.isLoading() === false) {
    win.webContents.send(IPC.VOICE_STATUS, "connecting");
    win.webContents.send("livekit:connect", {
      deviceId,
      apiUrl,
    });
  }
}

/**
 * Called by ipc.ts when the renderer reports a disconnect.
 * Implements exponential backoff reconnect.
 */
export function handleDisconnect(win: BrowserWindow): void {
  if (state.aborted) return;

  const delayIndex = Math.min(state.attempt, BACKOFF_DELAYS.length - 1);
  const delay = BACKOFF_DELAYS[delayIndex] ?? 30000;
  state.attempt += 1;

  state.timer = setTimeout(() => {
    if (!state.aborted) {
      scheduleConnect(win);
    }
  }, delay);
}

/**
 * Called by ipc.ts when the renderer reports a successful connection.
 * Resets the backoff counter.
 */
export function handleConnected(): void {
  state.attempt = 0;
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
}

/**
 * Register the device with the API gateway so it appears as online.
 * Called after the renderer obtains a Supabase auth token and sends it here via IPC.
 * Returns the LiveKit room token for the renderer to connect with.
 */
export async function registerDevice(authToken: string): Promise<string> {
  const deviceId = getDeviceId();
  const platform = process.platform as "darwin" | "win32" | "linux";
  const response = await fetch(`${API_GATEWAY_URL}/rooms/desktop/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      id: deviceId,
      hostname: os.hostname(),
      platform,
      capabilities: ["file_read", "file_write", "workspace_search", "run_llm"],
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Device registration failed: ${response.status} ${response.statusText}`,
    );
  }

  const data = (await response.json()) as { ok: boolean; roomToken: string };
  return data.roomToken;
}
