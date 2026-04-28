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

const VoiceEventBaseSchema = z.object({
  id: z.string(),
  createdAt: z.number(),
});

export const VoiceAgentStateSchema = VoiceEventBaseSchema.extend({
  type: z.literal("voice:agent-state"),
  oldState: z.enum([
    "initializing",
    "idle",
    "listening",
    "thinking",
    "speaking",
  ]),
  newState: z.enum([
    "initializing",
    "idle",
    "listening",
    "thinking",
    "speaking",
  ]),
});

export const VoiceUserStateSchema = VoiceEventBaseSchema.extend({
  type: z.literal("voice:user-state"),
  oldState: z.enum(["speaking", "listening", "away"]),
  newState: z.enum(["speaking", "listening", "away"]),
});

export const VoiceTranscriptSchema = VoiceEventBaseSchema.extend({
  type: z.literal("voice:transcript"),
  transcript: z.string(),
  isFinal: z.boolean(),
  language: z.string().nullable(),
});

export const VoiceMessageSchema = VoiceEventBaseSchema.extend({
  type: z.literal("voice:message"),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
});

export const VoiceMetricSchema = VoiceEventBaseSchema.extend({
  type: z.literal("voice:metric"),
  metricType: z.string(),
  label: z.string().optional(),
  durationMs: z.number().optional(),
  audioDurationMs: z.number().optional(),
});

export const VoiceErrorSchema = VoiceEventBaseSchema.extend({
  type: z.literal("voice:error"),
  message: z.string(),
});

export const VoiceSessionEventSchema = z.discriminatedUnion("type", [
  VoiceAgentStateSchema,
  VoiceUserStateSchema,
  VoiceTranscriptSchema,
  VoiceMessageSchema,
  VoiceMetricSchema,
  VoiceErrorSchema,
]);

export type VoiceSessionEvent = z.infer<typeof VoiceSessionEventSchema>;
