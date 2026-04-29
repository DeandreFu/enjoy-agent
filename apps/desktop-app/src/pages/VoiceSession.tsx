import { useState, useEffect, type JSX } from "react";
import {
  Activity,
  Check,
  MessageSquareText,
  Monitor,
  ShieldAlert,
  X,
} from "lucide-react";
import { z } from "zod";
import {
  ToolConfirmationRequestSchema,
  type ToolAuditEntry,
  type ToolConfirmationRequest,
  type VoiceSessionEvent,
} from "@voiceagent/voice-protocol";
import { useDesktopSession } from "@/hooks/useDesktopSession";
import { VoiceOrb } from "@/components/VoiceOrb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type Props = {
  onDisconnect: () => void;
  onSignOut: () => void;
};

const CONVERSATION_STORAGE_KEY = "voice-session:messages";

const ConversationMessageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  createdAt: z.number(),
});

const ConversationMessagesSchema = z.array(ConversationMessageSchema);
const SEMANTIC_DUPLICATE_WINDOW_MS = 2_500;

type ConversationMessage = z.infer<typeof ConversationMessageSchema>;

function latestAgentState(voiceEvents: VoiceSessionEvent[]): string | null {
  const event = [...voiceEvents]
    .reverse()
    .find((item) => item.type === "voice:agent-state");
  return event?.type === "voice:agent-state" ? event.newState : null;
}

function eventLabel(event: VoiceSessionEvent): string {
  switch (event.type) {
    case "voice:agent-state":
      return `Agent ${event.newState}`;
    case "voice:user-state":
      return `User ${event.newState}`;
    case "voice:transcript":
      return event.isFinal
        ? `Final transcript: ${event.transcript}`
        : `Live transcript: ${event.transcript}`;
    case "voice:clarification":
      return `Clarification ${Math.round(event.confidence * 100)}%: ${event.transcript}`;
    case "voice:interruption":
      return event.reason === "user_speech"
        ? "Interrupted by user speech"
        : `Interruption ${event.reason}`;
    case "voice:recoverable-failure":
      return `Recoverable ${event.source} failure`;
    case "voice:message":
      return `${event.role}: ${event.content}`;
    case "voice:metric":
      return event.durationMs
        ? `${event.metricType} ${Math.round(event.durationMs)}ms`
        : event.metricType;
    case "voice:error":
      return `Error: ${event.message}`;
  }
}

function normalizedContent(content: string): string {
  return content.trim().replace(/\s+/g, " ");
}

function hasRecentSemanticDuplicate(
  messages: ConversationMessage[],
  candidate: ConversationMessage,
): boolean {
  const normalizedCandidate = normalizedContent(candidate.content);
  return messages.some(
    (message) =>
      message.role === candidate.role &&
      normalizedContent(message.content) === normalizedCandidate &&
      Math.abs(message.createdAt - candidate.createdAt) <=
        SEMANTIC_DUPLICATE_WINDOW_MS,
  );
}

function appendConversationMessage(
  messages: ConversationMessage[],
  candidate: ConversationMessage,
): boolean {
  if (!candidate.content.trim()) return false;
  if (messages.some((message) => message.id === candidate.id)) return false;
  if (hasRecentSemanticDuplicate(messages, candidate)) return false;
  messages.push(candidate);
  return true;
}

function riskBadgeVariant(
  riskLevel: ToolAuditEntry["riskLevel"],
): "default" | "secondary" | "destructive" {
  if (riskLevel === "high") return "destructive";
  if (riskLevel === "medium") return "secondary";
  return "default";
}

function auditDecisionVariant(
  decision: ToolAuditEntry["decision"],
): "default" | "secondary" | "destructive" {
  if (decision === "failed") return "destructive";
  if (decision === "denied") return "secondary";
  return "default";
}

export function VoiceSession({ onDisconnect }: Props): JSX.Element {
  const { connectionStatus, deviceId, disconnect, voiceEvents } =
    useDesktopSession();
  const [toolEntries, setToolEntries] = useState<ToolAuditEntry[]>([]);
  const [confirmationRequests, setConfirmationRequests] = useState<
    ToolConfirmationRequest[]
  >([]);
  const [conversationMessages, setConversationMessages] = useState<
    ConversationMessage[]
  >([]);

  useEffect(() => {
    void window.electronAPI.storeGet(CONVERSATION_STORAGE_KEY).then((value) => {
      if (!value) return;
      const parsedJson: unknown = JSON.parse(value);
      const parsedMessages = ConversationMessagesSchema.safeParse(parsedJson);
      if (parsedMessages.success) {
        setConversationMessages(parsedMessages.data.slice(-50));
      }
    });
  }, []);

  useEffect(() => {
    const messageEvents = voiceEvents.filter(
      (event): event is Extract<VoiceSessionEvent, { type: "voice:message" }> =>
        event.type === "voice:message" && event.role === "assistant",
    );
    const transcriptEvents = voiceEvents.filter(
      (
        event,
      ): event is Extract<VoiceSessionEvent, { type: "voice:transcript" }> =>
        event.type === "voice:transcript" && event.isFinal,
    );
    const clarificationEvents = voiceEvents.filter(
      (
        event,
      ): event is Extract<VoiceSessionEvent, { type: "voice:clarification" }> =>
        event.type === "voice:clarification",
    );
    const recoverableFailureEvents = voiceEvents.filter(
      (
        event,
      ): event is Extract<
        VoiceSessionEvent,
        { type: "voice:recoverable-failure" }
      > => event.type === "voice:recoverable-failure",
    );
    if (
      messageEvents.length === 0 &&
      transcriptEvents.length === 0 &&
      clarificationEvents.length === 0 &&
      recoverableFailureEvents.length === 0
    ) {
      return;
    }

    setConversationMessages((currentMessages) => {
      const nextMessages = [...currentMessages];
      let changed = false;
      transcriptEvents.forEach((event) => {
        changed =
          appendConversationMessage(nextMessages, {
            id: event.id,
            role: "user",
            content: event.transcript,
            createdAt: event.createdAt,
          }) || changed;
      });
      messageEvents.forEach((event) => {
        changed =
          appendConversationMessage(nextMessages, {
            id: event.id,
            role: event.role,
            content: event.content,
            createdAt: event.createdAt,
          }) || changed;
      });
      clarificationEvents.forEach((event) => {
        changed =
          appendConversationMessage(nextMessages, {
            id: event.id,
            role: "assistant",
            content: event.prompt,
            createdAt: event.createdAt,
          }) || changed;
      });
      recoverableFailureEvents.forEach((event) => {
        changed =
          appendConversationMessage(nextMessages, {
            id: event.id,
            role: "assistant",
            content: event.message,
            createdAt: event.createdAt,
          }) || changed;
      });
      if (!changed) return currentMessages;
      return nextMessages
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

  useEffect(() => {
    const load = (): void => {
      void window.electronAPI.getToolHistory(20).then((rows) => {
        setToolEntries(rows);
      });
    };
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const upsertRequest = (request: ToolConfirmationRequest): void => {
      setConfirmationRequests((requests) => [
        ...requests.filter((item) => item.id !== request.id),
        request,
      ]);
    };

    void window.electronAPI
      .getPendingToolConfirmations()
      .then((requests) => setConfirmationRequests(requests));

    window.electronAPI.onToolConfirmationRequest((payload) => {
      const parsedRequest = ToolConfirmationRequestSchema.safeParse(payload);
      if (parsedRequest.success) upsertRequest(parsedRequest.data);
    });
  }, []);

  const handleDisconnect = async (): Promise<void> => {
    await disconnect();
    onDisconnect();
  };

  const handleToolConfirmation = async (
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
  };

  const statusLabel =
    connectionStatus === "connected"
      ? "● Connected"
      : connectionStatus === "connecting"
        ? "Connecting…"
        : "Disconnected";

  const statusVariant =
    connectionStatus === "connected"
      ? ("default" as const)
      : connectionStatus === "error"
        ? ("destructive" as const)
        : ("secondary" as const);

  const agentState = latestAgentState(voiceEvents);
  const agentStatusText = agentState
    ? `Agent ${agentState}`
    : connectionStatus === "connected"
      ? "Agent listening"
      : "Agent offline";
  const runtimeEvents = voiceEvents.slice(-30).reverse();
  const activeConfirmation = confirmationRequests[0] ?? null;

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <Dialog open={Boolean(activeConfirmation)}>
        {activeConfirmation && (
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-destructive" />
                <DialogTitle>Approve Desktop Tool</DialogTitle>
                <Tooltip>
                  <TooltipTrigger
                    aria-label="Tool risk"
                    className="inline-flex"
                  >
                    <Badge
                      variant={riskBadgeVariant(activeConfirmation.riskLevel)}
                    >
                      {activeConfirmation.riskLevel}
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>{activeConfirmation.reason}</p>
                  </TooltipContent>
                </Tooltip>
              </div>
              <DialogDescription>
                {activeConfirmation.toolName}
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-md border border-border bg-muted/40 p-3">
              <pre className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-xs text-muted-foreground">
                {activeConfirmation.paramsPreview}
              </pre>
            </div>

            <DialogFooter>
              <Button
                variant="destructive"
                onClick={() =>
                  void handleToolConfirmation(activeConfirmation, false)
                }
              >
                <X />
                Deny
              </Button>
              <Button
                onClick={() =>
                  void handleToolConfirmation(activeConfirmation, true)
                }
              >
                <Check />
                Approve
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Header */}
      <header className="flex items-center justify-between border-b border-border px-6 py-3">
        <span className="text-base font-semibold">VoiceAgent</span>

        <div className="flex items-center gap-3">
          <Badge
            variant={statusVariant}
            className={
              connectionStatus === "connected"
                ? "bg-green-600 hover:bg-green-600"
                : undefined
            }
          >
            {statusLabel}
          </Badge>

          {deviceId && (
            <Tooltip>
              <TooltipTrigger
                aria-label="Device ID"
                className="flex items-center rounded p-1 text-muted-foreground hover:text-foreground transition-colors"
              >
                <Monitor className="h-4 w-4" />
              </TooltipTrigger>
              <TooltipContent>
                <p className="font-mono text-xs">{deviceId}</p>
              </TooltipContent>
            </Tooltip>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleDisconnect()}
          >
            Disconnect
          </Button>
        </div>
      </header>

      {/* Main content — two-column */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-border px-6 py-3">
            <div className="flex items-center gap-3">
              <VoiceOrb
                isActive={connectionStatus === "connected"}
                size={56}
                label={
                  connectionStatus === "connected"
                    ? "Talk to your AI assistant"
                    : "Not connected"
                }
              />
              <div className="flex flex-col">
                <span className="text-sm font-medium">{agentStatusText}</span>
                <span className="text-xs text-muted-foreground">
                  Speak naturally; transcripts, replies, and runtime events
                  appear below.
                </span>
              </div>
            </div>
          </div>

          <ScrollArea className="min-h-0 flex-1">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-5">
              {conversationMessages.length === 0 ? (
                <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                  <MessageSquareText className="h-8 w-8" />
                  <p className="text-sm">Conversation will appear here.</p>
                </div>
              ) : (
                conversationMessages.map((message) => (
                  <div
                    key={message.id}
                    className={
                      message.role === "user"
                        ? "flex justify-end"
                        : "flex justify-start"
                    }
                  >
                    <div
                      className={
                        message.role === "user"
                          ? "max-w-[78%] rounded-lg bg-primary px-4 py-3 text-sm text-primary-foreground"
                          : "max-w-[78%] rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground"
                      }
                    >
                      <div className="mb-1 text-[11px] font-medium opacity-70">
                        {message.role === "user" ? "You" : "VoiceAgent"}
                      </div>
                      <p className="whitespace-pre-wrap wrap-break-word leading-6">
                        {message.content}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </main>

        <aside className="flex min-h-0 w-80 flex-col border-l border-border">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs font-semibold text-muted-foreground">
            <Activity className="h-3.5 w-3.5" />
            Runtime Log
          </div>

          <ScrollArea className="min-h-0 flex-1">
            {runtimeEvents.length === 0 ? (
              <div className="p-3 text-xs text-muted-foreground">
                Waiting for voice events…
              </div>
            ) : (
              runtimeEvents.map((event) => (
                <div key={event.id}>
                  <div className="flex flex-col gap-1 px-3 py-2">
                    <span className="text-xs text-foreground">
                      {eventLabel(event)}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {new Date(event.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <Separator />
                </div>
              ))
            )}
          </ScrollArea>

          <div className="border-y border-border px-3 py-2 text-xs font-semibold text-muted-foreground">
            Tool Audit
          </div>

          <ScrollArea className="max-h-60">
            {toolEntries.length === 0 ? (
              <div className="p-3 text-xs text-muted-foreground">
                No desktop tool calls yet.
              </div>
            ) : (
              toolEntries.map((entry) => (
                <div key={entry.id ?? `${entry.toolName}-${entry.timestamp}`}>
                  <div className="flex flex-col gap-1 px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      <Badge
                        variant={auditDecisionVariant(entry.decision)}
                        className="w-fit text-xs"
                      >
                        {entry.decision}
                      </Badge>
                      <Badge
                        variant={riskBadgeVariant(entry.riskLevel)}
                        className="w-fit text-xs"
                      >
                        {entry.riskLevel}
                      </Badge>
                    </div>
                    <span className="text-xs text-foreground">
                      {entry.toolName}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {new Date(entry.timestamp).toLocaleTimeString()} ·{" "}
                      {entry.durationMs}ms
                    </span>
                    <span className="line-clamp-2 text-xs text-muted-foreground">
                      {entry.summary}
                    </span>
                  </div>
                  <Separator />
                </div>
              ))
            )}
          </ScrollArea>
        </aside>
      </div>
    </div>
  );
}
