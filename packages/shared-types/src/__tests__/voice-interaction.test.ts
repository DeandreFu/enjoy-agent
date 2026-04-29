import { describe, expect, it } from "vitest";
import {
  AUDIO,
  DOMAIN_VOCABULARY,
  VOICE_CONFIDENCE,
  VOICE_INTERACTION_STATES,
  VOICE_RECOVERY_MESSAGES,
} from "../index.js";

describe("voice interaction shared constants", () => {
  it("defines confidence thresholds for transcript gating", () => {
    expect(VOICE_CONFIDENCE.DEFAULT_THRESHOLD).toBeGreaterThan(0);
    expect(VOICE_CONFIDENCE.DEFAULT_THRESHOLD).toBeLessThan(1);
    expect(VOICE_CONFIDENCE.CONFIRM_ON_LOW_CONFIDENCE).toBe(true);
  });

  it("defines audio thresholds for turn-taking and interruption", () => {
    expect(AUDIO.BARGE_IN_ENERGY_THRESHOLD).toBeGreaterThan(0);
    expect(AUDIO.BARGE_IN_MIN_DURATION_MS).toBeGreaterThan(0);
    expect(AUDIO.VAD_SILENCE_THRESHOLD_MS).toBeGreaterThan(0);
    expect(AUDIO.VAD_SPEECH_PAD_MS).toBeGreaterThan(0);
  });

  it("includes domain vocabulary for mixed Chinese-English voice commands", () => {
    expect(DOMAIN_VOCABULARY).toContain("LiveKit");
    expect(DOMAIN_VOCABULARY).toContain("Supabase");
    expect(DOMAIN_VOCABULARY).toContain("TypeScript");
  });

  it("defines stable interaction states for UI and protocol events", () => {
    expect(VOICE_INTERACTION_STATES).toContain("holding");
    expect(VOICE_INTERACTION_STATES).toContain("clarifying");
    expect(VOICE_INTERACTION_STATES).toContain("interrupted");
    expect(VOICE_INTERACTION_STATES).toContain("recovering");
  });

  it("defines user-facing recovery messages for voice pipeline failures", () => {
    expect(VOICE_RECOVERY_MESSAGES.stt_timeout).toContain("声音");
    expect(VOICE_RECOVERY_MESSAGES.tool_failure).toContain("操作");
    expect(VOICE_RECOVERY_MESSAGES.network_disconnect).toContain("连接");
  });
});
