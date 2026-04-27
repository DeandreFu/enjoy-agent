import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import type { IncomingCall as IncomingCallData } from "../hooks/useBridgeIncoming";

type Props = {
  payload: IncomingCallData;
  onAccept: () => void;
  onReject: () => void;
};

export default function IncomingCall({ payload, onAccept, onReject }: Props) {
  const [loading, setLoading] = useState(false);

  const initials = (payload.fromUserId ?? "??").slice(0, 2).toUpperCase();

  const handleAccept = async (): Promise<void> => {
    setLoading(true);
    try {
      await window.electronAPI.acceptBridge(payload.sessionId);
      onAccept();
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async (): Promise<void> => {
    setLoading(true);
    try {
      await window.electronAPI.rejectBridge(payload.sessionId);
      onReject();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-screen flex-col items-center justify-center gap-8 bg-zinc-950 text-zinc-50">
      {/* Animated avatar ring */}
      <div className="relative flex items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-indigo-500/40 animate-ping" />
        <Avatar className="h-20 w-20 text-xl">
          <AvatarFallback className="bg-indigo-600 text-zinc-50 font-semibold">
            {initials}
          </AvatarFallback>
        </Avatar>
      </div>

      {/* Heading + caller */}
      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">
          Incoming Bridge Call
        </h1>
        <p className="text-sm text-zinc-400">
          {payload.fromUserId ?? "Unknown user"}
        </p>
      </div>

      {/* Accept / Reject */}
      <div className="flex gap-4">
        <Button
          size="lg"
          disabled={loading}
          onClick={() => void handleAccept()}
          className="rounded-full bg-green-500 px-8 hover:bg-green-600 disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          ) : (
            "Accept"
          )}
        </Button>

        <Button
          variant="destructive"
          size="lg"
          disabled={loading}
          onClick={() => void handleReject()}
          className="rounded-full px-8 disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          ) : (
            "Reject"
          )}
        </Button>
      </div>
    </div>
  );
}
