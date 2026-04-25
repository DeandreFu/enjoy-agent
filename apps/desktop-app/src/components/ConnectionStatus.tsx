type ConnectionStatusProps = {
  status: "idle" | "connecting" | "connected" | "error";
  deviceId?: string | null;
};

const STATUS_COLORS: Record<string, string> = {
  idle: "#6b7280",
  connecting: "#f59e0b",
  connected: "#10b981",
  error: "#ef4444",
};

const STATUS_LABELS: Record<string, string> = {
  idle: "Disconnected",
  connecting: "Connecting…",
  connected: "Connected",
  error: "Error",
};

export function ConnectionStatus({
  status,
  deviceId,
}: ConnectionStatusProps): JSX.Element {
  const color = STATUS_COLORS[status] ?? "#6b7280";
  const label = STATUS_LABELS[status] ?? status;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "8px 12px",
      }}
    >
      <span
        style={{
          width: 10,
          height: 10,
          borderRadius: "50%",
          backgroundColor: color,
          display: "inline-block",
          flexShrink: 0,
        }}
      />
      <span style={{ fontSize: 14, color: "#374151" }}>{label}</span>
      {deviceId && (
        <span style={{ fontSize: 12, color: "#9ca3af", marginLeft: 4 }}>
          ({deviceId.slice(0, 8)}…)
        </span>
      )}
    </div>
  );
}
