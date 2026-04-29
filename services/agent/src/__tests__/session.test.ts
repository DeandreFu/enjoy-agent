import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@livekit/agents-plugin-openai", () => ({
  STT: vi.fn().mockImplementation((opts: Record<string, unknown>) => ({
    type: "stt",
    baseURL: opts["baseURL"],
    language: opts["language"],
  })),
  TTS: vi.fn().mockImplementation((opts: Record<string, unknown>) => ({
    type: "tts",
    baseURL: opts["baseURL"],
    speed: opts["speed"],
  })),
  LLM: vi.fn().mockImplementation((opts: Record<string, unknown>) => ({
    type: "llm",
    baseURL: opts["baseURL"],
    model: opts["model"],
    apiKey: opts["apiKey"],
  })),
}));

// Import after mock is set
const { createWhisperSTT } = await import("../plugins/whisper-stt.js");
const { createFishTTS } = await import("../plugins/fish-tts.js");
const { createSessionConfig } = await import("../session.js");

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

  it("normalizes STT baseURL to the OpenAI-compatible v1 root", () => {
    const stt = createWhisperSTT();
    expect((stt as { baseURL: string }).baseURL).toBe(
      "http://whisper-api:8001/v1",
    );
  });

  it("does not hardcode STT language by default for code-switching", () => {
    const stt = createWhisperSTT();
    expect((stt as { language?: string }).language).toBeUndefined();
  });

  it("passes configured STT language when explicitly set", () => {
    process.env["WHISPER_LANGUAGE"] = "zh";
    const stt = createWhisperSTT();
    expect((stt as { language?: string }).language).toBe("zh");
    delete process.env["WHISPER_LANGUAGE"];
  });

  it("does not duplicate STT v1 path when already configured", () => {
    process.env["WHISPER_API_URL"] = "http://whisper-api:8001/v1";
    const stt = createWhisperSTT();
    expect((stt as { baseURL: string }).baseURL).toBe(
      "http://whisper-api:8001/v1",
    );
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

  it("normalizes TTS baseURL to the OpenAI-compatible v1 root", () => {
    const tts = createFishTTS();
    expect((tts as { baseURL: string }).baseURL).toBe(
      "http://fish-speech-api:8002/v1",
    );
  });

  it("does not duplicate TTS v1 path when already configured", () => {
    process.env["FISH_SPEECH_API_URL"] = "http://fish-speech-api:8002/v1";
    const tts = createFishTTS();
    expect((tts as { baseURL: string }).baseURL).toBe(
      "http://fish-speech-api:8002/v1",
    );
  });

  it("passes configured TTS speed to the OpenAI-compatible client", () => {
    process.env["AGENT_TTS_SPEED"] = "1.2";
    const tts = createFishTTS();
    expect((tts as { speed: number }).speed).toBe(1.2);
  });

  it("throws when FISH_SPEECH_API_URL is not set", () => {
    delete process.env["FISH_SPEECH_API_URL"];
    expect(() => createFishTTS()).toThrow(
      "FISH_SPEECH_API_URL env var is required",
    );
  });
});

describe("createSessionConfig", () => {
  beforeEach(() => {
    process.env["WHISPER_API_URL"] = "http://whisper-api:8001";
    process.env["FISH_SPEECH_API_URL"] = "http://fish-speech-api:8002";
    process.env["AGENT_LLM_MODEL"] = "qwen2.5:7b";
    process.env["AGENT_LLM_BASE_URL"] = "http://host.docker.internal:11434";
    delete process.env["OPENAI_API_KEY"];
  });

  it("normalizes local LLM baseURL to the OpenAI-compatible v1 root", () => {
    const config = createSessionConfig();
    const llmModel = config.llmModel as {
      baseURL: string;
      model: string;
      apiKey: string;
    };

    expect(llmModel.baseURL).toBe("http://host.docker.internal:11434/v1");
    expect(llmModel.model).toBe("qwen2.5:7b");
    expect(llmModel.apiKey).toBe("no-key");
  });
});
