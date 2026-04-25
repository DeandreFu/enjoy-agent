export type SessionMode = "ai_chat" | "desktop_bridge" | "desktop_local";

export type SessionStatus = "connecting" | "active" | "ending" | "ended";

export type VoiceSession = {
  id: string;
  userId: string;
  roomName: string;
  mode: SessionMode;
  desktopDeviceId?: string;
  startedAt: string;
  endedAt?: string;
  status: SessionStatus;
};
