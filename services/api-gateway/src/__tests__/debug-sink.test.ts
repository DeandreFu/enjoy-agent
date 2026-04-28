/**
 * Spec for the conditional debug sink wiring in api-gateway.
 *
 * The sink MUST be a no-op when DEBUG_RUN_ID is unset (production path).
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Logs are absent in production builds".
 */
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { createDebugSink } from "../lib/debug-sink.js";

describe("api-gateway debug-sink", () => {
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

  it("returns null in production even with DEBUG_RUN_ID", () => {
    process.env["DEBUG_RUN_ID"] = "RUN_X";
    process.env["NODE_ENV"] = "production";
    expect(createDebugSink()).toBeNull();
  });
});
