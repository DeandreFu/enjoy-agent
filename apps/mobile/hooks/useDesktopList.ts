import { useState, useEffect, useRef } from "react";
import type { DesktopDevice } from "@voiceagent/shared-types";
import { supabase } from "../services/supabase";

const API_BASE_URL = process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "";

export function useDesktopList() {
  const [devices, setDevices] = useState<DesktopDevice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;

    async function connect() {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;

        const response = await fetch(`${API_BASE_URL}/events`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.body) return;

        const reader = response.body.getReader();
        readerRef.current = reader;
        const decoder = new TextDecoder();
        let buffer = "";

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (line.startsWith("event: device:online")) {
              // next line has data
            } else if (line.startsWith("data: ")) {
              try {
                const data = JSON.parse(line.slice(6)) as { deviceId?: string };
                if (data.deviceId) {
                  // Refresh device list from Supabase
                  const { data: devs } = await supabase
                    .from("devices")
                    .select("*")
                    .eq("status", "online");
                  if (devs) setDevices(devs as DesktopDevice[]);
                }
              } catch {
                // ignore parse errors
              }
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "SSE connection failed",
          );
        }
      }
    }

    void connect();

    return () => {
      cancelled = true;
      readerRef.current?.cancel().catch(() => undefined);
    };
  }, []);

  return { devices, error };
}
