/**
 * Vitest spec for `pruneDir` from clean.ts.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Run cleanup utility".
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pruneDir } from "../clean.js";

let tmpRoot: string;

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "voiceagent-clean-"));
});

afterEach(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

describe("pruneDir", () => {
  it("returns [] for missing dir", () => {
    expect(pruneDir(path.join(tmpRoot, "missing"), Date.now())).toEqual([]);
  });

  it("does not remove fresh directories", () => {
    const fresh = path.join(tmpRoot, "fresh");
    fs.mkdirSync(fresh);
    const removed = pruneDir(tmpRoot, Date.now());
    expect(removed).toEqual([]);
    expect(fs.existsSync(fresh)).toBe(true);
  });

  it("removes directories older than 7 days", () => {
    const old = path.join(tmpRoot, "old");
    fs.mkdirSync(old);
    const eightDaysAgo = (Date.now() - 8 * 24 * 60 * 60 * 1000) / 1000;
    fs.utimesSync(old, eightDaysAgo, eightDaysAgo);
    const removed = pruneDir(tmpRoot, Date.now());
    expect(removed).toEqual([old]);
    expect(fs.existsSync(old)).toBe(false);
  });

  it("is idempotent", () => {
    const old = path.join(tmpRoot, "old");
    fs.mkdirSync(old);
    const eightDaysAgo = (Date.now() - 8 * 24 * 60 * 60 * 1000) / 1000;
    fs.utimesSync(old, eightDaysAgo, eightDaysAgo);
    pruneDir(tmpRoot, Date.now());
    expect(pruneDir(tmpRoot, Date.now())).toEqual([]);
  });

  it("ignores non-directory entries", () => {
    fs.writeFileSync(path.join(tmpRoot, "file.txt"), "data");
    const removed = pruneDir(tmpRoot, Date.now() + SEVEN_DAYS_MS * 2);
    expect(removed).toEqual([]);
  });
});
