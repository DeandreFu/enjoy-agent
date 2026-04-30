import { describe, expect, it } from "vitest";
import type {
  ToolAuditEntry,
  ToolConfirmationRequest,
  VoiceSessionEvent,
} from "@voiceagent/voice-protocol";
import {
  createVoiceSurfacePresentation,
  formatVoiceActivityLabel,
  getLatestTranscriptReview,
} from "../../lib/voice-surface";
import { voiceSurfaceFixtures } from "../../lib/voice-surface.fixtures";

describe("voice surface presentation helpers", () => {
  it("maps idle and connected states to stable labels and actions", () => {
    const presentation = createVoiceSurfacePresentation({
      connectionStatus: "connected",
      voiceEvents: voiceSurfaceFixtures.idle,
      confirmationRequests: [],
      toolEntries: [],
    });

    expect(presentation.surfaceState).toBe("idle");
    expect(presentation.orbState).toBe("idle");
    expect(presentation.stateLabel).toBe("Ready");
    expect(presentation.actions.canDisconnect).toBe(true);
    expect(presentation.actions.canMute).toBe(true);
  });

  it.each([
    ["listening", "Listening", "listening"],
    ["holding", "Holding", "holding"],
    ["thinking", "Thinking", "thinking"],
    ["speaking", "Speaking", "speaking"],
  ] as const)("maps %s agent events", (fixtureName, label, orbState) => {
    const presentation = createVoiceSurfacePresentation({
      connectionStatus: "connected",
      voiceEvents: voiceSurfaceFixtures[fixtureName],
      confirmationRequests: [],
      toolEntries: [],
    });

    expect(presentation.stateLabel).toBe(label);
    expect(presentation.orbState).toBe(orbState);
  });

  it("prioritizes interruption and exposes non-color state text", () => {
    const presentation = createVoiceSurfacePresentation({
      connectionStatus: "connected",
      voiceEvents: voiceSurfaceFixtures.interruption,
      confirmationRequests: [],
      toolEntries: [],
    });

    expect(presentation.surfaceState).toBe("interrupted");
    expect(presentation.orbState).toBe("interrupted");
    expect(presentation.stateLabel).toBe("Interrupted");
    expect(presentation.stateDescription).toContain("user speech");
  });

  it("surfaces clarification and low-confidence transcript review", () => {
    const presentation = createVoiceSurfacePresentation({
      connectionStatus: "connected",
      voiceEvents: voiceSurfaceFixtures.clarification,
      confirmationRequests: [],
      toolEntries: [],
    });

    expect(presentation.surfaceState).toBe("clarifying");
    expect(presentation.actions.canReviewTranscript).toBe(true);
    expect(presentation.transcriptReview?.needsReview).toBe(true);
    expect(presentation.transcriptReview?.confidenceLabel).toBe(
      "42% confidence",
    );
    expect(presentation.clarification?.prompt).toContain("请确认");
  });

  it("maps protocol clarifying agent state to a stable holding orb", () => {
    const presentation = createVoiceSurfacePresentation({
      connectionStatus: "connected",
      voiceEvents: [
        {
          type: "voice:agent-state",
          id: "clarifying-agent-state",
          oldState: "listening",
          newState: "clarifying",
          createdAt: 1777359234000,
        },
      ],
      confirmationRequests: [],
      toolEntries: [],
    });

    expect(presentation.surfaceState).toBe("clarifying");
    expect(presentation.orbState).toBe("holding");
  });

  it("maps recoverable failures to retry and dismiss availability", () => {
    const presentation = createVoiceSurfacePresentation({
      connectionStatus: "connected",
      voiceEvents: voiceSurfaceFixtures.failure,
      confirmationRequests: [],
      toolEntries: [],
    });

    expect(presentation.surfaceState).toBe("recovering");
    expect(presentation.orbState).toBe("recovering");
    expect(presentation.actions.canRetry).toBe(true);
    expect(presentation.actions.canDismissFailure).toBe(true);
    expect(presentation.recovery?.message).toContain("遇到了问题");
  });

  it("lets newer normal voice activity recover from a transient runtime error", () => {
    const presentation = createVoiceSurfacePresentation({
      connectionStatus: "connected",
      voiceEvents: [
        {
          type: "voice:error",
          id: "runtime-error-1",
          message: "LLM stream closed early",
          createdAt: 100,
        },
        {
          type: "voice:agent-state",
          id: "state-idle-after-error",
          oldState: "speaking",
          newState: "idle",
          createdAt: 200,
        },
      ],
      confirmationRequests: [],
      toolEntries: [],
    });

    expect(presentation.surfaceState).toBe("idle");
    expect(presentation.orbState).toBe("idle");
    expect(presentation.stateLabel).toBe("Ready");
  });

  it("uses user speaking state as immediate listening feedback", () => {
    const presentation = createVoiceSurfacePresentation({
      connectionStatus: "connected",
      voiceEvents: [
        {
          type: "voice:user-state",
          id: "user-speaking-now",
          oldState: "listening",
          newState: "speaking",
          createdAt: 100,
        },
      ],
      confirmationRequests: [],
      toolEntries: [],
    });

    expect(presentation.surfaceState).toBe("listening");
    expect(presentation.orbState).toBe("listening");
  });

  it("uses user turn completion as immediate thinking feedback before agent state arrives", () => {
    const presentation = createVoiceSurfacePresentation({
      connectionStatus: "connected",
      voiceEvents: [
        {
          type: "voice:user-state",
          id: "user-finished-now",
          oldState: "speaking",
          newState: "listening",
          createdAt: 100,
        },
      ],
      confirmationRequests: [],
      toolEntries: [],
    });

    expect(presentation.surfaceState).toBe("thinking");
    expect(presentation.orbState).toBe("thinking");
  });

  it("promotes pending desktop tool confirmation above passive activity", () => {
    const confirmation: ToolConfirmationRequest = {
      id: "confirm-1",
      toolName: "desktop_run_llm_on_file",
      riskLevel: "high",
      reason: "Sends local file content to an LLM.",
      paramsPreview: '{"path":"notes.md"}',
      createdAt: 1777359234000,
      expiresAt: 1777359264000,
    };

    const presentation = createVoiceSurfacePresentation({
      connectionStatus: "connected",
      voiceEvents: voiceSurfaceFixtures.tool,
      confirmationRequests: [confirmation],
      toolEntries: [],
    });

    expect(presentation.surfaceState).toBe("tool");
    expect(presentation.orbState).toBe("thinking");
    expect(presentation.actions.hasToolConfirmation).toBe(true);
    expect(presentation.activeConfirmation?.toolName).toBe(
      "desktop_run_llm_on_file",
    );
  });

  it("keeps tool audit details in activity labels", () => {
    const entry: ToolAuditEntry = {
      id: 1,
      toolName: "desktop_list_files",
      riskLevel: "low",
      decision: "allowed",
      auditMode: "summary",
      summary: "Listed 12 files.",
      params: "{}",
      result: null,
      error: null,
      timestamp: 1777359235000,
      durationMs: 82,
      truncated: false,
    };

    expect(formatVoiceActivityLabel(entry)).toBe(
      "desktop_list_files allowed in 82ms",
    );
  });

  it("selects the latest reviewable transcript detail", () => {
    const events: VoiceSessionEvent[] = [
      ...voiceSurfaceFixtures.listening,
      ...voiceSurfaceFixtures.clarification,
    ];

    expect(getLatestTranscriptReview(events)?.segments).toHaveLength(2);
  });
});
