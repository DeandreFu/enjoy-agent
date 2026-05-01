/**
 * scripts/debug/log-schema.ts
 *
 * The single source of truth for the unified NDJSON log line schema used by
 * every AI debug harness producer (Electron main + renderer, agent worker,
 * api-gateway, LiveKit/model-service collectors, harness orchestrator, doctor).
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Unified NDJSON log substrate".
 */

import { z } from "zod";

export const LogLevelSchema = z.enum(["debug", "info", "warn", "error"]);
export type LogLevel = z.infer<typeof LogLevelSchema>;

export const LogSourceSchema = z.enum([
  "main",
  "renderer",
  "agent",
  "api-gateway",
  "livekit",
  "whisper-api",
  "fish-speech-api",
  "chromium",
  "doctor",
  "harness",
]);
export type LogSource = z.infer<typeof LogSourceSchema>;

export const PerceivedLatencyMilestonePayloadSchema = z.object({
  userSpeechEndMs: z.number().nonnegative().nullable(),
  firstUiFeedbackMs: z.number().nonnegative().nullable(),
  assistantSpeakingStartMs: z.number().nonnegative().nullable(),
  firstTtsChunkMs: z.number().nonnegative().nullable(),
  firstRendererPlaybackMs: z.number().nonnegative().nullable(),
});
export type PerceivedLatencyMilestonePayload = z.infer<
  typeof PerceivedLatencyMilestonePayloadSchema
>;

export const LogLineSchema = z.object({
  ts: z.string().min(1),
  level: LogLevelSchema,
  source: LogSourceSchema,
  runId: z.string().min(1),
  event: z.string().min(1),
  correlationId: z.string().min(1).optional(),
  payload: z.unknown().optional(),
});

export type LogLine = z.infer<typeof LogLineSchema>;
