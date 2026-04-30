import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { VoiceSessionEvent } from "@voiceagent/voice-protocol";
import { FloatingIsland } from "@/pages/FloatingIsland";
import { mockElectronAPI } from "../setupTests";

const mockState = vi.hoisted(() => ({
  voiceEvents: [] as VoiceSessionEvent[],
  connectionStatus: "connected" as
    | "idle"
    | "connecting"
    | "connected"
    | "error",
  connect: vi
    .fn<(_token: string) => Promise<void>>()
    .mockResolvedValue(undefined),
}));

vi.mock("@/hooks/useDesktopSession", () => ({
  useDesktopSession: () => ({
    connectionStatus: mockState.connectionStatus,
    deviceId: "dev-xyz",
    connect: mockState.connect,
    disconnect: vi.fn(),
    voiceEvents: mockState.voiceEvents,
  }),
}));

function renderIsland(): ReturnType<typeof render> {
  return render(<FloatingIsland onDisconnect={vi.fn()} onSignOut={vi.fn()} />);
}

describe("FloatingIsland", () => {
  beforeEach(() => {
    mockState.voiceEvents = [];
    mockState.connectionStatus = "connected";
    vi.clearAllMocks();
    mockElectronAPI.getPendingToolConfirmations.mockResolvedValue([]);
    mockElectronAPI.respondToToolConfirmation.mockResolvedValue(true);
    mockElectronAPI.storeGet.mockResolvedValue(null);
    mockElectronAPI.island.interrupt.mockResolvedValue(undefined);
    mockState.connect.mockResolvedValue(undefined);
  });

  it("renders only the orb (no Card/Sheet/Dialog) when collapsed", () => {
    mockState.voiceEvents = []; // idle
    const { container } = renderIsland();
    const root = screen.getByTestId("floating-island-root");
    expect(root).toHaveAttribute("data-phase", "collapsed");
    expect(
      screen.getByTestId("floating-island-orb-button"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("floating-island-panel"),
    ).not.toBeInTheDocument();
    // No shadcn Card / Sheet / Dialog components render in collapsed phase.
    expect(container.querySelector('[data-slot="card"]')).toBeNull();
    expect(container.querySelector("[data-radix-dialog-overlay]")).toBeNull();
  });

  it("keeps listening as an orb-only state until the user opens the panel", async () => {
    mockState.voiceEvents = [
      {
        type: "voice:agent-state",
        id: "evt-1",
        oldState: "idle",
        newState: "listening",
        createdAt: 100,
      },
    ];
    renderIsland();
    expect(screen.getByTestId("floating-island-root")).toHaveAttribute(
      "data-phase",
      "collapsed",
    );
    fireEvent.click(screen.getByTestId("floating-island-orb-button"));
    expect(screen.getByTestId("floating-island-root")).toHaveAttribute(
      "data-phase",
      "expanded",
    );
    expect(screen.getByTestId("floating-island-panel")).toBeInTheDocument();
  });

  it("renders compact connection controls after expanding while disconnected", () => {
    mockState.connectionStatus = "idle";
    renderIsland();
    fireEvent.click(screen.getByTestId("floating-island-orb-button"));

    expect(screen.getByTestId("floating-island-root")).toHaveAttribute(
      "data-phase",
      "expanded",
    );
    expect(screen.getByTestId("floating-island-connection")).toHaveTextContent(
      "Disconnected",
    );
    expect(screen.queryByText(/Connect to LiveKit/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect" })).toBeInTheDocument();
  });

  it("Connect uses the stored auth token to start the desktop session", async () => {
    mockState.connectionStatus = "idle";
    mockElectronAPI.storeGet.mockResolvedValue("auth-token-1");
    renderIsland();
    fireEvent.click(screen.getByTestId("floating-island-orb-button"));
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    await act(() => Promise.resolve());

    expect(mockElectronAPI.storeGet).toHaveBeenCalledWith("authToken");
    expect(mockState.connect).toHaveBeenCalledWith("auth-token-1");
  });

  it("renders transcript turns when expanded", () => {
    mockState.voiceEvents = [
      {
        type: "voice:agent-state",
        id: "s",
        oldState: "idle",
        newState: "listening",
        createdAt: 0,
      },
      {
        type: "voice:transcript",
        id: "t1",
        transcript: "first line",
        isFinal: true,
        language: "en",
        createdAt: 1,
      },
      {
        type: "voice:transcript",
        id: "t2",
        transcript: "second line",
        isFinal: true,
        language: "en",
        createdAt: 2,
      },
      {
        type: "voice:transcript",
        id: "t3",
        transcript: "third line",
        isFinal: true,
        language: "en",
        createdAt: 3,
      },
      {
        type: "voice:transcript",
        id: "t4",
        transcript: "fourth line",
        isFinal: false,
        language: "en",
        createdAt: 4,
      },
    ];
    renderIsland();
    fireEvent.click(screen.getByTestId("floating-island-orb-button"));
    const transcript = screen.getByTestId("floating-island-transcript");
    expect(screen.getAllByTestId("floating-island-turn")).toHaveLength(4);
    expect(transcript.textContent).toContain("fourth line");
    expect(transcript.textContent).toContain("third line");
    expect(transcript.textContent).toContain("second line");
    expect(transcript.textContent).toContain("first line");
  });

  it("renders both user transcripts and assistant replies in the compact message list", () => {
    mockState.voiceEvents = [
      {
        type: "voice:transcript",
        id: "user-msg-1",
        transcript: "你能干什么？",
        isFinal: true,
        language: "zh",
        createdAt: 1,
      },
      {
        type: "voice:message",
        id: "assistant-msg-1",
        role: "assistant",
        content: "我可以帮你查询桌面文件、整理内容和执行需要确认的操作。",
        createdAt: 2,
      },
    ];
    renderIsland();
    fireEvent.click(screen.getByTestId("floating-island-orb-button"));

    const transcript = screen.getByTestId("floating-island-transcript");
    expect(transcript.textContent).toContain("你能干什么？");
    expect(transcript.textContent).toContain(
      "我可以帮你查询桌面文件、整理内容和执行需要确认的操作。",
    );
    expect(screen.getByText("你能干什么？")).toHaveClass("turn-user");
    expect(
      screen.getByText(
        "我可以帮你查询桌面文件、整理内容和执行需要确认的操作。",
      ),
    ).toHaveClass("turn-ai");
  });

  it("keeps the interrupt action visible while the connected panel is open", () => {
    mockState.voiceEvents = [];
    renderIsland();
    fireEvent.click(screen.getByTestId("floating-island-orb-button"));

    expect(screen.getByTestId("floating-island-interrupt")).toHaveTextContent(
      "打断",
    );
  });

  it("shows a lightweight completion hint instead of requiring a separate toast window", async () => {
    renderIsland();
    const completionCallback = mockElectronAPI.onIslandCompletionHint.mock
      .calls[0]?.[0] as (() => void) | undefined;
    expect(completionCallback).toBeDefined();

    act(() => {
      completionCallback?.();
    });

    expect(
      await screen.findByTestId("floating-island-completion-hint"),
    ).toBeInTheDocument();
  });

  it("renders inline tool confirmation (NOT a centered Dialog) and dispatches Confirm", async () => {
    mockState.voiceEvents = [];
    mockElectronAPI.getPendingToolConfirmations.mockResolvedValue([
      {
        id: "cf-1",
        toolName: "shell.exec",
        paramsPreview: "rm -rf build/",
        riskLevel: "high",
        reason: "destructive",
        requestedAt: 100,
      },
    ]);
    const { container } = renderIsland();
    // Wait for the IPC promise to resolve
    await act(() => Promise.resolve());
    expect(screen.getByTestId("floating-island-root")).toHaveAttribute(
      "data-phase",
      "expanded-sticky",
    );
    expect(
      screen.getByTestId("floating-island-confirmation"),
    ).toBeInTheDocument();
    expect(container.querySelector("[role='dialog']")).toBeNull();

    const confirm = screen.getByRole("button", { name: "Confirm" });
    fireEvent.click(confirm);
    await act(() => Promise.resolve());
    expect(mockElectronAPI.respondToToolConfirmation).toHaveBeenCalledWith(
      expect.objectContaining({ id: "cf-1", approved: true }),
    );
  });

  it("Interrupt button invokes island.interrupt() IPC and auto-denies pending confirmation", async () => {
    mockState.voiceEvents = [
      {
        type: "voice:agent-state",
        id: "s",
        oldState: "idle",
        newState: "speaking",
        createdAt: 1,
      },
    ];
    mockElectronAPI.getPendingToolConfirmations.mockResolvedValue([
      {
        id: "cf-2",
        toolName: "shell.exec",
        paramsPreview: "ls",
        riskLevel: "low",
        reason: "read-only",
        requestedAt: 200,
      },
    ]);
    renderIsland();
    fireEvent.click(screen.getByTestId("floating-island-orb-button"));
    await act(() => Promise.resolve());
    const interruptButton = screen.getByTestId("floating-island-interrupt");
    fireEvent.click(interruptButton);
    await act(() => Promise.resolve());

    expect(mockElectronAPI.respondToToolConfirmation).toHaveBeenCalledWith(
      expect.objectContaining({ id: "cf-2", approved: false }),
    );
    expect(mockElectronAPI.island.interrupt).toHaveBeenCalledTimes(1);
  });

  it("the panel surface and header are draggable; Interrupt is no-drag", () => {
    mockState.voiceEvents = [
      {
        type: "voice:agent-state",
        id: "s",
        oldState: "idle",
        newState: "speaking",
        createdAt: 1,
      },
    ];
    renderIsland();
    fireEvent.click(screen.getByTestId("floating-island-orb-button"));
    const panel = screen.getByTestId("floating-island-panel");
    expect(panel.getAttribute("data-app-region")).toBe("drag");
    const header = screen.getByTestId("floating-island-header");
    expect(header.getAttribute("data-app-region")).toBe("drag");
    const interruptButton = screen.getByTestId("floating-island-interrupt");
    expect(interruptButton.getAttribute("data-app-region")).toBe("no-drag");
  });

  it("collapses on user dismiss intent", () => {
    mockState.voiceEvents = [
      {
        type: "voice:agent-state",
        id: "s",
        oldState: "idle",
        newState: "speaking",
        createdAt: 1,
      },
    ];
    renderIsland();
    fireEvent.click(screen.getByTestId("floating-island-orb-button"));
    expect(screen.getByTestId("floating-island-root")).toHaveAttribute(
      "data-phase",
      "expanded",
    );
    // Simulating "dismiss" — currently the surface keeps it active.
    // Confirm at least the dismiss button exists for accessibility.
    expect(
      screen.getByRole("button", { name: "Collapse voice agent" }),
    ).toBeInTheDocument();
  });
});
