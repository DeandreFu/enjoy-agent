import { useState } from "react";
import type { IncomingCall as IncomingCallData } from "../hooks/useBridgeIncoming";

type Props = {
  payload: IncomingCallData;
  onAccept: () => void;
  onReject: () => void;
};

export default function IncomingCall({ payload, onAccept, onReject }: Props) {
  const [loading, setLoading] = useState(false);

  async function handleAccept() {
    setLoading(true);
    try {
      await window.electronAPI.acceptBridge(payload.sessionId);
      onAccept();
    } finally {
      setLoading(false);
    }
  }

  async function handleReject() {
    setLoading(true);
    try {
      await window.electronAPI.rejectBridge(payload.sessionId);
      onReject();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        height: "100vh",
        fontFamily: "system-ui",
        background: "#0f172a",
        color: "#fff",
      }}
    >
      <div style={{ fontSize: "48px", marginBottom: "24px" }}>📱</div>
      <h1 style={{ marginBottom: "8px" }}>Incoming Bridge Call</h1>
      <p style={{ color: "#94a3b8", marginBottom: "48px" }}>
        From: {payload.fromUserId ?? "Unknown user"}
      </p>
      <div style={{ display: "flex", gap: "16px" }}>
        <button
          style={{
            padding: "16px 32px",
            borderRadius: "32px",
            border: "none",
            background: "#22c55e",
            color: "#fff",
            fontSize: "18px",
            cursor: "pointer",
          }}
          onClick={() => void handleAccept()}
          disabled={loading}
        >
          Accept
        </button>
        <button
          style={{
            padding: "16px 32px",
            borderRadius: "32px",
            border: "none",
            background: "#ef4444",
            color: "#fff",
            fontSize: "18px",
            cursor: "pointer",
          }}
          onClick={() => void handleReject()}
          disabled={loading}
        >
          Reject
        </button>
      </div>
    </div>
  );
}
