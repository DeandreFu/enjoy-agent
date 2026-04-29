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
import { Button } from "@/components/ui/button";
import {
  computeIslandState,
  type IslandIntent,
  type IslandState,
} from "@/lib/island-state";
import {
  createVoiceSurfacePresentation,
  type VoiceSurfacePresentation,
} from "@/lib/voice-surface";

type Props = {
  onDisconnect: () => void;
  onSignOut: () => void;
};

const TRANSCRIPT_LINE_LIMIT = 3;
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

function takeLastTranscriptLines(
  events: VoiceSessionEvent[],
  limit: number,
): Array<{ id: string; text: string; isFinal: boolean }> {
  const lines: Array<{ id: string; text: string; isFinal: boolean }> = [];
  for (let i = events.length - 1; i >= 0 && lines.length < limit; i -= 1) {
    const event = events[i];
    if (event && event.type === "voice:transcript") {
      lines.unshift({
        id: event.id,
        text: event.transcript,
        isFinal: event.isFinal,
      });
    }
  }
  return lines;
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

  useEffect(() => {
    document.documentElement.classList.add("island");
    return () => document.documentElement.classList.remove("island");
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

  // ── Auto-expand on listening transition (idle → listening) within ~100ms is satisfied by
  // computeIslandState classifying "listening" as ACTIVE (immediate phase: "expanded").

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

  const transcriptLines = useMemo(
    () => takeLastTranscriptLines(voiceEvents, TRANSCRIPT_LINE_LIMIT),
    [voiceEvents],
  );
  const taskLabel = deriveTaskLabel(presentation);
  const activeConfirmation = presentation.activeConfirmation;
  const needsConnection =
    presentation.surfaceState === "offline" ||
    presentation.surfaceState === "connecting" ||
    (presentation.surfaceState === "error" && connectionStatus !== "connected");

  const isCollapsed = islandState.phase === "collapsed";
  const isSticky = islandState.phase === "expanded-sticky";

  return (
    <div
      className="relative flex h-screen w-screen items-end justify-end p-3"
      data-testid="floating-island-root"
      data-phase={islandState.phase}
      data-island="true"
      style={{ background: "transparent" }}
    >
      {isCollapsed ? (
        <button
          type="button"
          aria-label="Expand voice agent"
          data-testid="floating-island-orb-button"
          className="cursor-pointer rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-primary"
          style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
          onClick={() => dispatchIntent("click")}
          onPointerEnter={() => dispatchIntent("pointer-enter")}
        >
          <VoiceOrb
            state={presentation.orbState}
            size={40}
            opacity={islandState.opacity}
          />
        </button>
      ) : (
        <section
          aria-label="Voice agent panel"
          data-testid="floating-island-panel"
          data-app-region="drag"
          className="flex w-80 cursor-grab flex-col gap-2 rounded-xl border border-border bg-card/95 p-3 shadow-xl backdrop-blur-md active:cursor-grabbing"
          style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
        >
          {/* Header — drag region (only here, NOT on interactive elements) */}
          <div
            className="flex items-center justify-between"
            data-testid="floating-island-header"
            data-app-region="drag"
            style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
          >
            <div className="flex items-center gap-2">
              <VoiceOrb state={presentation.orbState} size={20} />
              <span className="truncate text-xs font-medium text-foreground">
                {taskLabel}
              </span>
            </div>
            <button
              type="button"
              aria-label="Collapse voice agent"
              className="rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
              style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
              onClick={() => dispatchIntent("dismiss")}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 14 14"
                aria-hidden="true"
              >
                <path
                  d="M3 5l4 4 4-4"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>

          {/* Body — either tool confirmation OR live transcript area */}
          {activeConfirmation ? (
            <div
              className="flex flex-col gap-2"
              data-testid="floating-island-confirmation"
            >
              <div className="text-xs text-muted-foreground">
                {activeConfirmation.toolName} ·{" "}
                <span className="capitalize">
                  {activeConfirmation.riskLevel}
                </span>
              </div>
              <pre className="max-h-24 overflow-auto rounded-md border border-border bg-muted/40 p-2 font-mono text-[11px] leading-tight text-muted-foreground">
                {activeConfirmation.paramsPreview}
              </pre>
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void handleConfirmationDecision(activeConfirmation, false)
                  }
                  style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
                >
                  Deny
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    void handleConfirmationDecision(activeConfirmation, true)
                  }
                  style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
                >
                  Allow
                </Button>
              </div>
            </div>
          ) : needsConnection ? (
            <div
              className="flex items-center justify-between gap-3"
              data-testid="floating-island-connection"
              style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-foreground">
                  {presentation.stateLabel}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {connectionStatus === "connecting"
                    ? "Preparing session"
                    : "Voice agent idle"}
                </div>
              </div>
              <Button
                size="sm"
                onClick={() => void handleConnect()}
                disabled={connectionStatus === "connecting"}
                style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
              >
                Connect
              </Button>
            </div>
          ) : (
            <div
              className="flex flex-col gap-1"
              data-testid="floating-island-transcript"
            >
              {transcriptLines.length === 0 ? (
                <span className="text-xs italic text-muted-foreground">
                  Waiting for speech…
                </span>
              ) : (
                transcriptLines.map((line) => (
                  <span
                    key={line.id}
                    className={
                      line.isFinal
                        ? "truncate text-xs text-foreground"
                        : "truncate text-xs italic text-muted-foreground"
                    }
                  >
                    {line.text}
                  </span>
                ))
              )}
            </div>
          )}

          {/* Footer — Interrupt + (recovery hint when sticky) */}
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] text-muted-foreground">
              {isSticky
                ? "Awaiting your acknowledgement"
                : conversationMessages.length > 0
                  ? `${conversationMessages.length} messages saved`
                  : ""}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleDisconnect()}
                disabled={connectionStatus !== "connected"}
                style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
              >
                Disconnect
              </Button>
              <Button
                size="sm"
                variant="destructive"
                aria-label="Interrupt"
                title="Stop the current response and any running tool"
                data-testid="floating-island-interrupt"
                data-app-region="no-drag"
                onClick={() => void handleInterrupt()}
                style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
              >
                Interrupt
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
