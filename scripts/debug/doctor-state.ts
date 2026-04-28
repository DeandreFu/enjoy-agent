import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { z } from "zod";
import type { CheckResult } from "./doctor-checks.js";

export const DOCTOR_COMMAND_VERSION =
  "2026-04-28.optimize-ai-debug-harness-roi";
export const DEFAULT_DOCTOR_FRESHNESS_MS = 30 * 60 * 1000;

export const DoctorModeSchema = z.enum(["full", "voice", "quick"]);
export type DoctorMode = z.infer<typeof DoctorModeSchema>;

const CheckResultSchema = z.object({
  name: z.string().min(1),
  ok: z.boolean(),
  hint: z.string().optional(),
});

export const DoctorStateSchema = z.object({
  checkedAt: z.string().min(1),
  mode: DoctorModeSchema,
  commandVersion: z.string().min(1),
  inputHash: z.string().min(1),
  ok: z.boolean(),
  checks: z.array(CheckResultSchema),
});
export type DoctorState = z.infer<typeof DoctorStateSchema>;

export type DoctorCacheStatus =
  | "fresh"
  | "missing"
  | "invalid"
  | "failed"
  | "stale"
  | "mode-uncovered"
  | "input-changed";

export type DoctorCacheEvaluation = {
  status: DoctorCacheStatus;
  reusable: boolean;
  state: DoctorState | null;
};

export type DoctorPreflightResult = {
  mode: DoctorMode;
  cacheStatus: DoctorCacheStatus | "run";
  cached: boolean;
  durationMs: number;
};

const HASHED_INPUTS = [
  "package.json",
  "pnpm-lock.yaml",
  "docker-compose.yml",
  "infra/livekit/livekit.yaml",
  ".env",
  "apps/desktop-app/.env.local",
  "scripts/debug/doctor.ts",
  "scripts/debug/doctor-checks.ts",
  "scripts/debug/doctor-state.ts",
];

export function getDoctorStatePath(repoRoot: string): string {
  return path.join(repoRoot, ".debug", "state", "doctor-latest.json");
}

export function parseDoctorMode(args: string[]): DoctorMode {
  const modeIndex = args.findIndex((arg) => arg === "--mode" || arg === "-m");
  const rawMode = modeIndex >= 0 ? args[modeIndex + 1] : undefined;
  return DoctorModeSchema.parse(rawMode ?? "full");
}

export function doctorModeCovers(
  cachedMode: DoctorMode,
  requestedMode: DoctorMode,
): boolean {
  if (cachedMode === "full") return true;
  if (cachedMode === "voice")
    return requestedMode === "voice" || requestedMode === "quick";
  return requestedMode === "quick";
}

export function computeDoctorInputHash(repoRoot: string): string {
  const hash = crypto.createHash("sha256");
  hash.update(DOCTOR_COMMAND_VERSION);
  for (const rel of HASHED_INPUTS) {
    const file = path.join(repoRoot, rel);
    hash.update(rel);
    if (!fs.existsSync(file)) {
      hash.update("missing");
      continue;
    }
    hash.update(fs.readFileSync(file));
  }
  return hash.digest("hex");
}

export function readDoctorState(repoRoot: string): DoctorState | null {
  const file = getDoctorStatePath(repoRoot);
  if (!fs.existsSync(file)) return null;
  try {
    return DoctorStateSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
  } catch {
    return null;
  }
}

export function writeDoctorState(repoRoot: string, state: DoctorState): void {
  const file = getDoctorStatePath(repoRoot);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`);
}

export function buildDoctorState(
  repoRoot: string,
  mode: DoctorMode,
  checks: CheckResult[],
  checkedAt = new Date().toISOString(),
): DoctorState {
  return {
    checkedAt,
    mode,
    commandVersion: DOCTOR_COMMAND_VERSION,
    inputHash: computeDoctorInputHash(repoRoot),
    ok: checks.every((check) => check.ok),
    checks,
  };
}

export function evaluateDoctorCache(
  repoRoot: string,
  requestedMode: DoctorMode,
  now = new Date(),
  freshnessMs = DEFAULT_DOCTOR_FRESHNESS_MS,
): DoctorCacheEvaluation {
  const file = getDoctorStatePath(repoRoot);
  if (!fs.existsSync(file))
    return { status: "missing", reusable: false, state: null };

  let state: DoctorState;
  try {
    state = DoctorStateSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
  } catch {
    return { status: "invalid", reusable: false, state: null };
  }

  if (!state.ok) return { status: "failed", reusable: false, state };
  const ageMs = now.getTime() - new Date(state.checkedAt).getTime();
  if (!Number.isFinite(ageMs) || ageMs > freshnessMs) {
    return { status: "stale", reusable: false, state };
  }
  if (!doctorModeCovers(state.mode, requestedMode)) {
    return { status: "mode-uncovered", reusable: false, state };
  }
  if (state.commandVersion !== DOCTOR_COMMAND_VERSION) {
    return { status: "input-changed", reusable: false, state };
  }
  if (state.inputHash !== computeDoctorInputHash(repoRoot)) {
    return { status: "input-changed", reusable: false, state };
  }
  return { status: "fresh", reusable: true, state };
}

export function ensureDoctorPreflight(
  repoRoot: string,
  runId: string,
  mode: DoctorMode,
): DoctorPreflightResult {
  const start = Date.now();
  const cache = evaluateDoctorCache(repoRoot, mode);
  if (cache.reusable) {
    return {
      mode,
      cacheStatus: cache.status,
      cached: true,
      durationMs: Date.now() - start,
    };
  }

  const res = spawnSync("pnpm", ["debug:doctor", "--", "--mode", mode], {
    cwd: repoRoot,
    env: { ...process.env, DEBUG_RUN_ID: runId },
    stdio: "inherit",
  });
  if (res.status !== 0) throw new Error(`doctor exited ${res.status}`);
  return {
    mode,
    cacheStatus: cache.status === "missing" ? "run" : cache.status,
    cached: false,
    durationMs: Date.now() - start,
  };
}
