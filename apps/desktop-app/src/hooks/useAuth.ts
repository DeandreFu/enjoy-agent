import { useState, useEffect } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type SignInCredentials = { email: string; password: string };

type UseAuthReturn = {
  session: Session | null;
  loading: boolean;
  signIn: (credentials: SignInCredentials) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
};

export function useAuth(): UseAuthReturn {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Restore session from Supabase on mount
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    // Subscribe to auth state changes
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession);
        if (newSession?.access_token) {
          void window.electronAPI.storeSet(
            "authToken",
            newSession.access_token,
          );
        } else {
          void window.electronAPI.storeSet("authToken", "");
        }
      },
    );

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = async (
    credentials: SignInCredentials,
  ): Promise<{ error: string | null }> => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword(credentials);
      return { error: error?.message ?? null };
    } finally {
      setLoading(false);
    }
  };

  const signOut = async (): Promise<void> => {
    await supabase.auth.signOut();
    await window.electronAPI.storeSet("authToken", "");
  };

  return { session, loading, signIn, signOut };
}
