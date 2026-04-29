export const ROOM_PREFIX = {
  SESSION: "session",
  DESKTOP: "desktop",
  BRIDGE: "bridge",
} as const;

export const ROOM_NAMES = {
  session: (userId: string) => `session:${userId}`,
  desktop: (deviceId: string) => `desktop:${deviceId}`,
  bridge: (userId: string, deviceId: string) => `bridge:${userId}:${deviceId}`,
} as const;

export const AUDIO_FORMAT = {
  SAMPLE_RATE: 16000,
  CHANNELS: 1,
  BIT_DEPTH: 16,
} as const;

export const AUDIO = {
  BARGE_IN_ENERGY_THRESHOLD: 0.015,
  BARGE_IN_MIN_DURATION_MS: 150,
  VAD_SILENCE_THRESHOLD_MS: 600,
  VAD_SPEECH_PAD_MS: 200,
} as const;

export const IPC = {
  // Voice
  VOICE_START: "voice:start",
  VOICE_END: "voice:end",
  VOICE_STATUS: "voice:status",
  // Device
  DEVICE_GET_ID: "device:get-id",
  DEVICE_REGISTER: "device:register",
  // Bridge
  BRIDGE_INCOMING: "bridge:incoming",
  BRIDGE_ACCEPT: "bridge:accept",
  BRIDGE_REJECT: "bridge:reject",
  BRIDGE_END: "bridge:end",
  // Tools
  TOOL_LIST: "tool:list",
  TOOL_EXECUTE: "tool:execute",
  TOOL_CONFIRM: "tool:confirm",
  // Workspace
  WORKSPACE_LIST: "workspace:list",
  WORKSPACE_READ: "workspace:read",
  WORKSPACE_SEARCH: "workspace:search",
} as const;
