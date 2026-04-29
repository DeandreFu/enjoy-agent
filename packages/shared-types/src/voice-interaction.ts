export const VOICE_CONFIDENCE = {
  DEFAULT_THRESHOLD: 0.75,
  CONFIRM_ON_LOW_CONFIDENCE: true,
} as const;

export const VOICE_INTERACTION_STATES = [
  "initializing",
  "idle",
  "listening",
  "holding",
  "clarifying",
  "thinking",
  "speaking",
  "interrupted",
  "recovering",
] as const;

export type VoiceInteractionState = (typeof VOICE_INTERACTION_STATES)[number];

export const VOICE_RECOVERY_MESSAGES = {
  stt_timeout: "我没有收到你的声音，请再说一次。",
  llm_timeout: "我还在想，请稍等。",
  tts_failure: "语音输出遇到问题，我会先把结果显示在屏幕上。",
  tool_failure: "这个操作遇到了问题，需要你决定怎么处理。",
  tool_timeout: "这个操作超时了，要重试还是换个方式？",
  network_disconnect: "连接中断了，正在重连。",
  gpu_busy: "语音服务现在有点忙，稍后再试。",
} as const;

export type VoiceRecoveryMessageKey = keyof typeof VOICE_RECOVERY_MESSAGES;
