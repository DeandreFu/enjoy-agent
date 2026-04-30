import type {
  ToolAuditEntry,
  ToolConfirmationRequest,
  VoiceSessionEvent,
} from "@voiceagent/voice-protocol";

export type DesktopConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "error";

export type VoiceSurfaceState =
  | "offline"
  | "connecting"
  | "idle"
  | "listening"
  | "holding"
  | "thinking"
  | "speaking"
  | "interrupted"
  | "clarifying"
  | "tool"
  | "recovering"
  | "error";

export type VoiceOrbState =
  | "idle"
  | "listening"
  | "holding"
  | "thinking"
  | "speaking"
  | "interrupted"
  | "recovering"
  | "error";

export type TranscriptSegmentReview = {
  text: string;
  confidenceLabel: string;
  startLabel: string | null;
  endLabel: string | null;
};

export type TranscriptReview = {
  id: string;
  text: string;
  confidence: number | null;
  confidenceLabel: string;
  needsReview: boolean;
  segments: TranscriptSegmentReview[];
};

export type SurfaceActions = {
  canDisconnect: boolean;
  canMute: boolean;
  canReviewTranscript: boolean;
  canRetry: boolean;
  canDismissFailure: boolean;
  hasToolConfirmation: boolean;
};

export type VoiceSurfacePresentation = {
  surfaceState: VoiceSurfaceState;
  orbState: VoiceOrbState;
  stateLabel: string;
  stateDescription: string;
  assistiveLabel: string;
  actions: SurfaceActions;
  transcriptReview: TranscriptReview | null;
  clarification: Extract<
    VoiceSessionEvent,
    { type: "voice:clarification" }
  > | null;
  recovery: Extract<
    VoiceSessionEvent,
    { type: "voice:recoverable-failure" }
  > | null;
  activeConfirmation: ToolConfirmationRequest | null;
};

export type VoiceSurfacePresentationInput = {
  connectionStatus: DesktopConnectionStatus;
  voiceEvents: VoiceSessionEvent[];
  confirmationRequests: ToolConfirmationRequest[];
  toolEntries: ToolAuditEntry[];
};

const LOW_CONFIDENCE_THRESHOLD = 0.7;

const AGENT_STATE_LABELS = {
  initializing: "Starting",
  idle: "Ready",
  listening: "Listening",
  holding: "Holding",
  clarifying: "Clarifying",
  thinking: "Thinking",
  speaking: "Speaking",
  interrupted: "Interrupted",
  recovering: "Recovering",
} as const;

function latestEventOfType<EventType extends VoiceSessionEvent["type"]>(
  events: VoiceSessionEvent[],
  type: EventType,
): Extract<VoiceSessionEvent, { type: EventType }> | null {
  const event = [...events].reverse().find((item) => item.type === type);
  return event
    ? (event as Extract<VoiceSessionEvent, { type: EventType }>)
    : null;
}

function latestVoiceEvent(
  events: VoiceSessionEvent[],
): VoiceSessionEvent | null {
  return (
    [...events].sort((left, right) => right.createdAt - left.createdAt)[0] ??
    null
  );
}

function latestActiveError(
  events: VoiceSessionEvent[],
): Extract<VoiceSessionEvent, { type: "voice:error" }> | null {
  const latestError = latestEventOfType(events, "voice:error");
  const latest = latestVoiceEvent(events);
  if (!latestError || !latest || latest.id !== latestError.id) return null;
  return latestError;
}

function formatConfidence(confidence: number | null): string {
  return confidence === null
    ? "Confidence unavailable"
    : `${Math.round(confidence * 100)}% confidence`;
}

function formatTimestampLabel(milliseconds: number | undefined): string | null {
  if (milliseconds === undefined) return null;
  return `${(milliseconds / 1000).toFixed(1)}s`;
}

function isTranscriptReviewable(
  event: Extract<VoiceSessionEvent, { type: "voice:transcript" }>,
): boolean {
  if (!event.isFinal) return false;
  if (
    event.confidence !== undefined &&
    event.confidence < LOW_CONFIDENCE_THRESHOLD
  ) {
    return true;
  }
  return Boolean(
    event.segments?.some(
      (segment) =>
        segment.confidence !== undefined &&
        segment.confidence < LOW_CONFIDENCE_THRESHOLD,
    ),
  );
}

function mapAgentStateToOrbState(
  state: Extract<VoiceSessionEvent, { type: "voice:agent-state" }>["newState"],
): VoiceOrbState {
  if (state === "initializing" || state === "clarifying") return "holding";
  return state;
}

export function getLatestTranscriptReview(
  events: VoiceSessionEvent[],
): TranscriptReview | null {
  const transcript = [...events]
    .reverse()
    .filter(
      (
        event,
      ): event is Extract<VoiceSessionEvent, { type: "voice:transcript" }> =>
        event.type === "voice:transcript",
    )
    .find(isTranscriptReviewable);

  if (!transcript) return null;
  const confidence = transcript.confidence ?? null;

  return {
    id: transcript.id,
    text: transcript.transcript,
    confidence,
    confidenceLabel: formatConfidence(confidence),
    needsReview: true,
    segments:
      transcript.segments?.map((segment) => ({
        text: segment.text,
        confidenceLabel: formatConfidence(segment.confidence ?? null),
        startLabel: formatTimestampLabel(segment.startMs),
        endLabel: formatTimestampLabel(segment.endMs),
      })) ?? [],
  };
}

export function formatVoiceActivityLabel(
  item: VoiceSessionEvent | ToolAuditEntry,
): string {
  if ("toolName" in item) {
    return `${item.toolName} ${item.decision} in ${item.durationMs}ms`;
  }

  switch (item.type) {
    case "voice:agent-state":
      return `Agent ${item.newState}`;
    case "voice:user-state":
      return `User ${item.newState}`;
    case "voice:transcript":
      return item.isFinal
        ? `Final transcript: ${item.transcript}`
        : `Live transcript: ${item.transcript}`;
    case "voice:clarification":
      return `Clarification ${Math.round(item.confidence * 100)}%: ${item.transcript}`;
    case "voice:interruption":
      return item.reason === "user_speech"
        ? "Interrupted by user speech"
        : `Interruption ${item.reason}`;
    case "voice:recoverable-failure":
      return `Recoverable ${item.source} failure`;
    case "voice:message":
      return `${item.role}: ${item.content}`;
    case "voice:metric":
      return item.durationMs
        ? `${item.metricType} ${Math.round(item.durationMs)}ms`
        : item.metricType;
    case "voice:error":
      return `Error: ${item.message}`;
  }
}

export function createVoiceSurfacePresentation({
  connectionStatus,
  voiceEvents,
  confirmationRequests,
  toolEntries,
}: VoiceSurfacePresentationInput): VoiceSurfacePresentation {
  const activeConfirmation = confirmationRequests[0] ?? null;
  const latestToolEntry = toolEntries[0] ?? null;
  const latestError = latestActiveError(voiceEvents);
  const recovery = latestEventOfType(voiceEvents, "voice:recoverable-failure");
  const interruption = latestEventOfType(voiceEvents, "voice:interruption");
  const clarification = latestEventOfType(voiceEvents, "voice:clarification");
  const agentState = latestEventOfType(voiceEvents, "voice:agent-state");
  const userState = latestEventOfType(voiceEvents, "voice:user-state");
  const transcriptReview = getLatestTranscriptReview(voiceEvents);

  let surfaceState: VoiceSurfaceState = "offline";
  let orbState: VoiceOrbState = "idle";
  let stateLabel = "Disconnected";
  let stateDescription = "Connect to start a desktop voice session.";

  if (connectionStatus === "connecting") {
    surfaceState = "connecting";
    orbState = "thinking";
    stateLabel = "Connecting";
    stateDescription = "Preparing the desktop voice session.";
  } else if (connectionStatus === "error" || latestError) {
    surfaceState = "error";
    orbState = "error";
    stateLabel = "Error";
    stateDescription =
      latestError?.message ?? "The voice session needs attention.";
  } else if (activeConfirmation) {
    surfaceState = "tool";
    orbState = "thinking";
    stateLabel = "Tool approval";
    stateDescription = `${activeConfirmation.toolName} is waiting for approval.`;
  } else if (recovery) {
    surfaceState = "recovering";
    orbState = "recovering";
    stateLabel = "Recovering";
    stateDescription = recovery.message;
  } else if (interruption) {
    surfaceState = "interrupted";
    orbState = "interrupted";
    stateLabel = "Interrupted";
    stateDescription =
      interruption.reason === "user_speech"
        ? "The assistant paused for user speech."
        : `The assistant was interrupted by ${interruption.reason}.`;
  } else if (clarification) {
    surfaceState = "clarifying";
    orbState = "holding";
    stateLabel = "Clarifying";
    stateDescription = clarification.prompt;
  } else if (latestToolEntry && connectionStatus === "connected") {
    surfaceState = "tool";
    orbState = "thinking";
    stateLabel = "Tool activity";
    stateDescription = latestToolEntry.summary;
  } else if (connectionStatus === "connected") {
    const userStateIsNewer =
      userState && (!agentState || userState.createdAt > agentState.createdAt);
    const nextState = agentState?.newState ?? "idle";
    if (userStateIsNewer && userState.newState === "speaking") {
      surfaceState = "listening";
      orbState = "listening";
      stateLabel = "Listening";
    } else if (userStateIsNewer && userState.oldState === "speaking") {
      surfaceState = "thinking";
      orbState = "thinking";
      stateLabel = "Thinking";
    } else {
      surfaceState = nextState === "initializing" ? "thinking" : nextState;
      orbState = mapAgentStateToOrbState(nextState);
      stateLabel = AGENT_STATE_LABELS[nextState];
    }
    stateDescription = "Voice session is ready for natural speech.";
  }

  const canUseSessionControls = connectionStatus === "connected";

  return {
    surfaceState,
    orbState,
    stateLabel,
    stateDescription,
    assistiveLabel: `${stateLabel}. ${stateDescription}`,
    actions: {
      canDisconnect: canUseSessionControls,
      canMute: canUseSessionControls,
      canReviewTranscript: Boolean(transcriptReview || clarification),
      canRetry: Boolean(recovery?.retryable),
      canDismissFailure: Boolean(recovery),
      hasToolConfirmation: Boolean(activeConfirmation),
    },
    transcriptReview,
    clarification,
    recovery,
    activeConfirmation,
  };
}
