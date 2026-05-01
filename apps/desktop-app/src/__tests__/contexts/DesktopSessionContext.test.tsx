import { useEffect } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, waitFor } from "@testing-library/react";
import {
  DesktopSessionProvider,
  type DesktopSessionContextType,
} from "../../contexts/DesktopSessionContext";
import { useDesktopSession } from "../../hooks/useDesktopSession";
import { mockElectronAPI } from "../setup";

type MockRoomInstance = {
  options: unknown;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  localParticipant: {
    setMicrophoneEnabled: ReturnType<typeof vi.fn>;
    publishData: ReturnType<typeof vi.fn>;
  };
  emit: (event: string, ...args: unknown[]) => void;
};

const liveKitMock = vi.hoisted(() => ({
  instances: [] as MockRoomInstance[],
  shouldRejectConnect: false,
}));

vi.mock("livekit-client", () => {
  type RoomHandler = (...args: unknown[]) => void;

  class MockRoom {
    public options: unknown;

    private handlers = new Map<string, RoomHandler[]>();

    public localParticipant = {
      setMicrophoneEnabled: vi.fn(async (): Promise<void> => {}),
      publishData: vi.fn(async (): Promise<void> => {}),
    };

    public connect = vi.fn(async (): Promise<void> => {
      if (liveKitMock.shouldRejectConnect) {
        throw new Error("connect failed");
      }
      this.emit("connected");
    });

    public disconnect = vi.fn(async (): Promise<void> => {
      this.emit("disconnected");
    });

    public constructor(options: unknown) {
      this.options = options;
      liveKitMock.instances.push(this);
    }

    public on(event: string, handler: RoomHandler): MockRoom {
      const handlers = this.handlers.get(event) ?? [];
      handlers.push(handler);
      this.handlers.set(event, handlers);
      return this;
    }

    public emit(event: string, ...args: unknown[]): void {
      this.handlers.get(event)?.forEach((handler) => handler(...args));
    }
  }

  return {
    Room: MockRoom,
    RoomEvent: {
      Connected: "connected",
      Disconnected: "disconnected",
      TrackSubscribed: "track-subscribed",
      TrackUnsubscribed: "track-unsubscribed",
      DataReceived: "data-received",
    },
    Track: { Kind: { Audio: "audio" } },
    DataPacket_Kind: { RELIABLE: 0 },
  };
});

function SessionProbe({
  onReady,
}: {
  onReady: (session: DesktopSessionContextType) => void;
}): JSX.Element {
  const session = useDesktopSession();

  useEffect(() => {
    onReady(session);
  }, [onReady, session]);

  return <div data-testid="device-id">{session.deviceId}</div>;
}

function renderSessionProbe(): { getSession: () => DesktopSessionContextType } {
  let currentSession: DesktopSessionContextType | null = null;

  render(
    <DesktopSessionProvider>
      <SessionProbe
        onReady={(session) => {
          currentSession = session;
        }}
      />
    </DesktopSessionProvider>,
  );

  return {
    getSession: () => {
      if (!currentSession) throw new Error("Session context not ready");
      return currentSession;
    },
  };
}

describe("DesktopSessionProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    liveKitMock.instances.length = 0;
    liveKitMock.shouldRejectConnect = false;
    mockElectronAPI.getDeviceId.mockResolvedValue("test-device-id");
    mockElectronAPI.registerDevice.mockResolvedValue("test-room-token");
    mockElectronAPI.executeTool.mockResolvedValue([
      { name: "README.md", isDirectory: false },
      { name: "apps", isDirectory: true },
    ]);
    window.localStorage.clear();
  });

  it("coalesces concurrent connect calls into one LiveKit room", async () => {
    const { getSession } = renderSessionProbe();

    await waitFor(() => expect(getSession().deviceId).toBe("test-device-id"));

    await act(async () => {
      const firstConnect = getSession().connect("auth-token");
      const secondConnect = getSession().connect("auth-token");

      await Promise.all([firstConnect, secondConnect]);
    });

    expect(mockElectronAPI.registerDevice).toHaveBeenCalledTimes(1);
    expect(liveKitMock.instances).toHaveLength(1);
    expect(liveKitMock.instances[0]?.connect).toHaveBeenCalledTimes(1);
  });

  it("publishes microphone with RED disabled explicitly", async () => {
    const { getSession } = renderSessionProbe();

    await waitFor(() => expect(getSession().deviceId).toBe("test-device-id"));

    await act(async () => {
      await getSession().connect("auth-token");
    });

    expect(
      liveKitMock.instances[0]?.localParticipant.setMicrophoneEnabled,
    ).toHaveBeenCalledWith(true, undefined, { dtx: true, red: false });
  });

  it("disables single peer connection to avoid initial SDP PT collisions", async () => {
    const { getSession } = renderSessionProbe();

    await waitFor(() => expect(getSession().deviceId).toBe("test-device-id"));

    await act(async () => {
      await getSession().connect("auth-token");
    });

    expect(liveKitMock.instances[0]?.options).toMatchObject({
      singlePeerConnection: false,
      publishDefaults: { dtx: true, red: false },
    });
  });

  it("disconnects and clears a failed room before allowing retry", async () => {
    const { getSession } = renderSessionProbe();

    await waitFor(() => expect(getSession().deviceId).toBe("test-device-id"));

    liveKitMock.shouldRejectConnect = true;

    await act(async () => {
      await expect(getSession().connect("auth-token")).rejects.toThrow(
        "connect failed",
      );
    });

    expect(liveKitMock.instances[0]?.disconnect).toHaveBeenCalledTimes(1);

    liveKitMock.shouldRejectConnect = false;

    await act(async () => {
      await getSession().connect("auth-token");
    });

    expect(liveKitMock.instances).toHaveLength(2);
    expect(liveKitMock.instances[1]?.connect).toHaveBeenCalledTimes(1);
  });

  it("parses voice session data messages into context state", async () => {
    const { getSession } = renderSessionProbe();

    await waitFor(() => expect(getSession().deviceId).toBe("test-device-id"));

    await act(async () => {
      await getSession().connect("auth-token");
    });

    act(() => {
      liveKitMock.instances[0]?.emit(
        "data-received",
        new TextEncoder().encode(
          JSON.stringify({
            type: "voice:message",
            id: "evt-voice-message",
            role: "assistant",
            content: "我已经收到你的问题。",
            createdAt: 1777359236000,
          }),
        ),
      );
    });

    await waitFor(() => {
      expect(getSession().voiceEvents).toContainEqual({
        type: "voice:message",
        id: "evt-voice-message",
        role: "assistant",
        content: "我已经收到你的问题。",
        createdAt: 1777359236000,
      });
    });
  });

  it("executes desktop tool calls received over LiveKit data messages", async () => {
    const { getSession } = renderSessionProbe();

    await waitFor(() => expect(getSession().deviceId).toBe("test-device-id"));

    await act(async () => {
      await getSession().connect("auth-token");
    });

    act(() => {
      liveKitMock.instances[0]?.emit(
        "data-received",
        new TextEncoder().encode(
          JSON.stringify({
            type: "bridge:tool-call",
            callId: "call-list-desktop",
            toolName: "list_files",
            params: { directory: "~/Desktop" },
          }),
        ),
      );
    });

    await waitFor(() => {
      expect(mockElectronAPI.executeTool).toHaveBeenCalledWith("list_files", {
        directory: "~/Desktop",
      });
    });

    const publishedData = liveKitMock.instances[0]?.localParticipant.publishData
      .mock.calls[0]?.[0] as Uint8Array | undefined;
    expect(publishedData).toBeDefined();
    const payload = JSON.parse(
      new TextDecoder().decode(publishedData),
    ) as Record<string, unknown>;

    expect(payload).toMatchObject({
      type: "bridge:tool-result",
      callId: "call-list-desktop",
      result: [
        { name: "README.md", isDirectory: false },
        { name: "apps", isDirectory: true },
      ],
    });
  });

  it("publishes a voice interrupt when main requests island interrupt", async () => {
    const { getSession } = renderSessionProbe();

    await waitFor(() => expect(getSession().deviceId).toBe("test-device-id"));

    await act(async () => {
      await getSession().connect("auth-token");
    });

    const interruptCallback = mockElectronAPI.onIslandInterruptRequest.mock
      .calls[0]?.[0] as (() => void) | undefined;
    expect(interruptCallback).toBeDefined();

    act(() => {
      interruptCallback?.();
    });

    const publishedData =
      liveKitMock.instances[0]?.localParticipant.publishData.mock.calls.at(
        -1,
      )?.[0] as Uint8Array | undefined;
    expect(publishedData).toBeDefined();
    expect(JSON.parse(new TextDecoder().decode(publishedData))).toEqual({
      type: "voice:user-interrupt",
    });
  });

  it("notifies main when a tool starts so completion toasts are debounced", async () => {
    const { getSession } = renderSessionProbe();

    await waitFor(() => expect(getSession().deviceId).toBe("test-device-id"));

    await act(async () => {
      await getSession().connect("auth-token");
    });

    act(() => {
      liveKitMock.instances[0]?.emit(
        "data-received",
        new TextEncoder().encode(
          JSON.stringify({
            type: "bridge:tool-call",
            callId: "call-list-desktop",
            toolName: "list_files",
            params: { directory: "Desktop" },
          }),
        ),
      );
    });

    await waitFor(() => {
      expect(mockElectronAPI.island.notifyToolStarted).toHaveBeenCalledTimes(1);
    });
  });

  it("notifies main when speaking finishes so the completion toast can debounce", async () => {
    const { getSession } = renderSessionProbe();

    await waitFor(() => expect(getSession().deviceId).toBe("test-device-id"));

    await act(async () => {
      await getSession().connect("auth-token");
    });

    act(() => {
      liveKitMock.instances[0]?.emit(
        "data-received",
        new TextEncoder().encode(
          JSON.stringify({
            type: "voice:agent-state",
            id: "agent-state-speaking-finished",
            oldState: "speaking",
            newState: "idle",
            createdAt: 1777519000000,
          }),
        ),
      );
    });

    await waitFor(() => {
      expect(
        mockElectronAPI.island.notifySpeakingFinished,
      ).toHaveBeenCalledTimes(1);
    });
  });

  it("plays latency perception cues for user turn completion and assistant speech start", async () => {
    const AudioContextMock = vi.fn(() => ({
      currentTime: 0,
      destination: {},
      createOscillator: vi.fn(() => ({
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      })),
      createGain: vi.fn(() => ({
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      })),
    }));
    Object.defineProperty(window, "AudioContext", {
      value: AudioContextMock,
      configurable: true,
    });
    const { getSession } = renderSessionProbe();

    await waitFor(() => expect(getSession().deviceId).toBe("test-device-id"));

    await act(async () => {
      await getSession().connect("auth-token");
    });

    act(() => {
      liveKitMock.instances[0]?.emit(
        "data-received",
        new TextEncoder().encode(
          JSON.stringify({
            type: "voice:user-state",
            id: "user-turn-complete",
            oldState: "speaking",
            newState: "listening",
            createdAt: 1777519000000,
          }),
        ),
      );
      liveKitMock.instances[0]?.emit(
        "data-received",
        new TextEncoder().encode(
          JSON.stringify({
            type: "voice:agent-state",
            id: "assistant-started-speaking",
            oldState: "thinking",
            newState: "speaking",
            createdAt: 1777519000200,
          }),
        ),
      );
    });

    await waitFor(() => {
      expect(AudioContextMock).toHaveBeenCalledTimes(2);
    });

    expect(mockElectronAPI.debugLog).toHaveBeenCalledWith(
      "info",
      "voice.latency.renderer_cue",
      expect.objectContaining({
        cue: "user-turn-complete",
        latencyMs: expect.any(Number),
        budgetMs: 200,
        muted: false,
      }),
    );
    expect(mockElectronAPI.debugLog).toHaveBeenCalledWith(
      "info",
      "voice.latency.renderer_cue",
      expect.objectContaining({
        cue: "assistant-start",
        latencyMs: expect.any(Number),
        budgetMs: 50,
        muted: false,
      }),
    );
  });

  it("honors the settings-ready cue mute hook while keeping telemetry", async () => {
    const AudioContextMock = vi.fn(() => ({
      currentTime: 0,
      destination: {},
      createOscillator: vi.fn(),
      createGain: vi.fn(),
    }));
    Object.defineProperty(window, "AudioContext", {
      value: AudioContextMock,
      configurable: true,
    });
    window.localStorage.setItem("voice:cues-muted", "true");
    const { getSession } = renderSessionProbe();

    await waitFor(() => expect(getSession().deviceId).toBe("test-device-id"));

    await act(async () => {
      await getSession().connect("auth-token");
    });

    act(() => {
      liveKitMock.instances[0]?.emit(
        "data-received",
        new TextEncoder().encode(
          JSON.stringify({
            type: "voice:agent-state",
            id: "assistant-started-speaking-muted",
            oldState: "thinking",
            newState: "speaking",
            createdAt: 1777519000200,
          }),
        ),
      );
    });

    expect(AudioContextMock).not.toHaveBeenCalled();
    expect(mockElectronAPI.debugLog).toHaveBeenCalledWith(
      "info",
      "voice.latency.renderer_cue",
      expect.objectContaining({ cue: "assistant-start", muted: true }),
    );
  });
});
