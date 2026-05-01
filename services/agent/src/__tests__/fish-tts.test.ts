import { describe, expect, it } from "vitest";
import { initializeLogger } from "@livekit/agents";
import { FishTTS, type FishTTSTimingMarker } from "../plugins/fish-tts.js";

initializeLogger({ pretty: false });

function pcmBytes(byteLength: number): Uint8Array {
  const bytes = new Uint8Array(byteLength);
  for (let index = 0; index < bytes.length; index += 2) {
    bytes[index] = index % 255;
    bytes[index + 1] = 0;
  }
  return bytes;
}

describe("FishTTS", () => {
  it("forwards streamed HTTP chunks before the response completes", async () => {
    let releaseFinalChunk: (() => void) | null = null;
    let finalChunkReleased = false;
    const timings: FishTTSTimingMarker[] = [];
    const finalChunk = new Promise<void>((resolve) => {
      releaseFinalChunk = () => {
        finalChunkReleased = true;
        resolve();
      };
    });
    const body = new ReadableStream<Uint8Array>({
      start(controller): void {
        controller.enqueue(pcmBytes(9_600));
        void finalChunk.then(() => {
          controller.enqueue(pcmBytes(2_400));
          controller.close();
        });
      },
    });
    const fetchImpl: typeof fetch = async () =>
      new Response(body, {
        status: 200,
        headers: { "content-type": "audio/pcm" },
      });
    const tts = new FishTTS({
      baseURL: "http://fish-speech-api:8002/v1",
      apiKey: "test-key",
      voice: "default",
      speed: 1,
      fetchImpl,
      onTiming: (marker) => timings.push(marker),
    });

    const stream = tts.synthesize("你好");
    const firstFrame = await stream.next();

    expect(firstFrame.done).toBe(false);
    expect(firstFrame.value.frame.samplesPerChannel).toBeGreaterThan(0);
    expect(finalChunkReleased).toBe(false);
    expect(timings.map((marker) => marker.event)).toEqual([
      "agent.tts.request",
      "agent.tts.first_chunk",
      "agent.tts.first_audio_frame",
    ]);

    releaseFinalChunk?.();
    while (true) {
      const nextFrame = await stream.next();
      if (nextFrame.done) break;
    }
    await tts.close();
  });
});
