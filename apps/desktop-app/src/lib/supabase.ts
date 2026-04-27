import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
const supabaseAnonKey = import.meta.env["VITE_SUPABASE_ANON_KEY"] as
  | string
  | undefined;

if (!supabaseUrl || !supabaseAnonKey) {
  // Warn at startup so developers notice missing env vars, but do NOT throw at
  // module level — a module-level throw crashes the renderer before React mounts,
  // producing a blank white screen with no visible error.
  console.warn(
    "[supabase] VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is not set. " +
      "Auth operations will fail. Set these values in apps/desktop-app/.env.",
  );
}

// Singleton — no custom storage adapter; token persisted via electron-store IPC.
// Falls back to placeholder strings so createClient does not throw; actual API
// calls will return 4xx errors which the auth hooks handle gracefully.
export const supabase = createClient(
  supabaseUrl ?? "http://localhost:54321",
  supabaseAnonKey ?? "placeholder",
);
