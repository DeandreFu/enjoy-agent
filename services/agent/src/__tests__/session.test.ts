import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@livekit/agents-plugin-openai", () => ({
  STT: vi.fn().mockImplementation((opts: Record<string, unknown>) => ({
    type: "stt",
    baseURL: opts["baseURL"],
  })),
  TTS: vi.fn().mockImplementation((opts: Record<string, unknown>) => ({
    type: "tts",
    baseURL: opts["baseURL"],
  })),
  LLM: vi.fn().mockImplementation(() => ({ type: "llm" })),
}));

// Import after mock is set
const { createWhisperSTT } = await import("../plugins/whisper-stt.js");
const { createFishTTS } = await import("../plugins/fish-tts.js");

describe("createWhisperSTT", () => {
  beforeEach(() => {
    process.env["WHISPER_API_URL"] = "http://whisper-api:8001";
    process.env["WHISPER_API_KEY"] = "test-key";
  });

  it("creates STT instance when WHISPER_API_URL is set", () => {
    const stt = createWhisperSTT();
    expect(stt).toBeDefined();
    expect((stt as { type: string }).type).toBe("stt");
  });

  it("throws when WHISPER_API_URL is not set", () => {
    delete process.env["WHISPER_API_URL"];
    expect(() => createWhisperSTT()).toThrow(
      "WHISPER_API_URL env var is required",
    );
  });
});

describe("createFishTTS", () => {
  beforeEach(() => {
    process.env["FISH_SPEECH_API_URL"] = "http://fish-speech-api:8002";
    process.env["FISH_SPEECH_API_KEY"] = "test-key";
    process.env["AGENT_TTS_VOICE"] = "alloy";
  });

  it("creates TTS instance when FISH_SPEECH_API_URL is set", () => {
    const tts = createFishTTS();
    expect(tts).toBeDefined();
    expect((tts as { type: string }).type).toBe("tts");
  });

  it("throws when FISH_SPEECH_API_URL is not set", () => {
    delete process.env["FISH_SPEECH_API_URL"];
    expect(() => createFishTTS()).toThrow(
      "FISH_SPEECH_API_URL env var is required",
    );
  });
});
