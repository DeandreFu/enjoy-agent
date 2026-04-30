import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { JSX } from "react";
import { z } from "zod";
import {
  ToolConfirmationRequestSchema,
  type ToolConfirmationRequest,
  type VoiceSessionEvent,
} from "@voiceagent/voice-protocol";
import { useDesktopSession } from "@/hooks/useDesktopSession";
import { VoiceOrb } from "@/components/VoiceOrb";
import {
  computeIslandState,
  type IslandIntent,
  type IslandState,
} from "@/lib/island-state";
import {
  createVoiceSurfacePresentation,
  type VoiceSurfacePresentation,
} from "@/lib/voice-surface";
import "./FloatingIsland.css";

type Props = {
  onDisconnect: () => void;
  onSignOut: () => void;
};

const TRANSCRIPT_LINE_LIMIT = 6;
const IDLE_TICK_MS = 1_000;
const CONVERSATION_STORAGE_KEY = "voice-session:messages";

const ConversationMessageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  createdAt: z.number(),
});
const ConversationMessagesSchema = z.array(ConversationMessageSchema);
type ConversationMessage = z.infer<typeof ConversationMessageSchema>;

type CompactTurn = {
  id: string;
  role: "user" | "assistant";
  text: string;
  isFinal: boolean;
};

function takeLastCompactTurns(input: {
  voiceEvents: VoiceSessionEvent[];
  messages: ConversationMessage[];
  limit: number;
}): CompactTurn[] {
  const turns: CompactTurn[] = input.messages.map((message) => ({
    id: message.id,
    role: message.role,
    text: message.content,
    isFinal: true,
  }));

  const latestPartial = [...input.voiceEvents]
    .reverse()
    .find(
      (
        event,
      ): event is Extract<VoiceSessionEvent, { type: "voice:transcript" }> =>
        event.type === "voice:transcript" && !event.isFinal,
    );
  if (latestPartial) {
    turns.push({
      id: latestPartial.id,
      role: "user",
      text: latestPartial.transcript,
      isFinal: false,
    });
  }

  return turns.slice(-input.limit);
}

function deriveTaskLabel(presentation: VoiceSurfacePresentation): string {
  if (presentation.activeConfirmation) {
    return `Approval needed: ${presentation.activeConfirmation.toolName}`;
  }
  if (presentation.recovery)
    return `Recovering: ${presentation.recovery.message}`;
  if (presentation.clarification)
    return `Clarifying: ${presentation.clarification.transcript}`;
  return presentation.stateLabel;
}

function formatToolPreview(request: ToolConfirmationRequest): string {
  const preview = request.paramsPreview.trim().replace(/\s+/g, " ");
  const truncated =
    preview.length > 36 ? `${preview.slice(0, 33)}...` : preview;
  return `${request.toolName}("${truncated}")`;
}

function normalizedContent(content: string): string {
  return content.trim().replace(/\s+/g, " ");
}

function appendConversationMessage(
  messages: ConversationMessage[],
  candidate: ConversationMessage,
): boolean {
  if (!candidate.content.trim()) return false;
  if (messages.some((message) => message.id === candidate.id)) return false;
  const normalizedCandidate = normalizedContent(candidate.content);
  const hasDuplicate = messages.some(
    (message) =>
      message.role === candidate.role &&
      normalizedContent(message.content) === normalizedCandidate &&
      Math.abs(message.createdAt - candidate.createdAt) <= 2_500,
  );
  if (hasDuplicate) return false;
  messages.push(candidate);
  return true;
}

export function FloatingIsland({ onDisconnect }: Props): JSX.Element {
  const { connectionStatus, voiceEvents, connect, disconnect } =
    useDesktopSession();
  const [confirmationRequests, setConfirmationRequests] = useState<
    ToolConfirmationRequest[]
  >([]);
  const [conversationMessages, setConversationMessages] = useState<
    ConversationMessage[]
  >([]);
  const [lastIntent, setLastIntent] = useState<IslandIntent | null>(null);
  const [lastIntentAt, setLastIntentAt] = useState<number | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const [completionHintVisible, setCompletionHintVisible] = useState(false);

  useEffect(() => {
    document.documentElement.classList.add("island");
    return () => document.documentElement.classList.remove("island");
  }, []);

  useEffect(() => {
    window.electronAPI.onIslandCompletionHint(() => {
      setCompletionHintVisible(true);
      window.setTimeout(() => setCompletionHintVisible(false), 1_600);
    });
  }, []);

  // ── Persisted conversation hydration & save (read-only here; full timeline lives in console)
  useEffect(() => {
    void window.electronAPI.storeGet(CONVERSATION_STORAGE_KEY).then((value) => {
      if (!value) return;
      try {
        const parsed: unknown = JSON.parse(value);
        const validated = ConversationMessagesSchema.safeParse(parsed);
        if (validated.success) {
          setConversationMessages(validated.data.slice(-50));
        }
      } catch {
        // ignore malformed payload; the console will surface a hint later
      }
    });
  }, []);

  useEffect(() => {
    const messageEvents = voiceEvents.filter(
      (event): event is Extract<VoiceSessionEvent, { type: "voice:message" }> =>
        event.type === "voice:message",
    );
    const finalTranscriptEvents = voiceEvents.filter(
      (
        event,
      ): event is Extract<VoiceSessionEvent, { type: "voice:transcript" }> =>
        event.type === "voice:transcript" && event.isFinal,
    );
    if (messageEvents.length === 0 && finalTranscriptEvents.length === 0)
      return;

    setConversationMessages((current) => {
      const next = [...current];
      let changed = false;
      finalTranscriptEvents.forEach((event) => {
        changed =
          appendConversationMessage(next, {
            id: event.id,
            role: "user",
            content: event.transcript,
            createdAt: event.createdAt,
          }) || changed;
      });
      messageEvents.forEach((event) => {
        changed =
          appendConversationMessage(next, {
            id: event.id,
            role: event.role,
            content: event.content,
            createdAt: event.createdAt,
          }) || changed;
      });
      if (!changed) return current;
      return next
        .sort((left, right) => left.createdAt - right.createdAt)
        .slice(-50);
    });
  }, [voiceEvents]);

  useEffect(() => {
    void window.electronAPI.storeSet(
      CONVERSATION_STORAGE_KEY,
      JSON.stringify(conversationMessages),
    );
  }, [conversationMessages]);

  // ── Tool confirmations (subscribed identically to the prior surface)
  useEffect(() => {
    void window.electronAPI
      .getPendingToolConfirmations()
      .then((requests) => setConfirmationRequests(requests));
    window.electronAPI.onToolConfirmationRequest((payload) => {
      const parsed = ToolConfirmationRequestSchema.safeParse(payload);
      if (!parsed.success) return;
      setConfirmationRequests((requests) => [
        ...requests.filter((item) => item.id !== parsed.data.id),
        parsed.data,
      ]);
    });
  }, []);

  // ── 1Hz tick so the auto-collapse grace window advances without a thousand re-renders
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), IDLE_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const presentation = useMemo<VoiceSurfacePresentation>(
    () =>
      createVoiceSurfacePresentation({
        connectionStatus,
        voiceEvents,
        confirmationRequests,
        toolEntries: [],
      }),
    [connectionStatus, voiceEvents, confirmationRequests],
  );

  // ── Track when the surface entered or left "idle" so the reducer can fade the dot
  const idleSinceRef = useRef<number | null>(null);
  if (presentation.surfaceState === "idle" && idleSinceRef.current === null) {
    idleSinceRef.current = now;
  } else if (presentation.surfaceState !== "idle") {
    idleSinceRef.current = null;
  }
  const idleSinceMs =
    idleSinceRef.current === null ? 0 : Math.max(0, now - idleSinceRef.current);

  const islandState: IslandState = useMemo(
    () =>
      computeIslandState({
        presentation,
        lastIntent,
        lastIntentAt,
        idleSinceMs,
        now,
      }),
    [presentation, lastIntent, lastIntentAt, idleSinceMs, now],
  );

  const dispatchIntent = useCallback((intent: IslandIntent): void => {
    setLastIntent(intent);
    setLastIntentAt(Date.now());
  }, []);

  const handleInterrupt = useCallback(async (): Promise<void> => {
    dispatchIntent("interrupt");
    // Auto-deny in-flight tool confirmations (also done in main as a safety net)
    const pending = confirmationRequests[0];
    if (pending) {
      await window.electronAPI.respondToToolConfirmation({
        id: pending.id,
        approved: false,
        respondedAt: Date.now(),
      });
      setConfirmationRequests((requests) =>
        requests.filter((item) => item.id !== pending.id),
      );
    }
    await window.electronAPI.island.interrupt();
  }, [confirmationRequests, dispatchIntent]);

  const handleConfirmationDecision = useCallback(
    async (
      request: ToolConfirmationRequest,
      approved: boolean,
    ): Promise<void> => {
      await window.electronAPI.respondToToolConfirmation({
        id: request.id,
        approved,
        respondedAt: Date.now(),
      });
      setConfirmationRequests((requests) =>
        requests.filter((item) => item.id !== request.id),
      );
    },
    [],
  );

  const handleDisconnect = useCallback(async (): Promise<void> => {
    await disconnect();
    onDisconnect();
  }, [disconnect, onDisconnect]);

  const handleConnect = useCallback(async (): Promise<void> => {
    const token = await window.electronAPI.storeGet("authToken");
    if (!token) return;
    await connect(token);
  }, [connect]);

  const compactTurns = useMemo(
    () =>
      takeLastCompactTurns({
        voiceEvents,
        messages: conversationMessages,
        limit: TRANSCRIPT_LINE_LIMIT,
      }),
    [conversationMessages, voiceEvents],
  );
  const taskLabel = deriveTaskLabel(presentation);
  const activeConfirmation = presentation.activeConfirmation;
  const needsConnection =
    presentation.surfaceState === "offline" ||
    presentation.surfaceState === "connecting" ||
    (presentation.surfaceState === "error" && connectionStatus !== "connected");

  const isCollapsed = islandState.phase === "collapsed";
  const isSticky = islandState.phase === "expanded-sticky";
  const showInterrupt =
    Boolean(activeConfirmation) ||
    (connectionStatus === "connected" && !needsConnection);

  return (
    <div
      className="floating-island-root"
      data-testid="floating-island-root"
      data-phase={islandState.phase}
      data-island="true"
    >
      {completionHintVisible ? (
        <div
          className="completion-hint"
          data-testid="floating-island-completion-hint"
          aria-live="polite"
        >
          <span className="completion-hint-dot" aria-hidden="true" />
          完成
        </div>
      ) : null}
      {isCollapsed ? (
        <button
          type="button"
          aria-label="Expand voice agent"
          data-testid="floating-island-orb-button"
          className="floating-island-orb-button app-region-no-drag"
          onClick={() => dispatchIntent("click")}
          onPointerEnter={() => dispatchIntent("pointer-enter")}
        >
          <VoiceOrb
            state={presentation.orbState}
            opacity={islandState.opacity}
          />
        </button>
      ) : (
        <section
          aria-label="Voice agent panel"
          data-testid="floating-island-panel"
          data-app-region="drag"
          className={
            activeConfirmation
              ? "floating-island-panel confirm-dialog app-region-drag"
              : "floating-island-panel app-region-drag"
          }
        >
          <div
            className="panel-header app-region-drag"
            data-testid="floating-island-header"
            data-app-region="drag"
          >
            <span
              className="panel-status-dot"
              data-state={presentation.orbState}
              aria-hidden="true"
            />
            <span className="panel-status-text">{taskLabel}</span>
            <button
              type="button"
              aria-label="Collapse voice agent"
              className="panel-close app-region-no-drag"
              onClick={() => dispatchIntent("dismiss")}
            >
              ×
            </button>
          </div>

          {activeConfirmation ? (
            <div data-testid="floating-island-confirmation">
              <div className="confirm-header">
                <span className="confirm-icon" aria-hidden="true" />
                <span className="confirm-title">Confirm action</span>
              </div>
              <div className="confirm-body">
                <span>About to execute:</span>
                <code className="confirm-action-text">
                  {formatToolPreview(activeConfirmation)}
                </code>
                <div className="confirm-warning">
                  {activeConfirmation.riskLevel === "high"
                    ? "This action may be irreversible."
                    : "Review before continuing."}
                </div>
              </div>
              <div className="confirm-actions app-region-no-drag">
                <button
                  type="button"
                  className="panel-btn panel-btn-cancel app-region-no-drag"
                  onClick={() =>
                    void handleConfirmationDecision(activeConfirmation, false)
                  }
                >
                  Deny
                </button>
                <button
                  type="button"
                  className="panel-btn panel-btn-confirm app-region-no-drag"
                  onClick={() =>
                    void handleConfirmationDecision(activeConfirmation, true)
                  }
                >
                  Confirm
                </button>
              </div>
            </div>
          ) : needsConnection ? (
            <div
              className="connection-panel app-region-no-drag"
              data-testid="floating-island-connection"
            >
              <div className="connection-copy">
                <div className="connection-title">
                  {presentation.stateLabel}
                </div>
                <div className="connection-meta">
                  {connectionStatus === "connecting"
                    ? "Preparing session"
                    : "Ready to connect"}
                </div>
              </div>
              <button
                type="button"
                className="panel-btn panel-btn-primary app-region-no-drag"
                onClick={() => void handleConnect()}
                disabled={connectionStatus === "connecting"}
              >
                Connect
              </button>
            </div>
          ) : (
            <div
              className="transcript app-region-no-drag"
              data-testid="floating-island-transcript"
            >
              {compactTurns.length === 0 ? (
                <span className="panel-empty">Waiting for speech</span>
              ) : (
                compactTurns.map((line) => (
                  <span
                    key={line.id}
                    data-testid="floating-island-turn"
                    className={
                      line.role === "assistant"
                        ? "turn turn-ai"
                        : line.isFinal
                          ? "turn turn-user"
                          : "turn turn-user turn-partial"
                    }
                  >
                    {line.text}
                  </span>
                ))
              )}
            </div>
          )}

          <div className="action-row app-region-no-drag">
            <span className="panel-footer-meta">
              {isSticky
                ? "Action required"
                : conversationMessages.length > 0
                  ? `${conversationMessages.length} messages saved`
                  : ""}
            </span>
            {showInterrupt ? (
              <button
                type="button"
                aria-label="打断"
                title="Stop the current response and any running tool"
                data-testid="floating-island-interrupt"
                data-app-region="no-drag"
                className="panel-btn panel-btn-interrupt app-region-no-drag"
                onClick={() => void handleInterrupt()}
              >
                打断
              </button>
            ) : null}
            <button
              type="button"
              className="panel-btn panel-btn-stop app-region-no-drag"
              onClick={() => void handleDisconnect()}
              disabled={connectionStatus !== "connected"}
            >
              结束
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
