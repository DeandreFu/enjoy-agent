import {
  createContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
  type JSX,
} from "react";
import { Room, RoomEvent, DataPacket_Kind } from "livekit-client";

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

  useEffect(() => {
    void window.electronAPI.getDeviceId().then(setDeviceId);
  }, []);

  const connect = useCallback(
    async (authToken: string): Promise<void> => {
      if (!deviceId) throw new Error("Device ID not yet loaded");

      setConnectionStatus("connecting");

      try {
        const token = await window.electronAPI.registerDevice(authToken);

        const room = new Room();
        roomRef.current = room;

        room.on(RoomEvent.Connected, () => {
          setConnectionStatus("connected");
          window.electronAPI.notifyLiveKitConnected();
        });

        room.on(RoomEvent.Disconnected, () => {
          setConnectionStatus("idle");
          window.electronAPI.notifyLiveKitDisconnected();
        });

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
  }, []);

  return (
    <DesktopSessionContext.Provider
      value={{ connectionStatus, deviceId, connect, disconnect }}
    >
      {children}
    </DesktopSessionContext.Provider>
  );
}
