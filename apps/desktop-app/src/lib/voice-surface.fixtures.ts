import type { VoiceSessionEvent } from "@voiceagent/voice-protocol";

const createdAt = 1777359234000;

export const voiceSurfaceFixtures = {
  idle: [
    {
      type: "voice:agent-state",
      id: "idle-state",
      oldState: "initializing",
      newState: "idle",
      createdAt,
    },
  ],
  listening: [
    {
      type: "voice:agent-state",
      id: "listening-state",
      oldState: "idle",
      newState: "listening",
      createdAt,
    },
  ],
  holding: [
    {
      type: "voice:agent-state",
      id: "holding-state",
      oldState: "listening",
      newState: "holding",
      createdAt,
    },
  ],
  thinking: [
    {
      type: "voice:agent-state",
      id: "thinking-state",
      oldState: "listening",
      newState: "thinking",
      createdAt,
    },
  ],
  speaking: [
    {
      type: "voice:agent-state",
      id: "speaking-state",
      oldState: "thinking",
      newState: "speaking",
      createdAt,
    },
  ],
  interruption: [
    {
      type: "voice:agent-state",
      id: "speaking-before-interrupt",
      oldState: "thinking",
      newState: "speaking",
      createdAt,
    },
    {
      type: "voice:interruption",
      id: "interruption-event",
      phase: "vad-confirmed",
      reason: "user_speech",
      createdAt: createdAt + 100,
    },
  ],
  clarification: [
    {
      type: "voice:transcript",
      id: "uncertain-transcript",
      transcript: "查询下桌面有那些实验",
      isFinal: true,
      language: "zh",
      confidence: 0.42,
      segments: [
        { text: "查询下桌面", confidence: 0.48, startMs: 0, endMs: 900 },
        { text: "有那些实验", confidence: 0.36, startMs: 900, endMs: 1700 },
      ],
      createdAt,
    },
    {
      type: "voice:clarification",
      id: "clarification-event",
      transcript: "查询下桌面有那些实验",
      confidence: 0.42,
      prompt: "我听到的是「查询下桌面有那些实验」，请确认？",
      createdAt: createdAt + 100,
    },
  ],
  tool: [
    {
      type: "voice:message",
      id: "tool-summary",
      role: "assistant",
      content: "我需要检查本地文件后再继续。",
      createdAt,
    },
  ],
  failure: [
    {
      type: "voice:recoverable-failure",
      id: "recoverable-failure",
      source: "tool",
      messageKey: "tool_failure",
      message: "这个操作遇到了问题，需要你决定怎么处理。",
      retryable: true,
      createdAt,
    },
  ],
} satisfies Record<string, VoiceSessionEvent[]>;
