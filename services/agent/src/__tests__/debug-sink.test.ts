/**
 * Spec for the agent worker's conditional debug sink.
 * The sink MUST return null (no extra writes) when DEBUG_RUN_ID is unset
 * or NODE_ENV === "production".
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Logs are absent in production builds".
 */
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { createDebugSink } from "../lib/debug-sink.js";

describe("agent debug-sink", () => {
  const orig = { ...process.env };
  beforeEach(() => {
    delete process.env["DEBUG_RUN_ID"];
    delete process.env["NODE_ENV"];
  });
  afterEach(() => {
    process.env = { ...orig };
  });

  it("returns null when DEBUG_RUN_ID is unset", () => {
    expect(createDebugSink()).toBeNull();
  });

  it("returns null in production", () => {
    process.env["DEBUG_RUN_ID"] = "RUN_X";
    process.env["NODE_ENV"] = "production";
    expect(createDebugSink()).toBeNull();
  });
});
