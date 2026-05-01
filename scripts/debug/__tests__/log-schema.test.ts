/**
 * Vitest spec for the unified NDJSON log line schema.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Unified NDJSON log substrate" — every line MUST contain
 *           ts/level/source/runId/event as non-empty strings.
 */

import { describe, expect, it } from "vitest";
import {
  LogLineSchema,
  PerceivedLatencyMilestonePayloadSchema,
} from "../log-schema.js";

describe("LogLineSchema", () => {
  it("accepts a minimal valid line", () => {
    const result = LogLineSchema.safeParse({
      ts: "2026-04-27T12:00:00.000Z",
      level: "info",
      source: "agent",
      runId: "01J0KZ7QABCDEF",
      event: "agent.started",
    });
    expect(result.success).toBe(true);
  });

  it("accepts optional correlationId and payload", () => {
    const result = LogLineSchema.safeParse({
      ts: "2026-04-27T12:00:00.000Z",
      level: "warn",
      source: "renderer",
      runId: "01J0KZ7QABCDEF",
      event: "room.connected",
      correlationId: "desktop:abc-123",
      payload: { duration_ms: 87 },
    });
    expect(result.success).toBe(true);
  });

  it.each(["debug", "info", "warn", "error"] as const)(
    "accepts level=%s",
    (level) => {
      const result = LogLineSchema.safeParse({
        ts: "2026-04-27T12:00:00.000Z",
        level,
        source: "main",
        runId: "01J0KZ7QABCDEF",
        event: "x",
      });
      expect(result.success).toBe(true);
    },
  );

  it("accepts Chromium process stderr as a first-class source", () => {
    const result = LogLineSchema.safeParse({
      ts: "2026-04-27T12:00:00.000Z",
      level: "error",
      source: "chromium",
      runId: "01J0KZ7QABCDEF",
      event: "chromium.stderr",
      payload: { text: "sdp_offer_answer.cc(424) codec collision" },
    });
    expect(result.success).toBe(true);
  });

  it.each(["whisper-api", "fish-speech-api"] as const)(
    "accepts model service source=%s",
    (source) => {
      const result = LogLineSchema.safeParse({
        ts: "2026-04-27T12:00:00.000Z",
        level: "info",
        source,
        runId: "01J0KZ7QABCDEF",
        event: `${source}.line`,
      });
      expect(result.success).toBe(true);
    },
  );

  it("rejects an invalid level", () => {
    const result = LogLineSchema.safeParse({
      ts: "2026-04-27T12:00:00.000Z",
      level: "trace",
      source: "main",
      runId: "01J0KZ7QABCDEF",
      event: "x",
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty required fields", () => {
    const result = LogLineSchema.safeParse({
      ts: "",
      level: "info",
      source: "agent",
      runId: "",
      event: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing required fields", () => {
    const result = LogLineSchema.safeParse({
      ts: "2026-04-27T12:00:00.000Z",
      level: "info",
      source: "agent",
      // runId missing
      event: "agent.started",
    });
    expect(result.success).toBe(false);
  });

  it("accepts perceived-latency milestone payloads", () => {
    const payload = {
      userSpeechEndMs: 0,
      firstUiFeedbackMs: 120,
      assistantSpeakingStartMs: 980,
      firstTtsChunkMs: 1320,
      firstRendererPlaybackMs: null,
    };

    expect(
      PerceivedLatencyMilestonePayloadSchema.safeParse(payload).success,
    ).toBe(true);
    expect(
      LogLineSchema.safeParse({
        ts: "2026-04-30T12:00:00.000Z",
        level: "info",
        source: "harness",
        runId: "01J0KZ7QABCDEF",
        event: "voice.latency.milestones",
        payload,
      }).success,
    ).toBe(true);
  });

  it("rejects negative perceived-latency milestone values", () => {
    const result = PerceivedLatencyMilestonePayloadSchema.safeParse({
      userSpeechEndMs: 0,
      firstUiFeedbackMs: -1,
      assistantSpeakingStartMs: 980,
      firstTtsChunkMs: 1320,
      firstRendererPlaybackMs: null,
    });

    expect(result.success).toBe(false);
  });
});
