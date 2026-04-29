import { useEffect, useMemo, useState, type JSX } from "react";
import {
  Activity,
  Check,
  MessageSquareText,
  Mic,
  MicOff,
  Monitor,
  PanelRightOpen,
  RotateCcw,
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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  createVoiceSurfacePresentation,
  formatVoiceActivityLabel,
  type TranscriptReview,
  type VoiceSurfacePresentation,
} from "@/lib/voice-surface";

type Props = {
  onDisconnect: () => void;
  onSignOut: () => void;
};

const CONVERSATION_STORAGE_KEY = "voice-session:messages";
const SEMANTIC_DUPLICATE_WINDOW_MS = 2_500;

const ConversationMessageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  createdAt: z.number(),
});

const ConversationMessagesSchema = z.array(ConversationMessageSchema);

type ConversationMessage = z.infer<typeof ConversationMessageSchema>;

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

function formatClock(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString();
}

function ActivityPanel({
  runtimeEvents,
  toolEntries,
}: {
  runtimeEvents: VoiceSessionEvent[];
  toolEntries: ToolAuditEntry[];
}): JSX.Element {
  return (
    <div className="flex min-h-0 flex-1 flex-col" aria-label="Activity panel">
      <div className="flex items-center gap-2 px-4 py-3 text-xs font-semibold text-muted-foreground">
        <Activity className="h-3.5 w-3.5" />
        Activity
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col">
          {runtimeEvents.length === 0 ? (
            <div className="px-4 py-3 text-xs text-muted-foreground">
              Waiting for voice events...
            </div>
          ) : (
            runtimeEvents.map((event) => (
              <div key={event.id}>
                <div className="flex flex-col gap-1 px-4 py-3">
                  <span className="text-xs text-foreground">
                    {formatVoiceActivityLabel(event)}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {formatClock(event.createdAt)}
                  </span>
                </div>
                <Separator />
              </div>
            ))
          )}
        </div>

        <div className="px-4 pb-2 pt-4 text-xs font-semibold text-muted-foreground">
          Tool audit
        </div>
        <div className="flex flex-col">
          {toolEntries.length === 0 ? (
            <div className="px-4 py-3 text-xs text-muted-foreground">
              No desktop tool calls yet.
            </div>
          ) : (
            toolEntries.map((entry) => (
              <div key={entry.id ?? `${entry.toolName}-${entry.timestamp}`}>
                <div className="flex flex-col gap-2 px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    <Badge
                      variant={auditDecisionVariant(entry.decision)}
                      className="text-xs"
                    >
                      {entry.decision}
                    </Badge>
                    <Badge
                      variant={riskBadgeVariant(entry.riskLevel)}
                      className="text-xs"
                    >
                      {entry.riskLevel}
                    </Badge>
                  </div>
                  <span className="text-xs font-medium text-foreground">
                    {formatVoiceActivityLabel(entry)}
                  </span>
                  <span className="line-clamp-2 text-xs text-muted-foreground">
                    {entry.summary}
                  </span>
                </div>
                <Separator />
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

function TranscriptReviewPanel({
  review,
  clarification,
}: {
  review: TranscriptReview | null;
  clarification: VoiceSurfacePresentation["clarification"];
}): JSX.Element | null {
  if (!review && !clarification) return null;

  return (
    <Card size="sm" className="rounded-lg">
      <CardHeader>
        <CardTitle>Review transcript</CardTitle>
        <CardDescription>
          {review?.confidenceLabel ?? "Clarification requested"}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="rounded-md border border-border bg-muted/40 p-3 text-sm">
          {review?.text ?? clarification?.transcript}
        </div>
        {review?.segments.length ? (
          <div className="grid gap-2">
            {review.segments.map((segment) => (
              <div
                key={`${segment.text}-${segment.startLabel ?? "start"}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-xs"
              >
                <span className="truncate text-foreground">{segment.text}</span>
                <span className="text-muted-foreground">
                  {segment.confidenceLabel}
                </span>
              </div>
            ))}
          </div>
        ) : null}
        {clarification ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary">
              Use heard text
            </Button>
            <Button size="sm" variant="outline">
              Mark incorrect
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function RecoveryPanel({
  recovery,
  onRetry,
  onDismiss,
}: {
  recovery: VoiceSurfacePresentation["recovery"];
  onRetry: () => void;
  onDismiss: () => void;
}): JSX.Element | null {
  if (!recovery) return null;

  return (
    <Card size="sm" className="rounded-lg border-destructive/30">
      <CardHeader>
        <CardTitle>Recovery needed</CardTitle>
        <CardDescription>{`Source: ${recovery.source}`}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm leading-6 text-foreground">{recovery.message}</p>
        <div className="flex flex-wrap gap-2">
          {recovery.retryable ? (
            <Button size="sm" onClick={onRetry}>
              <RotateCcw />
              Retry
            </Button>
          ) : null}
          <Button size="sm" variant="outline" onClick={onDismiss}>
            <X />
            Dismiss
          </Button>
        </div>
      </CardContent>
    </Card>
  );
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
  const [isMuted, setIsMuted] = useState(false);
  const [isActivitySheetOpen, setIsActivitySheetOpen] = useState(false);
  const [dismissedFailureIds, setDismissedFailureIds] = useState<string[]>([]);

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

  const presentation = useMemo(
    () =>
      createVoiceSurfacePresentation({
        connectionStatus,
        voiceEvents,
        confirmationRequests,
        toolEntries,
      }),
    [connectionStatus, confirmationRequests, toolEntries, voiceEvents],
  );

  const activeConfirmation = presentation.activeConfirmation;
  const runtimeEvents = voiceEvents.slice(-30).reverse();
  const activeRecovery =
    presentation.recovery && !dismissedFailureIds.includes(presentation.recovery.id)
      ? presentation.recovery
      : null;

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
      ? "Connected"
      : connectionStatus === "connecting"
        ? "Connecting"
        : "Disconnected";

  const statusVariant =
    connectionStatus === "connected"
      ? ("default" as const)
      : connectionStatus === "error"
        ? ("destructive" as const)
        : ("secondary" as const);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      <Dialog open={Boolean(activeConfirmation)}>
        {activeConfirmation ? (
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-destructive" />
                <DialogTitle>Approve Desktop Tool</DialogTitle>
                <Tooltip>
                  <TooltipTrigger aria-label="Tool risk" className="inline-flex">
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
                onClick={() => void handleToolConfirmation(activeConfirmation, false)}
              >
                <X />
                Deny
              </Button>
              <Button
                onClick={() => void handleToolConfirmation(activeConfirmation, true)}
              >
                <Check />
                Approve
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>

      <Sheet open={isActivitySheetOpen} onOpenChange={setIsActivitySheetOpen}>
        <SheetContent className="w-[min(28rem,92vw)]" side="right">
          <SheetHeader>
            <SheetTitle>Activity details</SheetTitle>
            <SheetDescription>
              Runtime events, transcript signals, and desktop tool audit.
            </SheetDescription>
          </SheetHeader>
          <ActivityPanel runtimeEvents={runtimeEvents} toolEntries={toolEntries} />
        </SheetContent>
      </Sheet>

      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4 md:px-6">
        <span className="text-base font-semibold">VoiceAgent</span>

        <div className="flex min-w-0 items-center gap-2">
          <Badge
            variant={statusVariant}
            className={connectionStatus === "connected" ? "bg-green-600" : undefined}
          >
            {statusLabel}
          </Badge>

          {deviceId ? (
            <Tooltip>
              <TooltipTrigger
                aria-label="Device ID"
                className="flex items-center rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
              >
                <Monitor className="h-4 w-4" />
              </TooltipTrigger>
              <TooltipContent>
                <p className="font-mono text-xs">{deviceId}</p>
              </TooltipContent>
            </Tooltip>
          ) : null}

          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Open activity details"
            className="xl:hidden"
            onClick={() => setIsActivitySheetOpen(true)}
          >
            <PanelRightOpen />
          </Button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden p-4 lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)_22rem]">
        <section aria-label="Live voice controls" className="min-h-0">
          <Card className="h-full rounded-lg">
            <CardHeader>
              <CardTitle>{presentation.stateLabel}</CardTitle>
              <CardDescription>{presentation.stateDescription}</CardDescription>
            </CardHeader>
            <CardContent className="flex h-full min-h-0 flex-col gap-4">
              <div className="flex items-center justify-center py-2">
                <VoiceOrb
                  state={presentation.orbState}
                  label={presentation.stateLabel}
                  size={96}
                />
              </div>

              <div className="grid gap-2">
                <Button
                  variant={isMuted ? "secondary" : "outline"}
                  onClick={() => setIsMuted((current) => !current)}
                  disabled={!presentation.actions.canMute}
                >
                  {isMuted ? <MicOff /> : <Mic />}
                  {isMuted ? "Muted" : "Mute"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void handleDisconnect()}
                  disabled={!presentation.actions.canDisconnect}
                >
                  Disconnect
                </Button>
              </div>

              <Separator />

              <div className="flex flex-col gap-3">
                <TranscriptReviewPanel
                  review={presentation.transcriptReview}
                  clarification={presentation.clarification}
                />
                <RecoveryPanel
                  recovery={activeRecovery}
                  onRetry={() =>
                    activeRecovery
                      ? setDismissedFailureIds((ids) =>
                          ids.filter((id) => id !== activeRecovery.id),
                        )
                      : undefined
                  }
                  onDismiss={() =>
                    activeRecovery
                      ? setDismissedFailureIds((ids) => [
                          ...ids,
                          activeRecovery.id,
                        ])
                      : undefined
                  }
                />
              </div>
            </CardContent>
          </Card>
        </section>

        <main aria-label="Conversation timeline" className="min-h-0">
          <Card className="h-full rounded-lg">
            <CardHeader className="border-b border-border">
              <CardTitle>Conversation</CardTitle>
              <CardDescription>
                Speech-safe transcript, clarification, and assistant replies.
              </CardDescription>
            </CardHeader>
            <ScrollArea className="min-h-0 flex-1">
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-5 md:px-6">
                {conversationMessages.length === 0 ? (
                  <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                    <MessageSquareText className="h-8 w-8" />
                    <p className="text-sm">Conversation will appear here.</p>
                  </div>
                ) : (
                  conversationMessages.map((message) => {
                    const needsReview =
                      presentation.transcriptReview?.id === message.id;
                    return (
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
                          <div className="mb-1 flex items-center gap-2 text-[11px] font-medium opacity-80">
                            <span>
                              {message.role === "user" ? "You" : "VoiceAgent"}
                            </span>
                            {needsReview ? (
                              <Badge variant="secondary">Needs review</Badge>
                            ) : null}
                          </div>
                          <p className="whitespace-pre-wrap wrap-break-word leading-6">
                            {message.content}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </ScrollArea>
          </Card>
        </main>

        <aside className="hidden min-h-0 xl:flex">
          <Card className="h-full w-full rounded-lg">
            <ActivityPanel runtimeEvents={runtimeEvents} toolEntries={toolEntries} />
          </Card>
        </aside>
      </div>
    </div>
  );
}