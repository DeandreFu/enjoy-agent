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
  DataPacket_Kind,
  type RemoteTrack,
  type RemoteTrackPublication,
  type RemoteParticipant,
} from "livekit-client";

const LIVEKIT_URL = (import.meta.env["VITE_LIVEKIT_URL"] as string) ?? "";

type ConnectionStatus = "idle" | "connecting" | "connected" | "error";

export type DesktopSessionContextType = {
  connectionStatus: ConnectionStatus;
  deviceId: string | null;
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
  const roomRef = useRef<Room | null>(null);
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());

  useEffect(() => {
    void window.electronAPI.getDeviceId().then(setDeviceId);
  }, []);

  const connect = useCallback(
    async (authToken: string): Promise<void> => {
      if (!deviceId) throw new Error("Device ID not yet loaded");

      setConnectionStatus("connecting");

      try {
        const token = await window.electronAPI.registerDevice(authToken);

        const room = new Room({
          adaptiveStream: false,
          dynacast: false,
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
          setConnectionStatus("connected");
          window.electronAPI.notifyLiveKitConnected();
        });

        room.on(RoomEvent.Disconnected, () => {
          setConnectionStatus("idle");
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

        room.on(
          RoomEvent.DataReceived,
          (
            payload: Uint8Array,
            _participant?: import("livekit-client").RemoteParticipant,
            _kind?: DataPacket_Kind,
          ) => {
            try {
              const text = new TextDecoder().decode(payload);
              const msg = JSON.parse(text) as {
                type: string;
                sessionId?: string;
                fromUserId?: string;
              };
              if (
                msg.type === "bridge:call-request" &&
                msg.sessionId &&
                msg.fromUserId
              ) {
                window.electronAPI.sendBridgeCallRequest({
                  sessionId: msg.sessionId,
                  fromUserId: msg.fromUserId,
                });
              }
            } catch {
              // ignore malformed messages
            }
          },
        );

        await room.connect(LIVEKIT_URL, token);

        // Publish microphone so the agent can hear the user. Failure here
        // is non-fatal — the room remains connected and we surface error UI.
        try {
          await room.localParticipant.setMicrophoneEnabled(true);
        } catch (micErr) {
          console.error("Failed to enable microphone:", micErr);
        }
      } catch (err) {
        setConnectionStatus("error");
        throw err;
      }
    },
    [deviceId],
  );

  const disconnect = useCallback(async (): Promise<void> => {
    if (roomRef.current) {
      await roomRef.current.disconnect();
      roomRef.current = null;
    }
    audioElementsRef.current.forEach((el) => el.remove());
    audioElementsRef.current.clear();
  }, []);

  return (
    <DesktopSessionContext.Provider
      value={{ connectionStatus, deviceId, connect, disconnect }}
    >
      {children}
    </DesktopSessionContext.Provider>
  );
}
