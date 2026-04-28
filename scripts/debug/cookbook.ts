/**
 * scripts/debug/cookbook.ts
 *
 * Loads `docs/debug/cookbook.md`, parses YAML frontmatter blocks, and
 * provides matching/append helpers used by `scan-errors.ts` and
 * `run-e2e.ts`.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-runbook/spec.md
 *           §"Machine-readable cookbook".
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import yaml from "js-yaml";
import { findRepoRoot } from "./paths.js";

export type CookbookEntry = {
  id: string;
  symptom_jq: string;
  sources: string[];
  likely_cause: string;
  fix_pattern: string;
  verified_in_run: string | null;
  expected?: boolean;
  body: string;
};

export type MatchedEntry = CookbookEntry & {
  matchedSources: string[];
};

export function parseCookbook(text: string): CookbookEntry[] {
  const entries: CookbookEntry[] = [];
  // Split on lines that are exactly "---". Each odd-indexed chunk is YAML
  // frontmatter; the next chunk (until the next "---") is the entry body.
  const parts = text.split(/^---\s*$/m);
  // parts: [prelude, fm1, body1, fm2, body2, ...]
  for (let i = 1; i + 1 < parts.length; i += 2) {
    const fmText = (parts[i] ?? "").trim();
    const body = (parts[i + 1] ?? "").trim();
    if (!fmText) continue;
    let fm: Record<string, unknown>;
    try {
      fm = (yaml.load(fmText) ?? {}) as Record<string, unknown>;
    } catch {
      continue;
    }
    const id = String(fm["id"] ?? "");
    if (!id) continue;
    entries.push({
      id,
      symptom_jq: String(fm["symptom_jq"] ?? ""),
      sources: Array.isArray(fm["sources"])
        ? (fm["sources"] as unknown[]).map(String)
        : [],
      likely_cause: String(fm["likely_cause"] ?? ""),
      fix_pattern: String(fm["fix_pattern"] ?? ""),
      verified_in_run:
        fm["verified_in_run"] == null ? null : String(fm["verified_in_run"]),
      ...(typeof fm["expected"] === "boolean"
        ? { expected: fm["expected"] }
        : {}),
      body,
    });
  }
  return entries;
}

export function loadCookbook(repoRoot?: string): CookbookEntry[] {
  const root = repoRoot ?? findRepoRoot();
  const file = path.join(root, "docs", "debug", "cookbook.md");
  if (!fs.existsSync(file)) return [];
  return parseCookbook(fs.readFileSync(file, "utf8"));
}

/**
 * Run a `jq` expression against a single NDJSON file. Returns true if any
 * line matches. Requires the `jq` binary on PATH.
 */
export function runJqAgainstFile(jqExpr: string, ndjsonPath: string): boolean {
  if (!fs.existsSync(ndjsonPath)) return false;
  try {
    const out = execSync(
      `jq -c 'select(${jqExpr.replace(/'/g, "'\\''")})' ${JSON.stringify(ndjsonPath)}`,
      { stdio: ["ignore", "pipe", "ignore"] },
    )
      .toString()
      .trim();
    return out.length > 0;
  } catch {
    return false;
  }
}

export async function matchAgainstRun(
  runId: string,
  repoRoot?: string,
): Promise<MatchedEntry[]> {
  const root = repoRoot ?? findRepoRoot();
  const logsDir = path.join(root, ".debug", "logs", runId);
  const entries = loadCookbook(root);
  const out: MatchedEntry[] = [];
  for (const entry of entries) {
    const matchedSources: string[] = [];
    for (const source of entry.sources) {
      const file = path.join(logsDir, `${source}.ndjson`);
      if (runJqAgainstFile(entry.symptom_jq, file)) {
        matchedSources.push(source);
      }
    }
    if (matchedSources.length > 0) {
      out.push({ ...entry, matchedSources });
    }
  }
  return out;
}

export function appendNewEntry(
  stub: Omit<CookbookEntry, "body"> & { body?: string },
  repoRoot?: string,
): void {
  const root = repoRoot ?? findRepoRoot();
  const file = path.join(root, "docs", "debug", "cookbook.md");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const fm = {
    id: stub.id,
    symptom_jq: stub.symptom_jq,
    sources: stub.sources,
    likely_cause: stub.likely_cause,
    fix_pattern: stub.fix_pattern,
    verified_in_run: stub.verified_in_run,
    ...(stub.expected !== undefined ? { expected: stub.expected } : {}),
  };
  const block = `---\n${yaml.dump(fm).trim()}\n---\n\n${stub.body ?? ""}\n\n`;
  fs.appendFileSync(file, block);
}
