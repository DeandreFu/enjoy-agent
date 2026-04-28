import { useState, useEffect, type JSX } from "react";
import { Monitor } from "lucide-react";
import { useDesktopSession } from "@/hooks/useDesktopSession";
import { VoiceOrb } from "@/components/VoiceOrb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type ToolExecution = {
  id: number;
  tool_name: string;
  params: string;
  result: string | null;
  error: string | null;
  executed_at: number;
};

type Props = {
  onDisconnect: () => void;
  onSignOut: () => void;
};

export function VoiceSession({ onDisconnect }: Props): JSX.Element {
  const { connectionStatus, deviceId, disconnect } = useDesktopSession();
  const [toolEntries, setToolEntries] = useState<ToolExecution[]>([]);

  useEffect(() => {
    const load = (): void => {
      void window.electronAPI.getToolHistory(20).then((rows) => {
        setToolEntries(rows as ToolExecution[]);
      });
    };
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  const handleDisconnect = async (): Promise<void> => {
    await disconnect();
    onDisconnect();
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

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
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
      <div className="flex flex-1 overflow-hidden">
        {/* Center — VoiceOrb */}
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <VoiceOrb
            isActive={connectionStatus === "connected"}
            size={96}
            label={
              connectionStatus === "connected"
                ? "Talk to your AI assistant"
                : "Not connected"
            }
          />
          <p className="text-sm text-muted-foreground">
            {connectionStatus === "connected"
              ? "Listening — speak to chat with your AI assistant"
              : connectionStatus === "connecting"
                ? "Connecting to VoiceAgent…"
                : "Not connected"}
          </p>
        </div>

        {/* Right sidebar — tool call log */}
        <aside className="flex w-72 flex-col border-l border-border">
          <div className="border-b border-border px-3 py-2 text-xs font-semibold text-muted-foreground">
            Tool Executions
          </div>

          <ScrollArea className="flex-1">
            {toolEntries.length === 0 ? (
              <div className="flex flex-col gap-3 p-3">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-2/3" />
                <p className="mt-2 text-xs text-muted-foreground">
                  Waiting for tool activity…
                </p>
              </div>
            ) : (
              toolEntries.map((entry) => (
                <div key={entry.id}>
                  <div className="flex flex-col gap-1 px-3 py-2">
                    <Badge
                      variant={entry.error ? "destructive" : "secondary"}
                      className="w-fit text-xs"
                    >
                      {entry.tool_name}
                    </Badge>
                    <span className="font-mono text-xs text-muted-foreground">
                      {new Date(entry.executed_at).toLocaleTimeString()}
                    </span>
                    {entry.error && (
                      <Badge variant="destructive" className="w-fit text-xs">
                        {entry.error}
                      </Badge>
                    )}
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
