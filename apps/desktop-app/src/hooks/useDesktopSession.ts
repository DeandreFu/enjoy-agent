import { useState, useEffect, useCallback, useRef } from "react";
import { Room, RoomEvent, DataPacket_Kind } from "livekit-client";

const LIVEKIT_URL = (import.meta.env["VITE_LIVEKIT_URL"] as string) ?? "";
const API_GATEWAY_URL =
  (import.meta.env["VITE_API_GATEWAY_URL"] as string) ?? "";

type ConnectionStatus = "idle" | "connecting" | "connected" | "error";

type UseDesktopSessionReturn = {
  connectionStatus: ConnectionStatus;
  deviceId: string | null;
  connect: (authToken: string) => Promise<void>;
  disconnect: () => Promise<void>;
};

/**
 * Manages the persistent LiveKit connection to the desktop:{deviceId} room.
 * livekit-client runs in renderer (browser WebRTC context).
 */
export function useDesktopSession(): UseDesktopSessionReturn {
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("idle");
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const roomRef = useRef<Room | null>(null);

  useEffect(() => {
    // Get stable device ID from main process on mount
    void window.electronAPI.getDeviceId().then(setDeviceId);

    // Listen for LiveKit connection requests from main process
    window.electronAPI.onLiveKitConnect(
      ({ apiUrl: _apiUrl }: { deviceId: string; apiUrl: string }) => {
        // Main process signals it's time to connect
        // Renderer initiates auth + connect sequence
        setConnectionStatus("connecting");
      },
    );
  }, []);

  const connect = useCallback(
    async (authToken: string): Promise<void> => {
      if (!deviceId) throw new Error("Device ID not yet loaded");

      // Register device with API gateway
      await window.electronAPI.registerDevice(authToken, "Desktop");

      // Get LiveKit token for desktop:{deviceId} room
      const response = await fetch(
        `${API_GATEWAY_URL}/api/rooms/desktop/register`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ deviceId, name: "Desktop" }),
        },
      );

      if (!response.ok) {
        throw new Error("Failed to get desktop room token");
      }

      const { token } = (await response.json()) as { token: string };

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

      // Forward bridge:call-request data messages to main process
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

      setConnectionStatus("connecting");
      await room.connect(LIVEKIT_URL, token);
    },
    [deviceId],
  );

  const disconnect = useCallback(async (): Promise<void> => {
    if (roomRef.current) {
      await roomRef.current.disconnect();
      roomRef.current = null;
    }
  }, []);

  return { connectionStatus, deviceId, connect, disconnect };
}
