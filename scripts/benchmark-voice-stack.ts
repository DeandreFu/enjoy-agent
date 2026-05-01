import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { z } from "zod";

const HealthSchema = z.object({
  status: z.string(),
  model_loaded: z.boolean(),
  vram_mb: z.number(),
  runtime: z.record(z.unknown()).optional(),
});

type BenchResult = {
  name: string;
  ok: boolean;
  latencyMs: number;
  detail: string;
};

type TtsBenchResult = {
  result: BenchResult;
  audio: Uint8Array;
  firstChunkMs: number | null;
  completedMs: number;
};

type VoiceLatencyMilestones = {
  userSpeechEndMs: number | null;
  firstUiFeedbackMs: number | null;
  assistantSpeakingStartMs: number | null;
  firstTtsChunkMs: number | null;
  firstRendererPlaybackMs: number | null;
};

function loadDotEnv(path: string): Record<string, string> {
  if (!existsSync(path)) return {};

  const env: Record<string, string> = {};
  const text = readFileSync(path, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;
    const name = trimmed.slice(0, separator).trim();
    const value = trimmed
      .slice(separator + 1)
      .trim()
      .replace(/^['"]|['"]$/g, "");
    env[name] = value;
  }
  return env;
}

function readConfig(
  name: string,
  fallback: string,
  envFile: Record<string, string>,
): string {
  return process.env[name] ?? envFile[name] ?? fallback;
}

function readOptionalNumber(name: string): number | null {
  const rawValue = process.env[name];
  if (rawValue === undefined || rawValue.trim() === "") return null;
  const value = Number(rawValue);
  return Number.isFinite(value) ? value : null;
}

function hostUrl(url: string, fallback: string): string {
  try {
    const parsed = new URL(url);
    if (
      ["whisper-api", "fish-speech-api", "agent", "api-gateway"].includes(
        parsed.hostname,
      )
    ) {
      parsed.hostname = "localhost";
    }
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return fallback;
  }
}

function makeSineWav(durationSeconds: number, sampleRate: number): Uint8Array {
  const samples = Math.max(1, Math.round(durationSeconds * sampleRate));
  const dataBytes = samples * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataBytes, 40);

  for (let index = 0; index < samples; index += 1) {
    const amplitude = Math.sin((2 * Math.PI * 440 * index) / sampleRate) * 0.12;
    buffer.writeInt16LE(Math.round(amplitude * 32767), 44 + index * 2);
  }
  return buffer;
}

function readAudioFixture(path: string | undefined): Uint8Array {
  if (!path) return new Uint8Array();
  return readFileSync(resolve(path));
}

function maybeSaveBenchAudio(
  saveDir: string | undefined,
  voice: string,
  audio: Uint8Array,
): string {
  if (!saveDir) return "";
  mkdirSync(saveDir, { recursive: true });
  const safeVoice = voice.replace(/[^a-zA-Z0-9_-]/g, "_");
  const outputPath = resolve(saveDir, `tts-${safeVoice}-${Date.now()}.wav`);
  writeFileSync(outputPath, audio);
  return outputPath;
}

function normalizedChars(text: string): string[] {
  return Array.from(text.replace(/[\s\p{P}\p{S}]/gu, "").toLowerCase());
}

function charRecall(expected: string, actual: string): number {
  const expectedChars = normalizedChars(expected);
  if (expectedChars.length === 0) return 0;
  const actualChars = new Set(normalizedChars(actual));
  const matched = expectedChars.filter((char) => actualChars.has(char)).length;
  return matched / expectedChars.length;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const arrayBuffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(arrayBuffer).set(bytes);
  return arrayBuffer;
}

async function timed<T>(
  operation: () => Promise<T>,
): Promise<{ value: T; latencyMs: number }> {
  const start = performance.now();
  const value = await operation();
  return { value, latencyMs: performance.now() - start };
}

async function readStreamWithFirstChunkTiming(
  response: Response,
  startMs: number,
): Promise<{
  payload: Uint8Array;
  firstChunkMs: number | null;
  completedMs: number;
}> {
  if (!response.body) {
    const payload = new Uint8Array(await response.arrayBuffer());
    const completedMs = performance.now() - startMs;
    return {
      payload,
      firstChunkMs: payload.byteLength > 0 ? completedMs : null,
      completedMs,
    };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let firstChunkMs: number | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value.byteLength === 0) continue;
    if (firstChunkMs === null) firstChunkMs = performance.now() - startMs;
    chunks.push(value);
    totalBytes += value.byteLength;
  }

  const payload = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    payload.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { payload, firstChunkMs, completedMs: performance.now() - startMs };
}

async function fetchHealth(
  name: string,
  url: string,
  token: string,
): Promise<BenchResult> {
  const { value: response, latencyMs } = await timed(() =>
    fetch(`${url}/health`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    }),
  );
  const body = await response.json();
  const health = HealthSchema.parse(body);
  return {
    name,
    ok: response.ok && health.model_loaded,
    latencyMs,
    detail: `vram=${health.vram_mb}MB runtime=${JSON.stringify(health.runtime ?? {})}`,
  };
}

async function benchTts(
  url: string,
  token: string,
  text: string,
  voice: string,
): Promise<TtsBenchResult> {
  const startMs = performance.now();
  const response = await fetch(`${url}/v1/audio/speech`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      input: text,
      voice,
      response_format: "wav",
    }),
  });
  const headerMs = performance.now() - startMs;
  const { payload, firstChunkMs, completedMs } =
    await readStreamWithFirstChunkTiming(response, startMs);
  return {
    result: {
      name: "fish-speech-api.tts",
      ok: response.ok && payload.byteLength > 44,
      latencyMs: completedMs,
      detail: `voice=${voice} bytes=${payload.byteLength} header=${headerMs.toFixed(0)}ms firstChunk=${firstChunkMs?.toFixed(0) ?? "n/a"}ms contentType=${response.headers.get("content-type") ?? ""}`,
    },
    audio: payload,
    firstChunkMs,
    completedMs,
  };
}

function buildVoiceLatencyMilestones(
  tts: TtsBenchResult,
): VoiceLatencyMilestones {
  return {
    userSpeechEndMs: readOptionalNumber("VOICE_BENCH_USER_SPEECH_END_MS"),
    firstUiFeedbackMs: readOptionalNumber("VOICE_BENCH_FIRST_UI_FEEDBACK_MS"),
    assistantSpeakingStartMs: readOptionalNumber(
      "VOICE_BENCH_ASSISTANT_SPEAKING_START_MS",
    ),
    firstTtsChunkMs: tts.firstChunkMs,
    firstRendererPlaybackMs: readOptionalNumber(
      "VOICE_BENCH_FIRST_RENDERER_PLAYBACK_MS",
    ),
  };
}

async function benchStt(
  url: string,
  token: string,
  audio: Uint8Array,
  expectedText: string | undefined,
): Promise<BenchResult> {
  const form = new FormData();
  form.set(
    "file",
    new Blob([toArrayBuffer(audio)], { type: "audio/wav" }),
    "bench.wav",
  );
  form.set("model", "whisper-1");
  form.set("language", "zh");

  const { value: response, latencyMs } = await timed(() =>
    fetch(`${url}/v1/audio/transcriptions`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: form,
    }),
  );
  const body = await response.json();
  const text = z
    .object({ text: z.string(), confidence: z.number() })
    .parse(body);
  const quality = expectedText
    ? ` recall=${charRecall(expectedText, text.text).toFixed(3)} expected=${JSON.stringify(expectedText)}`
    : "";
  return {
    name: "whisper-api.stt",
    ok: response.ok,
    latencyMs,
    detail: `confidence=${text.confidence.toFixed(3)}${quality} text=${JSON.stringify(text.text)}`,
  };
}

function gpuSnapshot(): string {
  try {
    return execFileSync(
      "nvidia-smi",
      [
        "--query-gpu=name,utilization.gpu,memory.used,memory.total,power.draw,power.limit",
        "--format=csv,noheader,nounits",
      ],
      { encoding: "utf8" },
    ).trim();
  } catch (error) {
    return error instanceof Error ? error.message : "nvidia-smi unavailable";
  }
}

function printResult(result: BenchResult): void {
  const status = result.ok ? "ok" : "fail";
  console.log(
    `${status} ${result.name} ${result.latencyMs.toFixed(0)}ms ${result.detail}`,
  );
}

async function main(): Promise<void> {
  const envFile = loadDotEnv(resolve(".env"));
  const whisperUrl = hostUrl(
    readConfig("WHISPER_API_URL", "http://localhost:8001", envFile),
    "http://localhost:8001",
  );
  const fishUrl = hostUrl(
    readConfig("FISH_SPEECH_API_URL", "http://localhost:8002", envFile),
    "http://localhost:8002",
  );
  const whisperToken = readConfig("WHISPER_API_KEY", "", envFile);
  const fishToken = readConfig("FISH_SPEECH_API_KEY", "", envFile);
  const voice = readConfig("AGENT_TTS_VOICE", "default", envFile);
  const text = readConfig(
    "VOICE_BENCH_TEXT",
    "你好，帮我看一下桌面上的项目。",
    envFile,
  );
  const saveDir = process.env["VOICE_BENCH_SAVE_DIR"];
  const audio = readAudioFixture(process.env["VOICE_BENCH_AUDIO"]);

  console.log(`gpu.before ${gpuSnapshot()}`);
  const healthResults = [
    await fetchHealth("whisper-api.health", whisperUrl, whisperToken),
    await fetchHealth("fish-speech-api.health", fishUrl, fishToken),
  ];
  const tts = await benchTts(fishUrl, fishToken, text, voice);
  const latencyMilestones = buildVoiceLatencyMilestones(tts);
  const savedPath = maybeSaveBenchAudio(saveDir, voice, tts.audio);
  const sttAudio = audio.byteLength > 0 ? audio : tts.audio;
  const sttExpectedText =
    audio.byteLength > 0 ? process.env["VOICE_BENCH_EXPECTED_TEXT"] : text;
  const results = [
    ...healthResults,
    tts.result,
    await benchStt(whisperUrl, whisperToken, sttAudio, sttExpectedText),
  ];
  for (const result of results) printResult(result);
  console.log(`voice.latency.milestones ${JSON.stringify(latencyMilestones)}`);
  if (savedPath) console.log(`audio.saved ${savedPath}`);
  console.log(`gpu.after ${gpuSnapshot()}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
