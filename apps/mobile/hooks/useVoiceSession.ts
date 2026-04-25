import { useState, useCallback } from "react";
import { Room, RoomEvent } from "livekit-client";
import { AudioSession } from "@livekit/react-native";
import { api } from "../services/api";
import { ROOM_NAMES } from "@voiceagent/shared-types";
import { useAppStore } from "../store/app.store";

const LIVEKIT_URL = process.env["EXPO_PUBLIC_LIVEKIT_URL"] ?? "";

export function useVoiceSession() {
  const [room] = useState(() => new Room());
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const setSession = useAppStore((s) => s.setSession);
  const user = useAppStore((s) => s.user);

  const start = useCallback(async () => {
    if (!user) throw new Error("Not authenticated");
    setIsConnecting(true);

    try {
      const roomName = ROOM_NAMES.session(user.id);
      const { token } = await api.joinRoom(roomName, "publisher");

      room.on(RoomEvent.Connected, () => {
        setIsConnected(true);
        setIsConnecting(false);
      });

      room.on(RoomEvent.Disconnected, () => {
        setIsConnected(false);
        setSession(null);
      });

      await AudioSession.configureAudio({
        ios: {
          defaultOutput: "speaker",
        },
        android: {
          preferredOutputList: ["speaker"],
          audioTypeOptions: {
            manageAudioFocus: true,
            audioMode: "inCommunication",
            audioFocusMode: "gain",
          },
        },
      });
      await AudioSession.startAudioSession();

      await room.connect(LIVEKIT_URL, token);
      await room.localParticipant.setMicrophoneEnabled(true);
    } catch (err) {
      setIsConnecting(false);
      throw err;
    }
  }, [room, user, setSession]);

  const end = useCallback(async () => {
    await room.localParticipant.setMicrophoneEnabled(false);
    await room.disconnect();
    await AudioSession.stopAudioSession();
  }, [room]);

  return { room, isConnected, isConnecting, audioLevel, start, end };
}
