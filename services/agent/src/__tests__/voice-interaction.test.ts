import { describe, expect, it } from "vitest";
import {
  buildRecognitionContext,
  createClarificationPrompt,
  createRecoverableFailureEvent,
  evaluateTranscriptForPlanning,
  shouldHoldForMoreSpeech,
} from "../voice-interaction.js";

describe("buildRecognitionContext", () => {
  it("combines domain vocabulary, tool names, workspace terms, and task context", () => {
    const context = buildRecognitionContext({
      toolNames: ["desktop_list_files", "desktop_search_workspace"],
      workspaceTerms: ["enjoy-agent", "LiveKit"],
      activeTask: "检查 bridge call dispatch",
    });

    expect(context).toContain("LiveKit");
    expect(context).toContain("Supabase");
    expect(context).toContain("desktop_list_files");
    expect(context).toContain("enjoy-agent");
    expect(context).toContain("检查 bridge call dispatch");
  });
});

describe("evaluateTranscriptForPlanning", () => {
  it("blocks low-confidence transcripts before planning", () => {
    const result = evaluateTranscriptForPlanning({
      transcript: "查询下桌面有那些实验",
      confidence: 0.42,
      threshold: 0.75,
    });

    expect(result.action).toBe("clarify");
    expect(result.prompt).toContain("查询下桌面有那些实验");
  });

  it("allows high-confidence complete transcripts", () => {
    const result = evaluateTranscriptForPlanning({
      transcript: "查询下桌面有哪些文件",
      confidence: 0.91,
      threshold: 0.75,
    });

    expect(result.action).toBe("proceed");
  });

  it("treats zero confidence from STT as unknown rather than low confidence", () => {
    const result = evaluateTranscriptForPlanning({
      transcript: "查询下桌面有哪些文件",
      confidence: 0,
      threshold: 0.75,
    });

    expect(result.action).toBe("proceed");
  });

  it("holds underspecified tool-oriented transcripts", () => {
    const result = evaluateTranscriptForPlanning({
      transcript: "帮我处理一下这些文件",
      confidence: 0.91,
      threshold: 0.75,
    });

    expect(result.action).toBe("hold");
  });
});

describe("shouldHoldForMoreSpeech", () => {
  it("holds for filler endings and incomplete commands", () => {
    expect(shouldHoldForMoreSpeech("帮我查一下项目里面 嗯")).toBe(true);
    expect(shouldHoldForMoreSpeech("帮我看一下")).toBe(true);
  });

  it("does not hold complete scoped commands", () => {
    expect(
      shouldHoldForMoreSpeech("帮我查一下项目里面 bridge call 怎么处理的"),
    ).toBe(false);
  });
});

describe("voice event helpers", () => {
  it("creates a clarification prompt", () => {
    expect(createClarificationPrompt("查询下桌面有那些实验")).toBe(
      "我听到的是「查询下桌面有那些实验」，请确认？",
    );
  });

  it("creates recoverable failure events with stable message keys", () => {
    const event = createRecoverableFailureEvent({
      source: "tool",
      messageKey: "tool_failure",
      retryable: true,
      createdAt: 1777359236400,
    });

    expect(event).toMatchObject({
      type: "voice:recoverable-failure",
      source: "tool",
      messageKey: "tool_failure",
      retryable: true,
    });
    expect(event.message).toContain("操作");
  });
});
