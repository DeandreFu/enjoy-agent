import { describe, it, expect } from "vitest";
import {
  BridgeMessageSchema,
  BridgeCallRequestSchema,
  BridgeToolCallSchema,
  BridgeToolResultSchema,
  BridgeHangupSchema,
  ToolAuditEntrySchema,
  ToolConfirmationRequestSchema,
  ToolConfirmationResponseSchema,
  ToolResultEnvelopeSchema,
  VoiceClarificationSchema,
  VoiceRecoverableFailureSchema,
  VoiceSessionEventSchema,
} from "../schemas.js";

describe("BridgeCallRequestSchema", () => {
  it("parses a valid call-request message", () => {
    const msg = {
      type: "bridge:call-request",
      sessionId: "sess-1",
      fromUserId: "user-1",
    };
    const result = BridgeCallRequestSchema.safeParse(msg);
    expect(result.success).toBe(true);
  });

  it("rejects missing sessionId", () => {
    const result = BridgeCallRequestSchema.safeParse({
      type: "bridge:call-request",
      fromUserId: "u",
    });
    expect(result.success).toBe(false);
  });
});

describe("BridgeToolCallSchema", () => {
  it("parses a valid tool-call message", () => {
    const msg = {
      type: "bridge:tool-call",
      callId: "call-1",
      toolName: "desktop_read_file",
      params: { path: "src/index.ts" },
    };
    const result = BridgeToolCallSchema.safeParse(msg);
    expect(result.success).toBe(true);
  });
});

describe("BridgeToolResultSchema", () => {
  it("parses a successful result", () => {
    const msg = {
      type: "bridge:tool-result",
      callId: "call-1",
      result: "file content",
    };
    expect(BridgeToolResultSchema.safeParse(msg).success).toBe(true);
  });

  it("parses an error result", () => {
    const msg = {
      type: "bridge:tool-result",
      callId: "call-1",
      result: null,
      error: "File not found",
    };
    expect(BridgeToolResultSchema.safeParse(msg).success).toBe(true);
  });
});

describe("BridgeHangupSchema", () => {
  it("parses a hangup message", () => {
    const msg = { type: "bridge:hangup", sessionId: "sess-1" };
    expect(BridgeHangupSchema.safeParse(msg).success).toBe(true);
  });
});

describe("BridgeMessageSchema (discriminated union)", () => {
  it("dispatches to correct variant by type", () => {
    const msg = { type: "bridge:hangup", sessionId: "sess-42" };
    const result = BridgeMessageSchema.safeParse(msg);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.type).toBe("bridge:hangup");
    }
  });

  it("rejects unknown type", () => {
    const result = BridgeMessageSchema.safeParse({ type: "unknown:msg" });
    expect(result.success).toBe(false);
  });
});

describe("Tool confirmation schemas", () => {
  it("parses pending confirmation requests and responses", () => {
    expect(
      ToolConfirmationRequestSchema.safeParse({
        id: "confirm-1",
        toolName: "run_llm_on_file",
        riskLevel: "high",
        reason: "This tool can send local file content to an LLM.",
        paramsPreview: '{"path":"README.md"}',
        createdAt: 1777359234000,
        expiresAt: 1777359264000,
      }).success,
    ).toBe(true);

    expect(
      ToolConfirmationResponseSchema.safeParse({
        id: "confirm-1",
        approved: true,
        respondedAt: 1777359235000,
      }).success,
    ).toBe(true);
  });

  it("rejects invalid risk levels", () => {
    const result = ToolConfirmationRequestSchema.safeParse({
      id: "confirm-1",
      toolName: "run_llm_on_file",
      riskLevel: "critical",
      reason: "bad risk",
      paramsPreview: "{}",
      createdAt: 1777359234000,
      expiresAt: 1777359264000,
    });

    expect(result.success).toBe(false);
  });
});

describe("ToolResultEnvelopeSchema", () => {
  it("parses bounded speech and full result metadata", () => {
    expect(
      ToolResultEnvelopeSchema.safeParse({
        speech: "Read README.md.",
        fullResult: { preview: "Readme" },
        audit: {
          truncated: true,
          speechTruncated: false,
          fullResultTruncated: true,
          originalFullResultLength: 2400,
          speechBudget: 240,
          fullResultBudget: 1024,
        },
      }).success,
    ).toBe(true);
  });
});

describe("ToolAuditEntrySchema", () => {
  it("parses persisted audit records", () => {
    expect(
      ToolAuditEntrySchema.safeParse({
        id: 1,
        toolName: "list_files",
        riskLevel: "low",
        decision: "allowed",
        auditMode: "summary",
        summary: "Listed 3 entries.",
        params: "{}",
        result: '{"totalEntries":3}',
        error: null,
        timestamp: 1777359234000,
        durationMs: 12,
        truncated: false,
      }).success,
    ).toBe(true);
  });
});

describe("VoiceSessionEventSchema", () => {
  it("parses a final user transcript event", () => {
    const result = VoiceSessionEventSchema.safeParse({
      type: "voice:transcript",
      id: "evt-1",
      transcript: "帮我总结一下当前项目的状态",
      isFinal: true,
      language: "zh",
      confidence: 0.91,
      segments: [
        {
          text: "帮我总结一下当前项目的状态",
          confidence: 0.91,
          avgLogprob: -0.11,
        },
      ],
      createdAt: 1777359234000,
    });

    expect(result.success).toBe(true);
  });

  it("parses an assistant conversation message", () => {
    const result = VoiceSessionEventSchema.safeParse({
      type: "voice:message",
      id: "evt-2",
      role: "assistant",
      content: "我正在查看当前项目状态。",
      createdAt: 1777359235000,
    });

    expect(result.success).toBe(true);
  });

  it("rejects voice events without an id", () => {
    const result = VoiceSessionEventSchema.safeParse({
      type: "voice:agent-state",
      oldState: "listening",
      newState: "thinking",
      createdAt: 1777359236000,
    });

    expect(result.success).toBe(false);
  });

  it("parses a holding agent state", () => {
    const result = VoiceSessionEventSchema.safeParse({
      type: "voice:agent-state",
      id: "evt-holding",
      oldState: "listening",
      newState: "holding",
      createdAt: 1777359236100,
    });

    expect(result.success).toBe(true);
  });

  it("parses a low-confidence clarification prompt", () => {
    const result = VoiceClarificationSchema.safeParse({
      type: "voice:clarification",
      id: "evt-clarify",
      transcript: "查询下桌面有那些实验",
      confidence: 0.42,
      prompt: "我听到的是「查询下桌面有那些实验」，请确认？",
      createdAt: 1777359236200,
    });

    expect(result.success).toBe(true);
  });

  it("parses an interruption event", () => {
    const result = VoiceSessionEventSchema.safeParse({
      type: "voice:interruption",
      id: "evt-interrupt",
      phase: "vad-confirmed",
      reason: "user_speech",
      createdAt: 1777359236300,
    });

    expect(result.success).toBe(true);
  });

  it("parses a recoverable failure event", () => {
    const result = VoiceRecoverableFailureSchema.safeParse({
      type: "voice:recoverable-failure",
      id: "evt-failure",
      source: "tool",
      messageKey: "tool_failure",
      message: "这个操作遇到了问题，需要你决定怎么处理。",
      retryable: true,
      createdAt: 1777359236400,
    });

    expect(result.success).toBe(true);
  });
});
