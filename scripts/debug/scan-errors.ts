/**
 * scripts/debug/scan-errors.ts
 *
 * Post-step scanner that fails the run if any NDJSON line has
 * `level === "error"` and isn't covered by a cookbook entry whose
 * `expected: true` flag explicitly whitelists it.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-e2e-harness/spec.md
 *           §"Scripted voice-chat scenario".
 */

import fs from "node:fs";
import path from "node:path";
import { LogLineSchema, type LogLine } from "./log-schema.js";
import { loadCookbook, runJqAgainstFile } from "./cookbook.js";

export type ErrorHit = {
  source: string;
  line: number;
  parsed: LogLine;
};

const SOURCES = [
  "main",
  "renderer",
  "agent",
  "api-gateway",
  "livekit",
  "whisper-api",
  "fish-speech-api",
  "chromium",
  "harness",
  "doctor",
] as const;

export async function scanErrorsForRun(
  runId: string,
  repoRoot: string,
): Promise<ErrorHit[]> {
  const logsDir = path.join(repoRoot, ".debug", "logs", runId);
  if (!fs.existsSync(logsDir)) return [];

  // Build expected-error allowlist from cookbook entries with expected: true.
  const cookbook = loadCookbook(repoRoot).filter((e) => e.expected === true);

  const hits: ErrorHit[] = [];
  for (const source of SOURCES) {
    const file = path.join(logsDir, `${source}.ndjson`);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      const raw = lines[i];
      if (!raw) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }
      const result = LogLineSchema.safeParse(parsed);
      if (!result.success) continue;
      if (result.data.level !== "error") continue;

      // Whitelist: any cookbook entry with expected:true whose jq matches this file.
      const isExpected = cookbook.some(
        (e) =>
          e.sources.includes(source) && runJqAgainstFile(e.symptom_jq, file),
      );
      if (isExpected) continue;

      hits.push({ source, line: i + 1, parsed: result.data });
    }
  }
  return hits;
}
