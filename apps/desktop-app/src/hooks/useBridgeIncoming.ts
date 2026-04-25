import { useState, useEffect } from "react";
import type { BridgeIncomingPayload } from "../../electron/preload/api";

export type IncomingCall = {
  sessionId: string;
  fromUserId: string;
};

type UseBridgeIncomingReturn = {
  incomingCall: IncomingCall | null;
  accept: () => Promise<void>;
  reject: () => Promise<void>;
};

/**
 * Listens for bridge:call-request events forwarded from the main process
 * and provides accept/reject actions.
 */
export function useBridgeIncoming(): UseBridgeIncomingReturn {
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);

  useEffect(() => {
    window.electronAPI.onBridgeIncoming((payload: unknown) => {
      const p = payload as BridgeIncomingPayload;
      if (p.type === "call-request") {
        setIncomingCall({ sessionId: p.sessionId, fromUserId: p.fromUserId });
      } else if (p.type === "rejected" || p.type === "ended") {
        setIncomingCall(null);
      }
    });
  }, []);

  const accept = async (): Promise<void> => {
    if (!incomingCall) return;
    await window.electronAPI.acceptBridge(incomingCall.sessionId);
    setIncomingCall(null);
  };

  const reject = async (): Promise<void> => {
    if (!incomingCall) return;
    await window.electronAPI.rejectBridge(incomingCall.sessionId);
    setIncomingCall(null);
  };

  return { incomingCall, accept, reject };
}
