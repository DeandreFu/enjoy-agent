import { z } from "zod";

export const BridgeCallRequestSchema = z.object({
  type: z.literal("bridge:call-request"),
  sessionId: z.string(),
  fromUserId: z.string(),
  fromDeviceId: z.string().optional(),
});

export const BridgeCallAcceptedSchema = z.object({
  type: z.literal("bridge:call-accepted"),
  sessionId: z.string(),
  bridgeRoomName: z.string(),
  token: z.string(),
});

export const BridgeCallRejectedSchema = z.object({
  type: z.literal("bridge:call-rejected"),
  sessionId: z.string(),
});

export const BridgeHangupSchema = z.object({
  type: z.literal("bridge:hangup"),
  sessionId: z.string(),
});

export const BridgeToolCallSchema = z.object({
  type: z.literal("bridge:tool-call"),
  callId: z.string(),
  toolName: z.string(),
  params: z.record(z.unknown()),
});

export const BridgeToolResultSchema = z.object({
  type: z.literal("bridge:tool-result"),
  callId: z.string(),
  result: z.unknown(),
  error: z.string().optional(),
});

export const BridgeMessageSchema = z.discriminatedUnion("type", [
  BridgeCallRequestSchema,
  BridgeCallAcceptedSchema,
  BridgeCallRejectedSchema,
  BridgeHangupSchema,
  BridgeToolCallSchema,
  BridgeToolResultSchema,
]);

export type BridgeMessageParsed = z.infer<typeof BridgeMessageSchema>;
