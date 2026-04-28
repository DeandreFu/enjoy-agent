import { describe, expect, it } from "vitest";
import { normaliseDockerLogLine } from "../model-service-logs.js";

describe("normaliseDockerLogLine", () => {
  it("accepts whisper-api as an NDJSON source", () => {
    const line = normaliseDockerLogLine(
      JSON.stringify({
        level: "info",
        event: "whisper.transcribed",
        duration_ms: 82,
      }),
      "run-1",
      "whisper-api",
    );

    expect(line.source).toBe("whisper-api");
    expect(line.event).toBe("whisper.transcribed");
    expect(line.level).toBe("info");
  });

  it("accepts fish-speech-api as an NDJSON source", () => {
    const line = normaliseDockerLogLine(
      "TTS stream stalled after producing audio",
      "run-1",
      "fish-speech-api",
    );

    expect(line.source).toBe("fish-speech-api");
    expect(line.event).toBe("fish-speech-api.line");
    expect(line.level).toBe("info");
  });
});
