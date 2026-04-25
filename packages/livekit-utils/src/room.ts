import { Room, RoomOptions, RoomConnectOptions } from "livekit-client";
import { ROOM_PREFIX } from "@voiceagent/shared-types";

export type RoomKind = "session" | "desktop" | "bridge";

export function detectRoomKind(roomName: string): RoomKind | null {
  if (roomName.startsWith(`${ROOM_PREFIX.SESSION}:`)) return "session";
  if (roomName.startsWith(`${ROOM_PREFIX.DESKTOP}:`)) return "desktop";
  if (roomName.startsWith(`${ROOM_PREFIX.BRIDGE}:`)) return "bridge";
  return null;
}

export function createRoom(options?: RoomOptions): Room {
  return new Room(options);
}

export async function connectRoom(
  room: Room,
  url: string,
  token: string,
  options?: RoomConnectOptions,
): Promise<void> {
  await room.connect(url, token, options);
}
