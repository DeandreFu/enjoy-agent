import { z } from "zod";

const VOICE_INTERACTION_STATES = [
  "initializing",
  "idle",
  "listening",
  "holding",
  "clarifying",
  "thinking",
  "speaking",
  "interrupted",
  "recovering",
] as const;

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

export const ToolRiskLevelSchema = z.enum(["low", "medium", "high"]);
export const ToolConsentRequirementSchema = z.enum(["none", "confirm"]);
export const ToolAuditModeSchema = z.enum(["metadata", "summary", "full"]);

export const ToolConfirmationRequestSchema = z.object({
  id: z.string(),
  toolName: z.string(),
  riskLevel: ToolRiskLevelSchema,
  reason: z.string(),
  paramsPreview: z.string(),
  createdAt: z.number(),
  expiresAt: z.number(),
});

export const ToolConfirmationResponseSchema = z.object({
  id: z.string(),
  approved: z.boolean(),
  respondedAt: z.number().optional(),
});

export const ToolResultEnvelopeSchema = z.object({
  speech: z.string(),
  fullResult: z.unknown(),
  audit: z.object({
    truncated: z.boolean(),
    speechTruncated: z.boolean(),
    fullResultTruncated: z.boolean(),
    originalFullResultLength: z.number().int().nonnegative(),
    speechBudget: z.number().int().positive(),
    fullResultBudget: z.number().int().positive(),
  }),
});

export const ToolAuditEntrySchema = z.object({
  id: z.number().int().positive().optional(),
  toolName: z.string(),
  riskLevel: ToolRiskLevelSchema,
  decision: z.enum(["allowed", "denied", "failed"]),
  auditMode: ToolAuditModeSchema,
  summary: z.string(),
  params: z.string(),
  result: z.string().nullable(),
  error: z.string().nullable(),
  timestamp: z.number(),
  durationMs: z.number().int().nonnegative(),
  truncated: z.boolean(),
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
export type ToolConfirmationRequest = z.infer<
  typeof ToolConfirmationRequestSchema
>;
export type ToolConfirmationResponse = z.infer<
  typeof ToolConfirmationResponseSchema
>;
export type ToolResultEnvelope = z.infer<typeof ToolResultEnvelopeSchema>;
export type ToolAuditEntry = z.infer<typeof ToolAuditEntrySchema>;

const VoiceEventBaseSchema = z.object({
  id: z.string(),
  createdAt: z.number(),
});

const VoiceInteractionStateSchema = z.enum(VOICE_INTERACTION_STATES);

export const VoiceTranscriptSegmentSchema = z.object({
  text: z.string(),
  confidence: z.number().min(0).max(1).optional(),
  avgLogprob: z.number().optional(),
  startMs: z.number().optional(),
  endMs: z.number().optional(),
});

export const VoiceAgentStateSchema = VoiceEventBaseSchema.extend({
  type: z.literal("voice:agent-state"),
  oldState: VoiceInteractionStateSchema,
  newState: VoiceInteractionStateSchema,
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
  confidence: z.number().min(0).max(1).optional(),
  segments: z.array(VoiceTranscriptSegmentSchema).optional(),
});

export const VoiceClarificationSchema = VoiceEventBaseSchema.extend({
  type: z.literal("voice:clarification"),
  transcript: z.string(),
  confidence: z.number().min(0).max(1),
  prompt: z.string(),
});

export const VoiceInterruptionSchema = VoiceEventBaseSchema.extend({
  type: z.literal("voice:interruption"),
  phase: z.enum(["energy-detected", "vad-confirmed", "cancelled"]),
  reason: z.enum(["user_speech", "manual_stop", "new_turn"]),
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

export const VoiceRecoverableFailureSchema = VoiceEventBaseSchema.extend({
  type: z.literal("voice:recoverable-failure"),
  source: z.enum(["stt", "llm", "tts", "network", "gpu", "tool"]),
  messageKey: z.string(),
  message: z.string(),
  retryable: z.boolean(),
});

export const VoiceSessionEventSchema = z.discriminatedUnion("type", [
  VoiceAgentStateSchema,
  VoiceUserStateSchema,
  VoiceTranscriptSchema,
  VoiceClarificationSchema,
  VoiceInterruptionSchema,
  VoiceMessageSchema,
  VoiceMetricSchema,
  VoiceErrorSchema,
  VoiceRecoverableFailureSchema,
]);

export type VoiceSessionEvent = z.infer<typeof VoiceSessionEventSchema>;
