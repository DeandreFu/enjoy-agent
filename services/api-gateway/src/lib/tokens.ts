import { AccessToken } from "livekit-server-sdk";
import type { RoomTokenResponse } from "@voiceagent/shared-types";

export type TokenRole = "publisher" | "subscriber" | "agent";

export async function generateRoomToken(
  roomName: string,
  identity: string,
  role: TokenRole,
): Promise<RoomTokenResponse> {
  const apiKey = process.env["LIVEKIT_API_KEY"];
  const apiSecret = process.env["LIVEKIT_API_SECRET"];
  const livekitUrl = process.env["LIVEKIT_URL"];

  if (!apiKey || !apiSecret || !livekitUrl) {
    throw new Error("Missing LiveKit env vars");
  }

  const at = new AccessToken(apiKey, apiSecret, {
    identity,
    ttl: 3600,
  });

  at.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: role !== "subscriber",
    canSubscribe: true,
  });

  const token = await at.toJwt();
  return { token, url: livekitUrl, roomName };
}
