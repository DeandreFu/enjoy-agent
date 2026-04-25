// Fish Speech TTS plugin — uses @livekit/agents-plugin-openai with baseURL override
// pointing to our self-hosted fish-speech-api
import * as openai from "@livekit/agents-plugin-openai";

export function createFishTTS(): openai.TTS {
  const baseURL = process.env["FISH_SPEECH_API_URL"];
  const apiKey = process.env["FISH_SPEECH_API_KEY"] ?? "no-key";
  const voice = (process.env["AGENT_TTS_VOICE"] ?? "alloy") as openai.TTSVoices;

  if (!baseURL) throw new Error("FISH_SPEECH_API_URL env var is required");

  return new openai.TTS({
    baseURL,
    apiKey,
    model: "tts-1",
    voice,
  });
}
