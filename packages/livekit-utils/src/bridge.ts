import { Room, DataPacket_Kind } from "livekit-client";
import { BridgeMessageSchema } from "@voiceagent/voice-protocol";
import type { BridgeMessage } from "@voiceagent/shared-types";

export function encodeBridgeMessage(msg: BridgeMessage): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(msg));
}

export function decodeBridgeMessage(data: Uint8Array): BridgeMessage | null {
  try {
    const json = new TextDecoder().decode(data);
    const parsed = BridgeMessageSchema.safeParse(JSON.parse(json));
    return parsed.success ? (parsed.data as BridgeMessage) : null;
  } catch {
    return null;
  }
}

export async function publishBridgeMessage(
  room: Room,
  msg: BridgeMessage,
  destinationIdentities?: string[],
): Promise<void> {
  const data = encodeBridgeMessage(msg);
  const opts = destinationIdentities
    ? { reliable: true, destinationIdentities }
    : { reliable: true };
  await room.localParticipant.publishData(data, opts);
}
