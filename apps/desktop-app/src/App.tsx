import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Dashboard from "./pages/Dashboard";
import IncomingCall from "./pages/IncomingCall";
import { VoiceSession } from "./pages/VoiceSession";
import { useBridgeIncoming } from "./hooks/useBridgeIncoming";
import "./App.css";

const queryClient = new QueryClient();

export type Page = "dashboard" | "voice" | "incoming-call";

function AppContent() {
  const [page, setPage] = useState<Page>("dashboard");
  const { incomingCall, accept, reject } = useBridgeIncoming();

  // Auto-navigate to incoming-call screen when a call arrives
  useState(() => {
    window.electronAPI?.onBridgeIncoming((payload) => {
      const p = payload as { type: string };
      if (p.type === "call-request") {
        setPage("incoming-call");
      }
    });
  });

  const handleAccept = async (): Promise<void> => {
    await accept();
    setPage("voice");
  };

  const handleReject = async (): Promise<void> => {
    await reject();
    setPage("dashboard");
  };

  return (
    <div className="app">
      {page === "dashboard" && <Dashboard />}
      {page === "voice" && <VoiceSession />}
      {page === "incoming-call" && incomingCall && (
        <IncomingCall
          payload={incomingCall}
          onAccept={() => void handleAccept()}
          onReject={() => void handleReject()}
        />
      )}
      {page === "incoming-call" && !incomingCall && <Dashboard />}
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppContent />
    </QueryClientProvider>
  );
}

export default App;
