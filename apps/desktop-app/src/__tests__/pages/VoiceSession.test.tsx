import { beforeEach, describe, it, expect, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { VoiceSessionEvent } from "@voiceagent/voice-protocol";
import { VoiceSession } from "../../pages/VoiceSession";
import { mockElectronAPI } from "../setupTests";

const mockState = vi.hoisted(() => ({
  voiceEvents: [
    {
      type: "voice:transcript",
      id: "evt-1b",
      transcript: "帮我总结一下这个项目",
      isFinal: true,
      language: "zh",
      createdAt: 1777359234100,
    },
    {
      type: "voice:message",
      id: "evt-1c",
      role: "user",
      transcript: "帮我总结一下这个项目",
      content: "帮我总结一下这个项目",
      isFinal: true,
      language: "zh",
      createdAt: 1777359234200,
    },
    {
      type: "voice:transcript",
      id: "evt-1",
      transcript: "帮我总结一下这个项目",
      isFinal: true,
      language: "zh",
      createdAt: 1777359234000,
    },
    {
      type: "voice:agent-state",
      id: "evt-2",
      oldState: "listening",
      newState: "thinking",
      createdAt: 1777359235000,
    },
    {
      type: "voice:message",
      id: "evt-3",
      role: "assistant",
      content: "我正在分析当前项目。",
      createdAt: 1777359236000,
    },
  ] as VoiceSessionEvent[],
}));

vi.mock("@/hooks/useDesktopSession", () => ({
  useDesktopSession: () => ({
    connectionStatus: "connected",
    deviceId: "dev-xyz",
    connect: vi.fn(),
    disconnect: vi.fn(),
    voiceEvents: mockState.voiceEvents,
  }),
}));

describe("VoiceSession", () => {
  beforeEach(() => {
    mockState.voiceEvents = mockState.voiceEvents.slice(0, 5);
    vi.clearAllMocks();
    mockElectronAPI.getToolHistory.mockResolvedValue([]);
    mockElectronAPI.getPendingToolConfirmations.mockResolvedValue([]);
    mockElectronAPI.respondToToolConfirmation.mockResolvedValue(true);
    mockElectronAPI.storeGet.mockResolvedValue(null);
  });

  it("passes isActive=true to VoiceOrb when connected", () => {
    render(<VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />);
    expect(screen.getByRole("img", { name: /thinking/i })).toBeInTheDocument();
  });

  it("renders conversation, control, and activity regions", () => {
    render(<VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />);

    expect(screen.getByLabelText("Live voice controls")).toBeInTheDocument();
    expect(screen.getByLabelText("Conversation timeline")).toBeInTheDocument();
    expect(screen.getByLabelText("Activity panel")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /open activity details/i }),
    ).toBeInTheDocument();
  });

  it("shows Disconnect button", () => {
    render(<VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />);
    expect(
      screen.getByRole("button", { name: /disconnect/i }),
    ).toBeInTheDocument();
  });

  it("shows an idle tool history state when no tool entries", () => {
    render(<VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />);
    expect(screen.getByText("No desktop tool calls yet.")).toBeInTheDocument();
  });

  it("shows realtime transcript, agent state, and assistant replies", async () => {
    render(<VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />);

    expect(await screen.findByText("帮我总结一下这个项目")).toBeInTheDocument();
    expect(screen.getByText("我正在分析当前项目。")).toBeInTheDocument();
    expect(screen.getAllByText(/Agent thinking/i).length).toBeGreaterThan(0);
  });

  it("deduplicates duplicate final transcripts and ignores user message echoes", async () => {
    render(<VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />);

    expect(await screen.findAllByText("帮我总结一下这个项目")).toHaveLength(1);
  });

  it("shows clarification prompts as assistant feedback", async () => {
    mockState.voiceEvents = [
      ...mockState.voiceEvents,
      {
        type: "voice:clarification",
        id: "evt-4",
        transcript: "查询下桌面有那些实验",
        confidence: 0.42,
        prompt: "我听到的是「查询下桌面有那些实验」，请确认？",
        createdAt: 1777359237000,
      },
    ];

    render(<VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />);

    expect(
      await screen.findAllByText("我听到的是「查询下桌面有那些实验」，请确认？"),
    ).not.toHaveLength(0);
    expect(screen.getByText(/Clarification 42%/)).toBeInTheDocument();
    expect(screen.getByText("Review transcript")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /use heard text/i })).toBeInTheDocument();
  });

  it("shows interruption and recoverable failure runtime feedback", async () => {
    mockState.voiceEvents = [
      ...mockState.voiceEvents,
      {
        type: "voice:interruption",
        id: "evt-5",
        phase: "vad-confirmed",
        reason: "user_speech",
        createdAt: 1777359238000,
      },
      {
        type: "voice:recoverable-failure",
        id: "evt-6",
        source: "tool",
        messageKey: "tool_failure",
        message: "这个操作遇到了问题，需要你决定怎么处理。",
        retryable: true,
        createdAt: 1777359239000,
      },
    ];

    render(<VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />);

    expect(
      await screen.findByText("Interrupted by user speech"),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("这个操作遇到了问题，需要你决定怎么处理。"),
    ).not.toHaveLength(0);
    expect(screen.getByText("Recoverable tool failure")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /dismiss/i }));
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });

  it("approves pending desktop tool confirmations", async () => {
    mockElectronAPI.getPendingToolConfirmations.mockResolvedValue([
      {
        id: "confirm-1",
        toolName: "write_file",
        riskLevel: "high",
        reason: "Writes content to a workspace file.",
        paramsPreview: '{"path":"notes.md"}',
        createdAt: 1777359234000,
        expiresAt: 1777359264000,
      },
    ]);

    render(<VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />);

    expect(await screen.findByText("Approve Desktop Tool")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /approve/i }));

    expect(mockElectronAPI.respondToToolConfirmation).toHaveBeenCalledWith({
      id: "confirm-1",
      approved: true,
      respondedAt: expect.any(Number),
    });
  });

  it("denies incoming desktop tool confirmations", async () => {
    let confirmationCallback: ((payload: unknown) => void) | null = null;
    mockElectronAPI.onToolConfirmationRequest.mockImplementation((callback) => {
      confirmationCallback = callback;
    });

    render(<VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />);
    await vi.waitFor(() => {
      expect(confirmationCallback).not.toBeNull();
    });

    await act(async () => {
      confirmationCallback?.({
        id: "confirm-2",
        toolName: "delete_file",
        riskLevel: "high",
        reason: "Deletes a workspace file.",
        paramsPreview: '{"path":"notes.md"}',
        createdAt: 1777359234000,
        expiresAt: 1777359264000,
      });
    });

    expect(await screen.findByText("delete_file")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /deny/i }));

    expect(mockElectronAPI.respondToToolConfirmation).toHaveBeenCalledWith({
      id: "confirm-2",
      approved: false,
      respondedAt: expect.any(Number),
    });
  });
});
