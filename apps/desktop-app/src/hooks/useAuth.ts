import { useState, useEffect } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type SignInCredentials = { email: string; password: string };
type SignUpCredentials = { email: string; password: string };
type VerifyOtpParams = { email: string; token: string };

type UseAuthReturn = {
  session: Session | null;
  loading: boolean;
  signIn: (credentials: SignInCredentials) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  signUp: (credentials: SignUpCredentials) => Promise<{ error: string | null }>;
  verifyOtp: (params: VerifyOtpParams) => Promise<{ error: string | null }>;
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
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : "服务不可用，请稍后重试",
      };
    } finally {
      setLoading(false);
    }
  };

  const signOut = async (): Promise<void> => {
    await supabase.auth.signOut();
    await window.electronAPI.storeSet("authToken", "");
  };

  const signUp = async (
    credentials: SignUpCredentials,
  ): Promise<{ error: string | null }> => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signUp(credentials);
      return { error: error?.message ?? null };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : "服务不可用，请稍后重试",
      };
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async ({
    email,
    token,
  }: VerifyOtpParams): Promise<{ error: string | null }> => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email,
        token,
        type: "email",
      });
      return { error: error?.message ?? null };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : "服务不可用，请稍后重试",
      };
    } finally {
      setLoading(false);
    }
  };

  return { session, loading, signIn, signOut, signUp, verifyOtp };
}
