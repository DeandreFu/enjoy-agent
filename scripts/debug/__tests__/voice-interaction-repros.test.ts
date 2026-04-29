import { describe, expect, it, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  VOICE_INTERACTION_REPRO_SCENARIOS,
  isVoiceInteractionReproScenario,
  runVoiceInteractionRepro,
} from "../voice-interaction-repros.js";

let tmpRoot: string;

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "voiceagent-voice-repro-"));
});

afterEach(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe("VOICE_INTERACTION_REPRO_SCENARIOS", () => {
  it("defines low-confidence, holding, interruption, and long-result scenarios", () => {
    expect(VOICE_INTERACTION_REPRO_SCENARIOS).toEqual([
      "low-confidence-blocking",
      "hesitant-utterance-holding",
      "user-interruption",
      "long-result-speech-shaping",
    ]);
  });

  it("recognizes voice interaction scenarios", () => {
    expect(isVoiceInteractionReproScenario("user-interruption")).toBe(true);
    expect(isVoiceInteractionReproScenario("desktop-list-files-voice")).toBe(
      false,
    );
  });
});

describe("runVoiceInteractionRepro", () => {
  it("records NDJSON pointers for low-confidence blocking", async () => {
    const evidence = await runVoiceInteractionRepro(
      "run-1",
      tmpRoot,
      "low-confidence-blocking",
    );

    expect(evidence).toMatchObject({
      scenario: "low-confidence-blocking",
      blockedBeforePlanning: true,
      ndjsonPointers: [
        { source: "agent", line: 1, event: "voice.transcript.low_confidence" },
        { source: "agent", line: 2, event: "voice.clarification.emitted" },
      ],
    });

    expect(
      fs.readFileSync(
        path.join(tmpRoot, ".debug", "logs", "run-1", "agent.ndjson"),
        "utf8",
      ),
    ).toContain("voice.clarification.emitted");
  });

  it("records NDJSON pointers for interruption and speech shaping", async () => {
    const interruption = await runVoiceInteractionRepro(
      "run-2",
      tmpRoot,
      "user-interruption",
    );
    const speechShaping = await runVoiceInteractionRepro(
      "run-3",
      tmpRoot,
      "long-result-speech-shaping",
    );

    expect(interruption.ndjsonPointers).toContainEqual({
      source: "agent",
      line: 2,
      event: "voice.interruption.cancelled_tts",
    });
    expect(speechShaping).toMatchObject({
      fullDetailsPreserved: true,
      speechReady: true,
    });
  });
});
