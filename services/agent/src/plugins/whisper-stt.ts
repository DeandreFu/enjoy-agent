// Whisper STT plugin — uses @livekit/agents-plugin-openai with baseURL override
// pointing to our self-hosted whisper-api
import * as openai from "@livekit/agents-plugin-openai";

export function createWhisperSTT(): openai.STT {
  const baseURL = process.env["WHISPER_API_URL"];
  const apiKey = process.env["WHISPER_API_KEY"] ?? "no-key";

  if (!baseURL) throw new Error("WHISPER_API_URL env var is required");

  return new openai.STT({
    baseURL,
    apiKey,
    model: "whisper-1",
    language: "zh",
  });
}
