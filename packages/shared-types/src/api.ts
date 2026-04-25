import type { DesktopDevice } from "./device.js";
import type { RoomTokenResponse } from "./auth.js";

export type JoinRoomRequest = {
  roomName: string;
  role: "publisher" | "subscriber" | "agent";
};

export type JoinRoomResponse = RoomTokenResponse;

export type RegisterDesktopRequest = {
  id: string;
  userId: string;
  hostname: string;
  platform: "darwin" | "win32" | "linux";
  capabilities: string[];
};

export type RegisterDesktopResponse = {
  ok: true;
  roomToken: string;
};

export type GetOnlineDesktopsResponse = DesktopDevice[];

export type InitiateBridgeRequest = {
  targetDeviceId: string;
};

export type InitiateBridgeResponse = {
  sessionId: string;
  bridgeRoomName: string;
  token: string;
};

export type EndBridgeResponse = {
  ok: true;
};

export type HealthResponse = {
  status: "ok";
  uptime: number;
  redis: "ok" | "error";
};
