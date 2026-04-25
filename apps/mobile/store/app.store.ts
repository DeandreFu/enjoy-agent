import { create } from "zustand";
import type { VoiceSession } from "@voiceagent/shared-types";

type User = {
  id: string;
  email: string;
};

type BridgeSession = {
  sessionId: string;
  bridgeRoomName: string;
  token: string;
  targetDeviceId: string;
};

type AppState = {
  user: User | null;
  session: VoiceSession | null;
  bridgeSession: BridgeSession | null;
  setUser: (user: User | null) => void;
  setSession: (session: VoiceSession | null) => void;
  setBridgeSession: (bridgeSession: BridgeSession | null) => void;
};

export const useAppStore = create<AppState>((set) => ({
  user: null,
  session: null,
  bridgeSession: null,
  setUser: (user) => set({ user }),
  setSession: (session) => set({ session }),
  setBridgeSession: (bridgeSession) => set({ bridgeSession }),
}));
