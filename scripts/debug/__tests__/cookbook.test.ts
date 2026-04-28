/**
 * Vitest spec for the cookbook parser and matcher.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-runbook/spec.md
 *           §"Machine-readable cookbook".
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseCookbook, loadCookbook, runJqAgainstFile } from "../cookbook.js";

let tmpRoot: string;

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "voiceagent-cookbook-"));
});

afterEach(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe("parseCookbook", () => {
  it("parses two frontmatter entries", () => {
    const text = `---\nid: a\nsymptom_jq: '.event == "x"'\nsources: [renderer]\nlikely_cause: c\nfix_pattern: f\nverified_in_run: null\n---\n\nbody A\n\n---\nid: b\nsymptom_jq: '.event == "y"'\nsources: [main]\nlikely_cause: c2\nfix_pattern: f2\nverified_in_run: null\nexpected: true\n---\n\nbody B\n`;
    const entries = parseCookbook(text);
    expect(entries).toHaveLength(2);
    expect(entries[0]?.id).toBe("a");
    expect(entries[1]?.expected).toBe(true);
  });

  it("parses block-list sources without swallowing following fields", () => {
    const text = `---\nid: pt111\nsymptom_jq: '(.payload.text // "") | test("PT=111")'\nsources:\n  - chromium\n  - renderer\nlikely_cause: c\nfix_pattern: f\nverified_in_run: null\n---\n\nbody\n`;

    const entries = parseCookbook(text);

    expect(entries).toHaveLength(1);
    expect(entries[0]?.sources).toEqual(["chromium", "renderer"]);
    expect(entries[0]?.likely_cause).toBe("c");
  });

  it("returns empty array for input without frontmatter", () => {
    expect(parseCookbook("# heading\n\njust prose")).toEqual([]);
  });
});

describe("loadCookbook", () => {
  it("returns [] when cookbook.md is missing", () => {
    expect(loadCookbook(tmpRoot)).toEqual([]);
  });

  it("loads entries from docs/debug/cookbook.md", () => {
    fs.mkdirSync(path.join(tmpRoot, "docs", "debug"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpRoot, "docs", "debug", "cookbook.md"),
      `---\nid: foo\nsymptom_jq: '.event == "z"'\nsources: [renderer]\nlikely_cause: c\nfix_pattern: f\nverified_in_run: null\n---\n\nbody\n`,
    );
    const entries = loadCookbook(tmpRoot);
    expect(entries.map((e) => e.id)).toEqual(["foo"]);
  });
});

describe("runJqAgainstFile", () => {
  it("returns false for a missing file", () => {
    expect(
      runJqAgainstFile('.event == "x"', path.join(tmpRoot, "no.ndjson")),
    ).toBe(false);
  });

  it("returns true when at least one line matches (requires jq)", () => {
    // skip if jq missing; the harness gates on this in CI separately.
    const which = (() => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require("node:child_process").execSync("which jq", { stdio: "ignore" });
        return true;
      } catch {
        return false;
      }
    })();
    if (!which) return;
    const file = path.join(tmpRoot, "renderer.ndjson");
    fs.writeFileSync(
      file,
      JSON.stringify({ event: "x", level: "error" }) +
        "\n" +
        JSON.stringify({ event: "y", level: "info" }) +
        "\n",
    );
    expect(runJqAgainstFile('.event == "x"', file)).toBe(true);
    expect(runJqAgainstFile('.event == "missing"', file)).toBe(false);
  });
});
