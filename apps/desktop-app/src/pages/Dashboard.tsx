import { Monitor, ChevronDown } from "lucide-react";
import { useDesktopSession } from "@/hooks/useDesktopSession";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Page } from "@/App";

type Props = {
  onNavigate: (page: Page) => void;
  onSignOut: () => void;
};

type StatusVariant = "secondary" | "outline" | "default" | "destructive";

function statusBadge(
  status: "idle" | "connecting" | "connected" | "error",
): { label: string; variant: StatusVariant; className?: string } {
  switch (status) {
    case "idle":
      return { label: "Disconnected", variant: "secondary" };
    case "connecting":
      return {
        label: "Connecting…",
        variant: "outline",
        className: "border-yellow-500 text-yellow-500",
      };
    case "connected":
      return {
        label: "● Connected",
        variant: "default",
        className: "bg-green-600 hover:bg-green-600",
      };
    case "error":
      return { label: "Error", variant: "destructive" };
  }
}

export default function Dashboard({ onNavigate, onSignOut }: Props) {
  const { connectionStatus, deviceId, connect, disconnect } =
    useDesktopSession();
  const { signOut } = useAuth();

  const badge = statusBadge(connectionStatus);

  const handleConnect = async (): Promise<void> => {
    const token = await window.electronAPI.storeGet("authToken");
    if (!token) {
      onSignOut();
      return;
    }
    await connect(token);
  };

  const handleDisconnect = async (): Promise<void> => {
    await disconnect();
  };

  const handleSignOut = async (): Promise<void> => {
    await signOut();
    onSignOut();
  };

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-border px-6 py-3">
        <span className="text-base font-semibold">VoiceAgent</span>

        <div className="flex items-center gap-3">
          {/* Device ID tooltip */}
          {deviceId ? (
            <Tooltip>
              <TooltipTrigger
                aria-label="Device ID"
                className="flex items-center gap-1 rounded p-1 text-muted-foreground hover:text-foreground transition-colors"
              >
                <Monitor className="h-4 w-4" />
              </TooltipTrigger>
              <TooltipContent>
                <p className="font-mono text-xs">{deviceId}</p>
              </TooltipContent>
            </Tooltip>
          ) : (
            <Skeleton className="h-6 w-6 rounded" />
          )}

          {/* Sign-out dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex items-center gap-1 rounded px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
              Account
              <ChevronDown className="h-3.5 w-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => void handleSignOut()}>
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Main */}
      <main className="flex flex-1 items-center justify-center p-6">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              Connection
              <Badge
                variant={badge.variant}
                className={badge.className}
              >
                {badge.label}
              </Badge>
            </CardTitle>
          </CardHeader>

          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              Connect to LiveKit so mobile apps can reach the AI voice agent on
              your desktop.
            </p>

            {connectionStatus === "idle" || connectionStatus === "error" ? (
              <Button onClick={() => void handleConnect()} className="w-full">
                Connect
              </Button>
            ) : connectionStatus === "connecting" ? (
              <Button disabled className="w-full">
                Connecting…
              </Button>
            ) : (
              <div className="flex flex-col gap-2">
                <Button
                  onClick={() => onNavigate("voice")}
                  className="w-full"
                >
                  Go to Voice Session
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void handleDisconnect()}
                  className="w-full"
                >
                  Disconnect
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
