import { useState, useCallback } from "react";
import { api } from "../services/api";
import { useAppStore } from "../store/app.store";

export function useBridgeCall() {
  const [isInitiating, setIsInitiating] = useState(false);
  const setBridgeSession = useAppStore((s) => s.setBridgeSession);
  const bridgeSession = useAppStore((s) => s.bridgeSession);

  const initiate = useCallback(
    async (targetDeviceId: string) => {
      setIsInitiating(true);
      try {
        const result = await api.initiateBridge(targetDeviceId);
        setBridgeSession({ ...result, targetDeviceId });
        return result.sessionId;
      } finally {
        setIsInitiating(false);
      }
    },
    [setBridgeSession],
  );

  const end = useCallback(async () => {
    if (!bridgeSession) return;
    await api.endBridge(bridgeSession.sessionId);
    setBridgeSession(null);
  }, [bridgeSession, setBridgeSession]);

  return { isInitiating, bridgeSession, initiate, end };
}
