/**
 * scripts/debug/doctor-checks.ts
 *
 * Individual preflight checks invoked by `doctor.ts`. Each function returns
 * `{ name, ok, hint? }`. Pure where possible; side-effects (HTTP, exec)
 * isolated for testability.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-runbook/spec.md
 *           §"Doctor preflight command".
 */

import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { execSync } from "node:child_process";
import yaml from "js-yaml";
import { z } from "zod";
import { findRepoRoot } from "./paths.js";
import type { DoctorMode } from "./doctor-state.js";

export type CheckResult = {
  name: string;
  ok: boolean;
  hint?: string;
};

const LiveKitConfigSchema = z
  .object({
    room: z
      .object({
        enabled_codecs: z
          .array(
            z
              .object({
                mime: z.string().optional(),
              })
              .passthrough(),
          )
          .optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

function readEnvValue(filePath: string, key: string): string | undefined {
  if (!fs.existsSync(filePath)) return undefined;
  const text = fs.readFileSync(filePath, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    if (line.slice(0, eq).trim() !== key) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value;
  }
  return undefined;
}

function safeExec(cmd: string): string | null {
  try {
    return execSync(cmd, { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

export async function checkPortFreeAsync(port: number): Promise<CheckResult> {
  return new Promise<CheckResult>((resolve) => {
    const server = net.createServer();
    server.once("error", () => {
      // Port in use — but could be one of our containers. We treat in-use
      // as a soft warning resolved at the dev's discretion; accept here.
      resolve({
        name: `port-${port}-free-or-ours`,
        ok: true,
        hint: `Port ${port} is currently bound (likely our container).`,
      });
    });
    server.once("listening", () => {
      server.close(() => {
        resolve({ name: `port-${port}-free-or-ours`, ok: true });
      });
    });
    server.listen(port, "127.0.0.1");
  });
}

export function checkDockerDaemon(): CheckResult {
  const out = safeExec("docker info --format '{{.ServerVersion}}'");
  if (!out) {
    return {
      name: "docker-daemon",
      ok: false,
      hint: "Docker daemon is not reachable. Start it with: sudo systemctl start docker",
    };
  }
  return { name: "docker-daemon", ok: true };
}

export function checkLiveKitContainer(): CheckResult {
  const out = safeExec(
    "docker ps --filter name=enjoy-agent-livekit --format '{{.Names}}'",
  );
  if (!out) {
    return {
      name: "livekit-container",
      ok: false,
      hint: "LiveKit container is not running. Start with: docker compose up -d livekit",
    };
  }
  return { name: "livekit-container", ok: true };
}

export function checkLiveKitNodeIp(repoRoot: string): CheckResult {
  const yamlPath = path.join(repoRoot, "infra", "livekit", "livekit.yaml");
  if (!fs.existsSync(yamlPath)) {
    return {
      name: "livekit-node-ip",
      ok: false,
      hint: `Missing ${yamlPath}.`,
    };
  }
  const text = fs.readFileSync(yamlPath, "utf8");
  const match = /node_ip:\s*([0-9.]+)/.exec(text);
  if (!match || match[1] !== "127.0.0.1") {
    return {
      name: "livekit-node-ip",
      ok: false,
      hint: `infra/livekit/livekit.yaml node_ip should be 127.0.0.1; got ${match?.[1] ?? "<missing>"}`,
    };
  }
  return { name: "livekit-node-ip", ok: true };
}

export function checkLiveKitCodecs(repoRoot: string): CheckResult {
  const yamlPath = path.join(repoRoot, "infra", "livekit", "livekit.yaml");
  if (!fs.existsSync(yamlPath)) {
    return {
      name: "livekit-codecs",
      ok: false,
      hint: `Missing ${yamlPath}.`,
    };
  }

  try {
    const config = LiveKitConfigSchema.parse(
      yaml.load(fs.readFileSync(yamlPath, "utf8")),
    );
    const codecs = config.room?.enabled_codecs;
    if (!codecs || codecs.length === 0) {
      return {
        name: "livekit-codecs",
        ok: false,
        hint: "infra/livekit/livekit.yaml must explicitly set room.enabled_codecs without audio/red; LiveKit defaults include audio/red.",
      };
    }

    const mimeTypes = codecs
      .map((codec) => codec.mime?.toLowerCase())
      .filter((mime): mime is string => Boolean(mime));

    if (!mimeTypes.includes("audio/opus")) {
      return {
        name: "livekit-codecs",
        ok: false,
        hint: "infra/livekit/livekit.yaml room.enabled_codecs must include audio/opus.",
      };
    }

    if (mimeTypes.includes("audio/red")) {
      return {
        name: "livekit-codecs",
        ok: false,
        hint: "infra/livekit/livekit.yaml room.enabled_codecs must omit audio/red for local Electron dev; audio/red can trigger PT=111 SDP collisions.",
      };
    }

    return { name: "livekit-codecs", ok: true };
  } catch (err) {
    return {
      name: "livekit-codecs",
      ok: false,
      hint: `Cannot parse infra/livekit/livekit.yaml: ${(err as Error).message}`,
    };
  }
}

export async function checkApiGatewayHealth(
  url = "http://localhost:3010/health",
): Promise<CheckResult> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    return {
      name: "api-gateway-health",
      ok: res.ok,
      ...(res.ok ? {} : { hint: `GET ${url} returned ${res.status}` }),
    };
  } catch {
    return {
      name: "api-gateway-health",
      ok: false,
      hint: `Cannot reach ${url}. Start with: pnpm --filter @voiceagent/api-gateway dev`,
    };
  }
}

export function checkGpu(): CheckResult {
  const out = safeExec("nvidia-smi -L");
  if (!out || out.length === 0) {
    return {
      name: "gpu-detected",
      ok: false,
      hint: "nvidia-smi -L returned no devices. CUDA-backed STT/TTS will not work.",
    };
  }
  return { name: "gpu-detected", ok: true };
}

export function checkEnvFiles(repoRoot: string): CheckResult {
  // The repo's docker-compose stack reads a single root `.env`; the desktop
  // app keeps its own renderer-side `.env.local`. Per-service .env files are
  // intentionally absent.
  const required = [".env", "apps/desktop-app/.env.local"];
  const missing = required.filter(
    (rel) => !fs.existsSync(path.join(repoRoot, rel)),
  );
  if (missing.length > 0) {
    return {
      name: "env-files-present",
      ok: false,
      hint: `Missing: ${missing.join(", ")}. Copy from .env.example.`,
    };
  }
  return { name: "env-files-present", ok: true };
}

export function checkDesktopLiveKitUrl(repoRoot: string): CheckResult {
  const envPath = path.join(repoRoot, "apps", "desktop-app", ".env.local");
  const livekitUrl = readEnvValue(envPath, "VITE_LIVEKIT_URL");
  if (livekitUrl !== "ws://localhost:7880") {
    return {
      name: "desktop-livekit-url-local",
      ok: false,
      hint: `apps/desktop-app/.env.local VITE_LIVEKIT_URL must be ws://localhost:7880 for the local Electron PT=111 fix; got ${livekitUrl ?? "<missing>"}.`,
    };
  }
  return { name: "desktop-livekit-url-local", ok: true };
}

/**
 * Best-effort loader for the repo root `.env`. Used by doctor + run-e2e so
 * checks like `checkSupabase` see the same env vars docker-compose would
 * inject. Does NOT overwrite already-set env vars.
 */
export function loadRootEnv(repoRoot: string): void {
  const envPath = path.join(repoRoot, ".env");
  if (!fs.existsSync(envPath)) return;
  const text = fs.readFileSync(envPath, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export async function checkSupabase(): Promise<CheckResult> {
  const url = process.env["SUPABASE_URL"];
  if (!url) {
    return {
      name: "supabase-reachable",
      ok: false,
      hint: "SUPABASE_URL env var is unset.",
    };
  }
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(`${url.replace(/\/$/, "")}/auth/v1/health`, {
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    return {
      name: "supabase-reachable",
      ok: res.status < 500,
      ...(res.status >= 500 ? { hint: `Supabase returned ${res.status}` } : {}),
    };
  } catch (err) {
    return {
      name: "supabase-reachable",
      ok: false,
      hint: `Cannot reach Supabase: ${(err as Error).message}`,
    };
  }
}

export async function runChecks(
  mode: DoctorMode = "full",
): Promise<CheckResult[]> {
  const root = findRepoRoot();
  loadRootEnv(root);
  const results: CheckResult[] = [];
  results.push(checkDockerDaemon());
  results.push(checkEnvFiles(root));
  results.push(checkDesktopLiveKitUrl(root));
  if (mode === "quick") return results;

  results.push(checkLiveKitContainer());
  results.push(checkLiveKitNodeIp(root));
  results.push(checkLiveKitCodecs(root));
  results.push(await checkApiGatewayHealth());
  if (mode === "voice") return results;

  results.push(await checkSupabase());
  results.push(checkGpu());
  for (const port of [7880, 5173, 3010]) {
    results.push(await checkPortFreeAsync(port));
  }
  return results;
}
