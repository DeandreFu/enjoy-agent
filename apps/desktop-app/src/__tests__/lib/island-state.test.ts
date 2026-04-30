import { describe, expect, it } from "vitest";
import { computeIslandState } from "@/lib/island-state";
import type { VoiceSurfacePresentation } from "@/lib/voice-surface";

const basePresentation = (
  overrides: Partial<VoiceSurfacePresentation> = {},
): VoiceSurfacePresentation => ({
  surfaceState: "idle",
  orbState: "idle",
  stateLabel: "Ready",
  stateDescription: "",
  assistiveLabel: "Ready.",
  actions: {
    canDisconnect: true,
    canMute: true,
    canReviewTranscript: false,
    canRetry: false,
    canDismissFailure: false,
    hasToolConfirmation: false,
  },
  transcriptReview: null,
  clarification: null,
  recovery: null,
  activeConfirmation: null,
  ...overrides,
});

describe("computeIslandState", () => {
  it("returns collapsed phase when idle and no recent intent", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "idle" }),
      lastIntent: null,
      lastIntentAt: null,
      idleSinceMs: 0,
      now: 0,
    });
    expect(result.phase).toBe("collapsed");
    expect(result.opacity).toBe(1);
  });

  it("does not auto-expand when surfaceState transitions to listening", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "listening" }),
      lastIntent: null,
      lastIntentAt: null,
      idleSinceMs: 0,
      now: 1000,
    });
    expect(result.phase).toBe("collapsed");
  });

  it("keeps thinking and speaking as orb-only states until user clicks", () => {
    expect(
      computeIslandState({
        presentation: basePresentation({ surfaceState: "thinking" }),
        lastIntent: null,
        lastIntentAt: null,
        idleSinceMs: 0,
        now: 0,
      }).phase,
    ).toBe("collapsed");
    expect(
      computeIslandState({
        presentation: basePresentation({ surfaceState: "speaking" }),
        lastIntent: null,
        lastIntentAt: null,
        idleSinceMs: 0,
        now: 0,
      }).phase,
    ).toBe("collapsed");
  });

  it("returns expanded-sticky when clarifying", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "clarifying" }),
      lastIntent: null,
      lastIntentAt: null,
      idleSinceMs: 0,
      now: 0,
    });
    expect(result.phase).toBe("expanded-sticky");
    expect(result.autoCollapseAt).toBeNull();
  });

  it("returns expanded-sticky when recovering", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "recovering" }),
      lastIntent: null,
      lastIntentAt: null,
      idleSinceMs: 0,
      now: 0,
    });
    expect(result.phase).toBe("expanded-sticky");
  });

  it("returns expanded-sticky when a tool confirmation is pending", () => {
    const result = computeIslandState({
      presentation: basePresentation({
        surfaceState: "tool",
        actions: {
          canDisconnect: true,
          canMute: true,
          canReviewTranscript: false,
          canRetry: false,
          canDismissFailure: false,
          hasToolConfirmation: true,
        },
      }),
      lastIntent: null,
      lastIntentAt: null,
      idleSinceMs: 0,
      now: 0,
    });
    expect(result.phase).toBe("expanded-sticky");
  });

  it("collapses after 5000ms of idle with no intent", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "idle" }),
      lastIntent: null,
      lastIntentAt: null,
      idleSinceMs: 5000,
      now: 5000,
    });
    expect(result.phase).toBe("collapsed");
  });

  it("stays expanded for 8s after idle returns when user clicked", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "idle" }),
      lastIntent: "click",
      lastIntentAt: 1000,
      idleSinceMs: 1000,
      now: 4000,
    });
    expect(result.phase).toBe("expanded");
    expect(result.autoCollapseAt).toBe(9000);
  });

  it("collapses after 8s have elapsed since the last user click intent", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "idle" }),
      lastIntent: "click",
      lastIntentAt: 1000,
      idleSinceMs: 9000,
      now: 9000,
    });
    expect(result.phase).toBe("collapsed");
  });

  it("collapses immediately on user dismiss intent even when sticky-eligible", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "recovering" }),
      lastIntent: "dismiss",
      lastIntentAt: 1000,
      idleSinceMs: 0,
      now: 1000,
    });
    expect(result.phase).toBe("collapsed");
  });

  it("fades to opacity 0.3 after >=5000ms idle while collapsed", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "idle" }),
      lastIntent: null,
      lastIntentAt: null,
      idleSinceMs: 5000,
      now: 5000,
    });
    expect(result.phase).toBe("collapsed");
    expect(result.opacity).toBe(0.3);
  });

  it("restores opacity to 1 on pointer-enter intent", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "idle" }),
      lastIntent: "pointer-enter",
      lastIntentAt: 6000,
      idleSinceMs: 6000,
      now: 6000,
    });
    expect(result.opacity).toBe(1);
  });

  it("does not fade non-idle voice states even while collapsed", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "speaking" }),
      lastIntent: null,
      lastIntentAt: null,
      idleSinceMs: 9999,
      now: 9999,
    });
    expect(result.opacity).toBe(1);
  });

  it("expands on click intent regardless of surface state", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "idle" }),
      lastIntent: "click",
      lastIntentAt: 100,
      idleSinceMs: 100,
      now: 200,
    });
    expect(result.phase).toBe("expanded");
  });

  it("interrupt intent collapses sticky panels and surfaces interrupted state", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "interrupted" }),
      lastIntent: "interrupt",
      lastIntentAt: 100,
      idleSinceMs: 0,
      now: 200,
    });
    expect(result.phase).toBe("expanded");
  });

  it("returns autoCollapseAt: null while collapsed due to active surfaceState", () => {
    const result = computeIslandState({
      presentation: basePresentation({ surfaceState: "listening" }),
      lastIntent: null,
      lastIntentAt: null,
      idleSinceMs: 0,
      now: 0,
    });
    expect(result.phase).toBe("collapsed");
    expect(result.autoCollapseAt).toBeNull();
  });
});
