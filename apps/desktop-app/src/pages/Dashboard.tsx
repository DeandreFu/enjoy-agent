export default function Dashboard() {
  return (
    <div style={{ padding: "24px", fontFamily: "system-ui" }}>
      <h1>VoiceAgent Desktop</h1>
      <div
        style={{
          padding: "16px",
          borderRadius: "8px",
          background: "#f1f5f9",
          marginBottom: "16px",
        }}
      >
        <h2 style={{ margin: "0 0 8px" }}>Status</h2>
        <p style={{ margin: 0, color: "#22c55e" }}>● Connected to LiveKit</p>
      </div>
      <p style={{ color: "#64748b", fontSize: "14px" }}>
        The desktop agent is running. Mobile apps can call you for AI-assisted
        workspace sessions.
      </p>
    </div>
  );
}
