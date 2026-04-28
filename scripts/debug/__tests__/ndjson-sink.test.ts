/**
 * Vitest spec for createSink() — the per-source NDJSON appender used by the
 * AI debug harness.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Unified NDJSON log substrate" — one file per source, runId
 *           scoped, valid JSON per line.
 */

import { describe, expect, it, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createSink } from "../ndjson-sink.js";

let tmpRoot: string;

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "voiceagent-debug-"));
});

afterEach(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe("createSink()", () => {
  it("creates the runId/source.ndjson file lazily on first write", async () => {
    const sink = createSink({
      runId: "01J0RUN",
      source: "agent",
      root: tmpRoot,
    });
    const expected = path.join(tmpRoot, "logs", "01J0RUN", "agent.ndjson");
    expect(fs.existsSync(expected)).toBe(false);
    sink.write({
      ts: "2026-04-27T12:00:00.000Z",
      level: "info",
      source: "agent",
      runId: "01J0RUN",
      event: "agent.started",
    });
    await sink.close();
    expect(fs.existsSync(expected)).toBe(true);
  });

  it("writes one valid JSON object per line", async () => {
    const sink = createSink({
      runId: "01J0RUN",
      source: "agent",
      root: tmpRoot,
    });
    sink.write({
      ts: "2026-04-27T12:00:00.000Z",
      level: "info",
      source: "agent",
      runId: "01J0RUN",
      event: "a",
    });
    sink.write({
      ts: "2026-04-27T12:00:00.001Z",
      level: "info",
      source: "agent",
      runId: "01J0RUN",
      event: "b",
      payload: { n: 1 },
    });
    await sink.close();
    const content = fs.readFileSync(
      path.join(tmpRoot, "logs", "01J0RUN", "agent.ndjson"),
      "utf8",
    );
    const lines = content.trim().split("\n");
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(() => JSON.parse(line)).not.toThrow();
    }
    expect(JSON.parse(lines[1] ?? "")).toMatchObject({
      event: "b",
      payload: { n: 1 },
    });
  });

  it("scopes different runIds to different directories", async () => {
    const a = createSink({ runId: "RUN_A", source: "agent", root: tmpRoot });
    const b = createSink({ runId: "RUN_B", source: "agent", root: tmpRoot });
    a.write({
      ts: "t",
      level: "info",
      source: "agent",
      runId: "RUN_A",
      event: "a",
    });
    b.write({
      ts: "t",
      level: "info",
      source: "agent",
      runId: "RUN_B",
      event: "b",
    });
    await a.close();
    await b.close();
    expect(
      fs.existsSync(path.join(tmpRoot, "logs", "RUN_A", "agent.ndjson")),
    ).toBe(true);
    expect(
      fs.existsSync(path.join(tmpRoot, "logs", "RUN_B", "agent.ndjson")),
    ).toBe(true);
  });
});
