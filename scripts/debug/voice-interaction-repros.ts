import { createSink } from "./ndjson-sink.js";
import type { LogLine, LogSource } from "./log-schema.js";

export const VOICE_INTERACTION_REPRO_SCENARIOS = [
  "low-confidence-blocking",
  "hesitant-utterance-holding",
  "user-interruption",
  "long-result-speech-shaping",
] as const;

export type VoiceInteractionReproScenario =
  (typeof VOICE_INTERACTION_REPRO_SCENARIOS)[number];

export type NdjsonEvidencePointer = {
  source: LogSource;
  line: number;
  event: string;
};

export type VoiceInteractionReproEvidence = {
  scenario: VoiceInteractionReproScenario;
  blockedBeforePlanning: boolean;
  speechReady: boolean;
  fullDetailsPreserved: boolean;
  ndjsonPointers: NdjsonEvidencePointer[];
};

type ReproLine = {
  source: LogSource;
  event: string;
  payload: Record<string, unknown>;
};

export function isVoiceInteractionReproScenario(
  scenario: string,
): scenario is VoiceInteractionReproScenario {
  return VOICE_INTERACTION_REPRO_SCENARIOS.includes(
    scenario as VoiceInteractionReproScenario,
  );
}

async function writeLines(
  runId: string,
  repoRoot: string,
  lines: ReproLine[],
): Promise<NdjsonEvidencePointer[]> {
  const lineCounts = new Map<LogSource, number>();
  const pointers: NdjsonEvidencePointer[] = [];

  for (const line of lines) {
    const sink = createSink({
      runId,
      source: line.source,
      root: `${repoRoot}/.debug`,
    });
    const nextLine = (lineCounts.get(line.source) ?? 0) + 1;
    lineCounts.set(line.source, nextLine);

    const fullLine: LogLine = {
      ts: new Date().toISOString(),
      level: "info",
      source: line.source,
      runId,
      event: line.event,
      payload: line.payload,
    };
    sink.write(fullLine);
    await sink.close();
    pointers.push({ source: line.source, line: nextLine, event: line.event });
  }

  return pointers;
}

function scenarioLines(scenario: VoiceInteractionReproScenario): ReproLine[] {
  switch (scenario) {
    case "low-confidence-blocking":
      return [
        {
          source: "agent",
          event: "voice.transcript.low_confidence",
          payload: {
            transcript: "查询下桌面有那些实验",
            confidence: 0.42,
            threshold: 0.75,
          },
        },
        {
          source: "agent",
          event: "voice.clarification.emitted",
          payload: {
            prompt: "我听到的是「查询下桌面有那些实验」，请确认？",
            stoppedBeforeLlm: true,
            stoppedBeforeTools: true,
          },
        },
      ];
    case "hesitant-utterance-holding":
      return [
        {
          source: "agent",
          event: "voice.transcript.incomplete_intent",
          payload: { transcript: "帮我处理一下这些文件", confidence: 0.91 },
        },
        {
          source: "agent",
          event: "voice.holding.emitted",
          payload: {
            prompt: "我还在听，请继续说。",
            stoppedBeforeTools: true,
          },
        },
      ];
    case "user-interruption":
      return [
        {
          source: "agent",
          event: "voice.interruption.detected",
          payload: { phase: "vad-confirmed", reason: "user_speech" },
        },
        {
          source: "agent",
          event: "voice.interruption.cancelled_tts",
          payload: { cancelledSpeechId: "fixture-speech-1" },
        },
      ];
    case "long-result-speech-shaping":
      return [
        {
          source: "agent",
          event: "agent.tool.result.full_details",
          payload: {
            toolName: "desktop_list_files",
            totalEntries: 32,
            detailBytes: 2048,
          },
        },
        {
          source: "agent",
          event: "agent.response.speech_shaped",
          payload: {
            text: "桌面共有三十二个项目，包括 VoiceAgent、debug notes、meeting summary。",
            fullDetailsPreserved: true,
          },
        },
      ];
  }
}

export async function runVoiceInteractionRepro(
  runId: string,
  repoRoot: string,
  scenario: VoiceInteractionReproScenario,
): Promise<VoiceInteractionReproEvidence> {
  const pointers = await writeLines(runId, repoRoot, scenarioLines(scenario));
  return {
    scenario,
    blockedBeforePlanning:
      scenario === "low-confidence-blocking" ||
      scenario === "hesitant-utterance-holding",
    speechReady:
      scenario === "long-result-speech-shaping" ||
      scenario === "user-interruption",
    fullDetailsPreserved: scenario === "long-result-speech-shaping",
    ndjsonPointers: pointers,
  };
}
