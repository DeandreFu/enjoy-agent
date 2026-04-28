import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { VoiceSession } from "../../pages/VoiceSession";

vi.mock("@/hooks/useDesktopSession", () => ({
  useDesktopSession: () => ({
    connectionStatus: "connected",
    deviceId: "dev-xyz",
    connect: vi.fn(),
    disconnect: vi.fn(),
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
    ],
  }),
}));

describe("VoiceSession", () => {
  it("passes isActive=true to VoiceOrb when connected", () => {
    render(<VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />);
    // VoiceOrb renders with the active aria-label when connected
    expect(
      screen.getByRole("img", { name: "Talk to your AI assistant" }),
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
});
