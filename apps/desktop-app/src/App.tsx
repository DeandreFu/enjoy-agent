import { useState, useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import VerifyOtp from "./pages/VerifyOtp";
import Dashboard from "./pages/Dashboard";
import IncomingCall from "./pages/IncomingCall";
import { FloatingIsland } from "./pages/FloatingIsland";
import { ConfigGuide } from "./pages/ConfigGuide";
import { useBridgeIncoming } from "./hooks/useBridgeIncoming";
import { DesktopSessionProvider } from "./contexts/DesktopSessionContext";
import "./App.css";

const queryClient = new QueryClient();

export type Page =
  | "login"
  | "signup"
  | "verify-otp"
  | "dashboard"
  | "voice"
  | "incoming-call";

/** Returns true when all critical env vars are present and non-placeholder. */
function isConfigured(): boolean {
  const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
  const key = import.meta.env["VITE_SUPABASE_ANON_KEY"] as string | undefined;
  if (!url || !key) return false;
  if (url.includes("your-supabase") || url === "http://localhost:54321")
    return false;
  if (key === "placeholder") return false;
  return true;
}

function AppContent() {
  const [page, setPage] = useState<Page>("login");
  const [initialised, setInitialised] = useState(false);
  const [signupEmail, setSignupEmail] = useState("");
  const { incomingCall, accept, reject } = useBridgeIncoming();

  // Task 3.2: On mount check stored auth token to decide initial page
  useEffect(() => {
    void window.electronAPI.storeGet("authToken").then((token) => {
      setPage(token ? "voice" : "login");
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
    setPage("voice");
  };

  // Don't render until token check completes (avoids flash)
  if (!initialised) return null;

  const appClassName =
    page === "voice"
      ? "app h-screen bg-transparent text-foreground"
      : "app h-screen bg-background text-foreground";

  return (
    <div className={appClassName}>
      {/* Task 3.3: pass onSuccess to Login */}
      {page === "login" && (
        <Login
          onSuccess={() => setPage("voice")}
          onSignUp={() => setPage("signup")}
        />
      )}
      {page === "signup" && (
        <Signup
          onSuccess={(email) => {
            setSignupEmail(email);
            setPage("verify-otp");
          }}
          onBack={() => setPage("login")}
        />
      )}
      {page === "verify-otp" && (
        <VerifyOtp
          email={signupEmail}
          onSuccess={() => setPage("voice")}
          onBack={() => setPage("signup")}
        />
      )}
      {/* Task 3.4: pass onSignOut down to child pages */}
      {page === "dashboard" && (
        <Dashboard onNavigate={setPage} onSignOut={() => setPage("login")} />
      )}
      {page === "voice" && (
        <FloatingIsland
          onDisconnect={() => setPage("voice")}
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
        <Dashboard onNavigate={setPage} onSignOut={() => setPage("login")} />
      )}
    </div>
  );
}

function App() {
  if (!isConfigured()) {
    return <ConfigGuide />;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <DesktopSessionProvider>
          <AppContent />
        </DesktopSessionProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
