// Whisper STT plugin — uses @livekit/agents-plugin-openai with baseURL override
// pointing to our self-hosted whisper-api
import * as openai from "@livekit/agents-plugin-openai";

function normalizeOpenAIBaseURL(baseURL: string): string {
  const trimmed = baseURL.replace(/\/+$/, "");
  return trimmed.endsWith("/v1") ? trimmed : `${trimmed}/v1`;
}

export function createWhisperSTT(): openai.STT {
  const baseURL = process.env["WHISPER_API_URL"];
  const apiKey = process.env["WHISPER_API_KEY"] ?? "no-key";

  if (!baseURL) throw new Error("WHISPER_API_URL env var is required");

  return new openai.STT({
    baseURL: normalizeOpenAIBaseURL(baseURL),
    apiKey,
    model: "whisper-1",
    ...(process.env["WHISPER_LANGUAGE"]
      ? { language: process.env["WHISPER_LANGUAGE"] }
      : {}),
  });
}
