import { voice } from "@livekit/agents";
import type { VoiceSessionEvent } from "@voiceagent/voice-protocol";

type PublishableRoom = {
  localParticipant?: {
    publishData: (
      data: Uint8Array,
      options: { reliable: boolean },
    ) => Promise<void>;
  };
};

type UserInputEvent = {
  transcript: string;
  isFinal: boolean;
  language: string | null;
  confidence?: number;
  segments?: Array<{
    text: string;
    confidence?: number;
    avgLogprob?: number;
    startMs?: number;
    endMs?: number;
  }>;
  createdAt: number;
};

type AgentStateEvent = {
  oldState: "initializing" | "idle" | "listening" | "thinking" | "speaking";
  newState: "initializing" | "idle" | "listening" | "thinking" | "speaking";
  createdAt: number;
};

type UserStateEvent = {
  oldState: "speaking" | "listening" | "away";
  newState: "speaking" | "listening" | "away";
  createdAt: number;
};

type ConversationItemEvent = {
  item: {
    role?: string;
    textContent?: string;
  };
  createdAt: number;
};

type MetricsEvent = {
  metrics: {
    type?: string;
    label?: string;
    durationMs?: number;
    audioDurationMs?: number;
  };
  createdAt: number;
};

type RuntimeErrorEvent = {
  error: unknown;
  createdAt: number;
};

type OverlappingSpeechEvent = {
  detectedAt: number;
  isInterruption: boolean;
};

let eventCounter = 0;

function nextEventId(
  type: VoiceSessionEvent["type"],
  createdAt: number,
): string {
  eventCounter += 1;
  return `${type}:${createdAt}:${eventCounter}`;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Unknown voice runtime error";
}

function publishVoiceEvent(
  room: PublishableRoom,
  event: VoiceSessionEvent,
): void {
  if (!room.localParticipant) return;
  const data = new TextEncoder().encode(JSON.stringify(event));
  room.localParticipant.publishData(data, { reliable: true }).catch(() => {
    // Best-effort UI telemetry must not interrupt the voice session.
  });
}

export function attachVoiceEventForwarding(
  session: voice.AgentSession,
  room: PublishableRoom,
): void {
  session.on(
    voice.AgentSessionEventTypes.UserInputTranscribed,
    (eventValue: unknown): void => {
      const event = eventValue as UserInputEvent;
      publishVoiceEvent(room, {
        type: "voice:transcript",
        id: nextEventId("voice:transcript", event.createdAt),
        transcript: event.transcript,
        isFinal: event.isFinal,
        language: event.language,
        confidence: event.confidence,
        segments: event.segments,
        createdAt: event.createdAt,
      });
    },
  );

  session.on(
    voice.AgentSessionEventTypes.AgentStateChanged,
    (eventValue: unknown): void => {
      const event = eventValue as AgentStateEvent;
      publishVoiceEvent(room, {
        type: "voice:agent-state",
        id: nextEventId("voice:agent-state", event.createdAt),
        oldState: event.oldState,
        newState: event.newState,
        createdAt: event.createdAt,
      });
    },
  );

  session.on(
    voice.AgentSessionEventTypes.UserStateChanged,
    (eventValue: unknown): void => {
      const event = eventValue as UserStateEvent;
      publishVoiceEvent(room, {
        type: "voice:user-state",
        id: nextEventId("voice:user-state", event.createdAt),
        oldState: event.oldState,
        newState: event.newState,
        createdAt: event.createdAt,
      });
    },
  );

  session.on(
    voice.AgentSessionEventTypes.ConversationItemAdded,
    (eventValue: unknown): void => {
      const event = eventValue as ConversationItemEvent;
      if (event.item.role !== "assistant" || !event.item.textContent?.trim()) {
        return;
      }
      publishVoiceEvent(room, {
        type: "voice:message",
        id: nextEventId("voice:message", event.createdAt),
        role: "assistant",
        content: event.item.textContent,
        createdAt: event.createdAt,
      });
    },
  );

  session.on(
    voice.AgentSessionEventTypes.MetricsCollected,
    (eventValue: unknown): void => {
      const event = eventValue as MetricsEvent;
      publishVoiceEvent(room, {
        type: "voice:metric",
        id: nextEventId("voice:metric", event.createdAt),
        metricType: event.metrics.type ?? "unknown_metrics",
        label: event.metrics.label,
        durationMs: event.metrics.durationMs,
        audioDurationMs: event.metrics.audioDurationMs,
        createdAt: event.createdAt,
      });
    },
  );

  session.on(
    voice.AgentSessionEventTypes.Error,
    (eventValue: unknown): void => {
      const event = eventValue as RuntimeErrorEvent;
      publishVoiceEvent(room, {
        type: "voice:error",
        id: nextEventId("voice:error", event.createdAt),
        message: errorMessage(event.error),
        createdAt: event.createdAt,
      });
    },
  );

  session.on(
    voice.AgentSessionEventTypes.OverlappingSpeech,
    (eventValue: unknown): void => {
      const event = eventValue as OverlappingSpeechEvent;
      publishVoiceEvent(room, {
        type: "voice:interruption",
        id: nextEventId("voice:interruption", event.detectedAt),
        phase: event.isInterruption ? "vad-confirmed" : "energy-detected",
        reason: "user_speech",
        createdAt: event.detectedAt,
      });
    },
  );
}
