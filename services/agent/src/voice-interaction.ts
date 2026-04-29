import {
  DOMAIN_VOCABULARY,
  VOICE_CONFIDENCE,
  VOICE_RECOVERY_MESSAGES,
  type VoiceRecoveryMessageKey,
} from "@voiceagent/shared-types";
import type { VoiceSessionEvent } from "@voiceagent/voice-protocol";

export type RecognitionContextInput = {
  toolNames?: readonly string[];
  workspaceTerms?: readonly string[];
  activeTask?: string | undefined;
};

export type TranscriptPlanningInput = {
  transcript: string;
  confidence?: number | undefined;
  threshold?: number | undefined;
};

export type TranscriptPlanningDecision =
  | { action: "proceed" }
  | { action: "clarify"; prompt: string }
  | { action: "hold"; reason: "incomplete_intent" };

export type RecoverableFailureInput = {
  source: "stt" | "llm" | "tts" | "network" | "gpu" | "tool";
  messageKey: VoiceRecoveryMessageKey;
  retryable: boolean;
  createdAt: number;
};

function uniqueNonEmpty(values: readonly string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

export function buildRecognitionContext(
  input: RecognitionContextInput,
): string {
  const sections = [
    ...DOMAIN_VOCABULARY,
    ...(input.toolNames ?? []),
    ...(input.workspaceTerms ?? []),
    ...(input.activeTask ? [input.activeTask] : []),
  ];
  return uniqueNonEmpty(sections).join("\n");
}

export function createClarificationPrompt(transcript: string): string {
  return `我听到的是「${transcript}」，请确认？`;
}

export function shouldHoldForMoreSpeech(transcript: string): boolean {
  const normalized = transcript.trim();
  if (!normalized) return true;

  const fillerEndingPattern = /(嗯|呃|那个|就是|然后|等一下|我想想)$/u;
  if (fillerEndingPattern.test(normalized)) return true;

  const incompleteCommandPattern =
    /^(帮我|请|麻烦)?(查|查一下|看|看一下|处理|处理一下|找|找一下|总结|分析)(这个|那个|这些|一下)?$/u;
  if (incompleteCommandPattern.test(normalized)) return true;

  const riskyVagueFilePattern = /(处理|清理|弄一下).*(文件|项目|目录)$/u;
  if (riskyVagueFilePattern.test(normalized)) return true;

  return false;
}

export function evaluateTranscriptForPlanning(
  input: TranscriptPlanningInput,
): TranscriptPlanningDecision {
  const threshold = input.threshold ?? VOICE_CONFIDENCE.DEFAULT_THRESHOLD;
  const confidence = input.confidence;
  const hasUsableConfidence = typeof confidence === "number" && confidence > 0;
  if (hasUsableConfidence && confidence < threshold) {
    return {
      action: "clarify",
      prompt: createClarificationPrompt(input.transcript),
    };
  }

  if (shouldHoldForMoreSpeech(input.transcript)) {
    return { action: "hold", reason: "incomplete_intent" };
  }

  return { action: "proceed" };
}

export function createRecoverableFailureEvent(
  input: RecoverableFailureInput,
): VoiceSessionEvent {
  return {
    type: "voice:recoverable-failure",
    id: `voice:recoverable-failure:${input.createdAt}:${input.source}`,
    source: input.source,
    messageKey: input.messageKey,
    message: VOICE_RECOVERY_MESSAGES[input.messageKey],
    retryable: input.retryable,
    createdAt: input.createdAt,
  };
}
