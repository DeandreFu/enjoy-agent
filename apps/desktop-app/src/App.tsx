import { useState, useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import IncomingCall from "./pages/IncomingCall";
import { VoiceSession } from "./pages/VoiceSession";
import { useBridgeIncoming } from "./hooks/useBridgeIncoming";
import "./App.css";

const queryClient = new QueryClient();

export type Page = "login" | "dashboard" | "voice" | "incoming-call";

function AppContent() {
  const [page, setPage] = useState<Page>("login");
  const [initialised, setInitialised] = useState(false);
  const { incomingCall, accept, reject } = useBridgeIncoming();

  // Task 3.2: On mount check stored auth token to decide initial page
  useEffect(() => {
    void window.electronAPI.storeGet("authToken").then((token) => {
      setPage(token ? "dashboard" : "login");
      setInitialised(true);
    });
  }, []);

  // Auto-navigate to incoming-call screen when a call arrives
  useEffect(() => {
    window.electronAPI?.onBridgeIncoming((payload) => {
      const p = payload as { type: string };
      if (p.type === "call-request") {
        setPage("incoming-call");
      }
    });
  }, []);

  const handleAccept = async (): Promise<void> => {
    await accept();
    setPage("voice");
  };

  const handleReject = async (): Promise<void> => {
    await reject();
    setPage("dashboard");
  };

  // Don't render until token check completes (avoids flash)
  if (!initialised) return null;

  return (
    <div className="app h-screen bg-background text-foreground">
      {/* Task 3.3: pass onSuccess to Login */}
      {page === "login" && (
        <Login onSuccess={() => setPage("dashboard")} />
      )}
      {/* Task 3.4: pass onSignOut down to child pages */}
      {page === "dashboard" && (
        <Dashboard
          onNavigate={setPage}
          onSignOut={() => setPage("login")}
        />
      )}
      {page === "voice" && (
        <VoiceSession
          onDisconnect={() => setPage("dashboard")}
          onSignOut={() => setPage("login")}
        />
      )}
      {page === "incoming-call" && incomingCall && (
        <IncomingCall
          payload={incomingCall}
          onAccept={() => void handleAccept()}
          onReject={() => void handleReject()}
        />
      )}
      {page === "incoming-call" && !incomingCall && (
        <Dashboard
          onNavigate={setPage}
          onSignOut={() => setPage("login")}
        />
      )}
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AppContent />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
