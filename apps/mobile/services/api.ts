import { supabase } from "./supabase";
import type {
  JoinRoomResponse,
  InitiateBridgeResponse,
  EndBridgeResponse,
} from "@voiceagent/shared-types";

const API_BASE_URL = process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "";

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });

  if (!res.ok) {
    const body = (await res
      .json()
      .catch(() => ({ error: res.statusText }))) as { error?: string };
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

export const api = {
  joinRoom: (roomName: string, role: "publisher" | "subscriber" | "agent") =>
    apiFetch<JoinRoomResponse>("/rooms/join", {
      method: "POST",
      body: JSON.stringify({ roomName, role }),
    }),

  initiateBridge: (targetDeviceId: string) =>
    apiFetch<InitiateBridgeResponse>("/bridge/initiate", {
      method: "POST",
      body: JSON.stringify({ targetDeviceId }),
    }),

  endBridge: (sessionId: string) =>
    apiFetch<EndBridgeResponse>(`/bridge/${sessionId}`, { method: "DELETE" }),
};
