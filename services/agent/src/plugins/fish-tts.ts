import {
  AudioByteStream,
  shortuuid,
  tts,
  type APIConnectOptions,
} from "@livekit/agents";

const FISH_TTS_SAMPLE_RATE = 24_000;
const FISH_TTS_CHANNELS = 1;
const FISH_TTS_FRAME_SAMPLES = 1_200;

export type FishTTSTimingEvent =
  | "agent.tts.request"
  | "agent.tts.first_chunk"
  | "agent.tts.first_audio_frame";

export type FishTTSTimingMarker = {
  event: FishTTSTimingEvent;
  timestampMs: number;
  textLength: number;
  chunkBytes?: number;
  frameSamples?: number;
};

type FishTTSOptions = {
  baseURL: string;
  apiKey: string;
  model?: string;
  voice: string;
  speed: number;
  fetchImpl?: typeof fetch;
  onTiming?: (marker: FishTTSTimingMarker) => void;
};

type ResolvedFishTTSOptions = Required<
  Pick<
    FishTTSOptions,
    | "apiKey"
    | "baseURL"
    | "model"
    | "voice"
    | "speed"
    | "fetchImpl"
    | "onTiming"
  >
>;

function normalizeOpenAIBaseURL(baseURL: string): string {
  const trimmed = baseURL.replace(/\/+$/, "");
  return trimmed.endsWith("/v1") ? trimmed : `${trimmed}/v1`;
}

function emitDefaultTimingMarker(marker: FishTTSTimingMarker): void {
  console.log(
    JSON.stringify({
      ts: new Date(marker.timestampMs).toISOString(),
      level: "info",
      source: "agent",
      event: marker.event,
      payload: marker,
    }),
  );
}

export class FishTTS extends tts.TTS {
  public readonly label = "fish-speech.TTS";
  private readonly options: ResolvedFishTTSOptions;

  public constructor(options: FishTTSOptions) {
    super(FISH_TTS_SAMPLE_RATE, FISH_TTS_CHANNELS, { streaming: false });
    this.options = {
      ...options,
      model: options.model ?? "tts-1",
      fetchImpl: options.fetchImpl ?? fetch,
      onTiming: options.onTiming ?? emitDefaultTimingMarker,
    };
  }

  public override get model(): string {
    return this.options.model;
  }

  public get baseURL(): string {
    return this.options.baseURL;
  }

  public get speed(): number {
    return this.options.speed;
  }

  public override get provider(): string {
    try {
      return new URL(this.options.baseURL).host;
    } catch {
      return "fish-speech-api";
    }
  }

  public emitTiming(marker: FishTTSTimingMarker): void {
    this.options.onTiming?.(marker);
  }

  public synthesize(
    text: string,
    connOptions?: APIConnectOptions,
    abortSignal?: AbortSignal,
  ): tts.ChunkedStream {
    return new FishTTSChunkedStream(
      this,
      text,
      this.options,
      connOptions,
      abortSignal,
    );
  }

  public stream(): tts.SynthesizeStream {
    throw new Error("Streaming input is not supported by Fish Speech TTS");
  }
}

class FishTTSChunkedStream extends tts.ChunkedStream {
  public readonly label = "fish-speech.ChunkedStream";

  public constructor(
    private readonly fishTTS: FishTTS,
    text: string,
    private readonly options: ResolvedFishTTSOptions,
    connOptions?: APIConnectOptions,
    abortSignal?: AbortSignal,
  ) {
    super(text, fishTTS, connOptions, abortSignal);
  }

  protected async run(): Promise<void> {
    const requestId = shortuuid();
    const segmentId = requestId;
    const text = this.inputText;
    const startedAt = Date.now();
    this.fishTTS.emitTiming({
      event: "agent.tts.request",
      timestampMs: startedAt,
      textLength: text.length,
    });

    const response = await this.options.fetchImpl(
      `${this.options.baseURL}/audio/speech`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.options.apiKey}`,
        },
        body: JSON.stringify({
          input: text,
          model: this.options.model,
          voice: this.options.voice,
          response_format: "pcm",
          speed: this.options.speed,
        }),
        signal: this.abortSignal,
      },
    );

    if (!response.ok) {
      throw new Error(`Fish Speech TTS failed with HTTP ${response.status}`);
    }
    if (!response.body) {
      throw new Error("Fish Speech TTS response body is empty");
    }

    const audioByteStream = new AudioByteStream(
      FISH_TTS_SAMPLE_RATE,
      FISH_TTS_CHANNELS,
      FISH_TTS_FRAME_SAMPLES,
    );
    const reader = response.body.getReader();
    let sawChunk = false;
    let sawFrame = false;
    let lastFrame: ReturnType<AudioByteStream["write"]>[number] | undefined;

    const sendLastFrame = (final: boolean): void => {
      if (!lastFrame) return;
      this.queue.put({ requestId, segmentId, frame: lastFrame, final });
      if (!sawFrame) {
        sawFrame = true;
        this.fishTTS.emitTiming({
          event: "agent.tts.first_audio_frame",
          timestampMs: Date.now(),
          textLength: text.length,
          frameSamples: lastFrame.samplesPerChannel,
        });
      }
      lastFrame = undefined;
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value.byteLength === 0) continue;
        if (!sawChunk) {
          sawChunk = true;
          this.fishTTS.emitTiming({
            event: "agent.tts.first_chunk",
            timestampMs: Date.now(),
            textLength: text.length,
            chunkBytes: value.byteLength,
          });
        }
        for (const frame of audioByteStream.write(value)) {
          sendLastFrame(false);
          lastFrame = frame;
        }
      }
    } finally {
      reader.releaseLock();
    }

    for (const frame of audioByteStream.flush()) {
      sendLastFrame(false);
      lastFrame = frame;
    }
    sendLastFrame(true);
  }
}

export function createFishTTS(): FishTTS {
  const baseURL = process.env["FISH_SPEECH_API_URL"];
  const apiKey = process.env["FISH_SPEECH_API_KEY"] ?? "no-key";
  const voice = process.env["AGENT_TTS_VOICE"] ?? "alloy";
  const speed = Number(process.env["AGENT_TTS_SPEED"] ?? "1.15");

  if (!baseURL) throw new Error("FISH_SPEECH_API_URL env var is required");

  return new FishTTS({
    baseURL: normalizeOpenAIBaseURL(baseURL),
    apiKey,
    speed: Number.isFinite(speed) ? speed : 1.15,
    voice,
  });
}
