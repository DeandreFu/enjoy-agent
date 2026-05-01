import {
  createContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
  type JSX,
} from "react";
import {
  Room,
  RoomEvent,
  Track,
  type RemoteTrack,
  type RemoteTrackPublication,
  type RemoteParticipant,
} from "livekit-client";
import {
  BridgeCallRequestSchema,
  BridgeToolCallSchema,
  VoiceSessionEventSchema,
  type VoiceSessionEvent,
} from "@voiceagent/voice-protocol";

const LIVEKIT_URL = (import.meta.env["VITE_LIVEKIT_URL"] as string) ?? "";

type ConnectionStatus = "idle" | "connecting" | "connected" | "error";
type LatencyCue = "user-turn-complete" | "assistant-start";

function areVoiceCuesMuted(): boolean {
  return window.localStorage.getItem("voice:cues-muted") === "true";
}

function playShortCue(frequency: number, durationMs: number): boolean {
  if (areVoiceCuesMuted()) return false;
  const AudioContextConstructor = window.AudioContext;
  if (!AudioContextConstructor) return false;
  try {
    const audioContext = new AudioContextConstructor();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const startAt = audioContext.currentTime;
    const stopAt = startAt + durationMs / 1000;

    oscillator.frequency.setValueAtTime(frequency, startAt);
    gain.gain.setValueAtTime(0.025, startAt);
    gain.gain.exponentialRampToValueAtTime(0.001, stopAt);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(startAt);
    oscillator.stop(stopAt);
    return true;
  } catch {
    // Audio cues are best-effort and must never break voice transport.
    return false;
  }
}

function logLatencyCue(input: {
  cue: LatencyCue;
  receivedAtMs: number;
  playedAtMs: number;
  budgetMs: number;
  muted: boolean;
}): void {
  window.electronAPI.debugLog("info", "voice.latency.renderer_cue", {
    cue: input.cue,
    receivedAtMs: input.receivedAtMs,
    playedAtMs: input.playedAtMs,
    latencyMs: input.playedAtMs - input.receivedAtMs,
    budgetMs: input.budgetMs,
    muted: input.muted,
  });
}

function handleLatencyCue(input: {
  cue: LatencyCue;
  frequency: number;
  durationMs: number;
  budgetMs: number;
  receivedAtMs: number;
}): void {
  const muted = areVoiceCuesMuted();
  if (!muted) {
    playShortCue(input.frequency, input.durationMs);
  }
  logLatencyCue({
    cue: input.cue,
    receivedAtMs: input.receivedAtMs,
    playedAtMs: performance.now(),
    budgetMs: input.budgetMs,
    muted,
  });
}

export type DesktopSessionContextType = {
  connectionStatus: ConnectionStatus;
  deviceId: string | null;
  voiceEvents: VoiceSessionEvent[];
  connect: (authToken: string) => Promise<void>;
  disconnect: () => Promise<void>;
};

export const DesktopSessionContext =
  createContext<DesktopSessionContextType | null>(null);

/**
 * Provides a single shared LiveKit Room instance across all pages.
 * Mount once at the app root so Dashboard and VoiceSession share the same
 * connectionStatus and Room object.
 */
export function DesktopSessionProvider({
  children,
}: {
  children: ReactNode;
}): JSX.Element {
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("idle");
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [voiceEvents, setVoiceEvents] = useState<VoiceSessionEvent[]>([]);
  const roomRef = useRef<Room | null>(null);
  const connectPromiseRef = useRef<Promise<void> | null>(null);
  const connectionStatusRef = useRef<ConnectionStatus>("idle");
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());

  useEffect(() => {
    void window.electronAPI.getDeviceId().then(setDeviceId);
  }, []);

  useEffect(() => {
    window.electronAPI.onIslandInterruptRequest(() => {
      const room = roomRef.current;
      if (!room) return;
      const payload = new TextEncoder().encode(
        JSON.stringify({ type: "voice:user-interrupt" }),
      );
      void room.localParticipant.publishData(payload, { reliable: true });
    });
  }, []);

  const setStatus = useCallback((status: ConnectionStatus): void => {
    connectionStatusRef.current = status;
    setConnectionStatus(status);
  }, []);

  const removeAudioElements = useCallback((): void => {
    audioElementsRef.current.forEach((el) => el.remove());
    audioElementsRef.current.clear();
  }, []);

  const connect = useCallback(
    (authToken: string): Promise<void> => {
      if (!deviceId) {
        return Promise.reject(new Error("Device ID not yet loaded"));
      }
      if (connectPromiseRef.current) return connectPromiseRef.current;
      if (roomRef.current && connectionStatusRef.current === "connected") {
        return Promise.resolve();
      }

      const connectPromise = (async (): Promise<void> => {
        setStatus("connecting");
        let room: Room | null = null;

        try {
          const token = await window.electronAPI.registerDevice(authToken);

          if (roomRef.current) {
            await roomRef.current.disconnect();
            roomRef.current = null;
            removeAudioElements();
          }

          room = new Room({
            adaptiveStream: false,
            dynacast: false,
            singlePeerConnection: false,
            // Electron's bundled Chromium rejects the SDP Opus+RED combo livekit-client
            // emits by default ("BUNDLE codec collision for payload_type=111"), which
            // prevents the publisher transport from finishing negotiation and blocks the
            // microphone permission prompt. Disabling RED keeps Opus alone on PT 111.
            publishDefaults: {
              red: false,
              dtx: true,
            },
          });
          roomRef.current = room;

          room.on(RoomEvent.Connected, () => {
            setStatus("connected");
            window.electronAPI.notifyLiveKitConnected();
          });

          room.on(RoomEvent.Disconnected, () => {
            if (roomRef.current === room) {
              roomRef.current = null;
            }
            removeAudioElements();
            setStatus("idle");
            window.electronAPI.notifyLiveKitDisconnected();
          });

          // Auto-play the agent's audio track when subscribed
          room.on(
            RoomEvent.TrackSubscribed,
            (
              track: RemoteTrack,
              _publication: RemoteTrackPublication,
              participant: RemoteParticipant,
            ) => {
              if (track.kind !== Track.Kind.Audio) return;
              const el = track.attach() as HTMLAudioElement;
              el.autoplay = true;
              el.style.display = "none";
              document.body.appendChild(el);
              audioElementsRef.current.set(participant.identity, el);
            },
          );

          room.on(
            RoomEvent.TrackUnsubscribed,
            (
              track: RemoteTrack,
              _publication: RemoteTrackPublication,
              participant: RemoteParticipant,
            ) => {
              if (track.kind !== Track.Kind.Audio) return;
              track.detach().forEach((el) => el.remove());
              audioElementsRef.current.delete(participant.identity);
            },
          );

          room.on(RoomEvent.DataReceived, (payload: Uint8Array) => {
            try {
              const receivedAtMs = performance.now();
              const text = new TextDecoder().decode(payload);
              const rawMessage: unknown = JSON.parse(text);
              const bridgeRequest =
                BridgeCallRequestSchema.safeParse(rawMessage);
              if (bridgeRequest.success) {
                window.electronAPI.sendBridgeCallRequest({
                  sessionId: bridgeRequest.data.sessionId,
                  fromUserId: bridgeRequest.data.fromUserId,
                });
                return;
              }

              const toolCall = BridgeToolCallSchema.safeParse(rawMessage);
              if (toolCall.success) {
                void window.electronAPI.island.notifyToolStarted();
                const targetRoom = room;
                if (!targetRoom) return;
                void window.electronAPI
                  .executeTool(toolCall.data.toolName, toolCall.data.params)
                  .then((result) => {
                    const response = new TextEncoder().encode(
                      JSON.stringify({
                        type: "bridge:tool-result",
                        callId: toolCall.data.callId,
                        result,
                      }),
                    );
                    void targetRoom.localParticipant.publishData(response, {
                      reliable: true,
                    });
                  })
                  .catch((err: unknown) => {
                    const response = new TextEncoder().encode(
                      JSON.stringify({
                        type: "bridge:tool-result",
                        callId: toolCall.data.callId,
                        result: null,
                        error:
                          err instanceof Error
                            ? err.message
                            : "Desktop tool execution failed",
                      }),
                    );
                    void targetRoom.localParticipant.publishData(response, {
                      reliable: true,
                    });
                  });
                return;
              }

              const voiceEvent = VoiceSessionEventSchema.safeParse(rawMessage);
              if (voiceEvent.success) {
                if (
                  voiceEvent.data.type === "voice:user-state" &&
                  voiceEvent.data.oldState === "speaking" &&
                  voiceEvent.data.newState !== "speaking"
                ) {
                  handleLatencyCue({
                    cue: "user-turn-complete",
                    frequency: 440,
                    durationMs: 80,
                    budgetMs: 200,
                    receivedAtMs,
                  });
                }
                if (
                  voiceEvent.data.type === "voice:agent-state" &&
                  voiceEvent.data.newState === "speaking" &&
                  voiceEvent.data.oldState !== "speaking"
                ) {
                  handleLatencyCue({
                    cue: "assistant-start",
                    frequency: 660,
                    durationMs: 45,
                    budgetMs: 50,
                    receivedAtMs,
                  });
                }
                if (
                  voiceEvent.data.type === "voice:agent-state" &&
                  voiceEvent.data.oldState === "speaking" &&
                  voiceEvent.data.newState !== "speaking"
                ) {
                  void window.electronAPI.island.notifySpeakingFinished();
                }
                setVoiceEvents((events) =>
                  [
                    ...events.filter(
                      (event) => event.id !== voiceEvent.data.id,
                    ),
                    voiceEvent.data,
                  ].slice(-100),
                );
              }
            } catch {
              // ignore malformed messages
            }
          });

          await room.connect(LIVEKIT_URL, token);

          // Publish microphone so the agent can hear the user. Failure here
          // is non-fatal — the room remains connected and we surface error UI.
          try {
            await room.localParticipant.setMicrophoneEnabled(true, undefined, {
              dtx: true,
              red: false,
            });
          } catch (micErr) {
            console.error("Failed to enable microphone:", micErr);
          }
        } catch (err) {
          if (room && roomRef.current === room) {
            try {
              await room.disconnect();
            } catch {
              // Room connection cleanup is best-effort after a failed connect.
            }
            roomRef.current = null;
          }
          removeAudioElements();
          setStatus("error");
          throw err;
        } finally {
          connectPromiseRef.current = null;
        }
      })();

      connectPromiseRef.current = connectPromise;
      return connectPromise;
    },
    [deviceId, removeAudioElements, setStatus],
  );

  const disconnect = useCallback(async (): Promise<void> => {
    connectPromiseRef.current = null;
    setVoiceEvents([]);
    if (roomRef.current) {
      await roomRef.current.disconnect();
      roomRef.current = null;
    }
    removeAudioElements();
    setStatus("idle");
  }, [removeAudioElements, setStatus]);

  return (
    <DesktopSessionContext.Provider
      value={{ connectionStatus, deviceId, voiceEvents, connect, disconnect }}
    >
      {children}
    </DesktopSessionContext.Provider>
  );
}
