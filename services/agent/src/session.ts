import * as openai from "@livekit/agents-plugin-openai";
import { createWhisperSTT } from "./plugins/whisper-stt.js";
import { createFishTTS } from "./plugins/fish-tts.js";

export type SessionConfig = {
  stt: openai.STT;
  llmModel: openai.LLM;
  tts: openai.TTS;
};

export function createSessionConfig(): SessionConfig {
  const stt = createWhisperSTT();
  const tts = createFishTTS();
  const apiKey = process.env["OPENAI_API_KEY"];
  const llmModel = new openai.LLM({
    model: process.env["AGENT_LLM_MODEL"] ?? "gpt-4o",
    ...(apiKey ? { apiKey } : {}),
  });

  return { stt, llmModel, tts };
}
