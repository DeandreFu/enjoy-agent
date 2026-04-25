import { ConnectionStatus } from "../components/ConnectionStatus";
import { ToolCallLog } from "../components/ToolCallLog";
import { useDesktopSession } from "../hooks/useDesktopSession";

export function VoiceSession(): JSX.Element {
  const { connectionStatus, deviceId } = useDesktopSession();

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        background: "#f9fafb",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 24px",
          background: "#fff",
          borderBottom: "1px solid #e5e7eb",
        }}
      >
        <h1
          style={{ margin: 0, fontSize: 18, fontWeight: 600, color: "#111827" }}
        >
          VoiceAgent Desktop
        </h1>
        <ConnectionStatus status={connectionStatus} deviceId={deviceId} />
      </div>

      {/* Main content */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* Center status */}
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "column",
            gap: 16,
          }}
        >
          {connectionStatus === "connected" ? (
            <>
              <div
                style={{
                  width: 80,
                  height: 80,
                  borderRadius: "50%",
                  background: "linear-gradient(135deg, #10b981, #059669)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <span style={{ fontSize: 36 }}>🎙</span>
              </div>
              <p style={{ color: "#374151", margin: 0 }}>
                Listening for voice calls…
              </p>
            </>
          ) : (
            <p style={{ color: "#9ca3af", margin: 0 }}>
              {connectionStatus === "connecting"
                ? "Connecting to VoiceAgent…"
                : "Not connected"}
            </p>
          )}
        </div>

        {/* Sidebar: tool call log */}
        <div
          style={{
            width: 280,
            borderLeft: "1px solid #e5e7eb",
            overflowY: "auto",
            background: "#fff",
          }}
        >
          <div
            style={{
              padding: "10px 12px",
              fontWeight: 600,
              fontSize: 13,
              color: "#374151",
              borderBottom: "1px solid #e5e7eb",
            }}
          >
            Tool Executions
          </div>
          <ToolCallLog />
        </div>
      </div>
    </div>
  );
}
