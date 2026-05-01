import { tts } from "@livekit/agents";
import * as openai from "@livekit/agents-plugin-openai";
import { createWhisperSTT } from "./plugins/whisper-stt.js";
import { createFishTTS } from "./plugins/fish-tts.js";

export type SessionConfig = {
  stt: openai.STT;
  llmModel: openai.LLM;
  tts: tts.TTS;
};

function normalizeOpenAIBaseURL(baseURL: string): string {
  return baseURL.replace(/\/+$/, "").replace(/\/v1$/, "") + "/v1";
}

export function createSessionConfig(): SessionConfig {
  const stt = createWhisperSTT();
  const tts = createFishTTS();
  const llmBaseURL = process.env["AGENT_LLM_BASE_URL"]
    ? normalizeOpenAIBaseURL(process.env["AGENT_LLM_BASE_URL"])
    : undefined;
  const apiKey =
    process.env["OPENAI_API_KEY"] ?? (llmBaseURL ? "no-key" : undefined);
  const llmModel = new openai.LLM({
    model: process.env["AGENT_LLM_MODEL"] ?? "gpt-4o",
    temperature: 0.3,
    maxCompletionTokens: 120,
    ...(apiKey ? { apiKey } : {}),
    ...(llmBaseURL ? { baseURL: llmBaseURL } : {}),
  });

  return { stt, llmModel, tts };
}
