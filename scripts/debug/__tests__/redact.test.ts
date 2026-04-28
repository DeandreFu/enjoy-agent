/**
 * Vitest spec for redact() — applies JWT regex + key-name deny-list before
 * any payload is written to disk by the AI debug harness.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Sensitive value redaction".
 */

import { describe, expect, it } from "vitest";
import { redact } from "../redact.js";

const JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwibmFtZSI6IkFsaWNlIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";

describe("redact()", () => {
  it("returns primitives unchanged when no JWT shape", () => {
    expect(redact("hello")).toBe("hello");
    expect(redact(42)).toBe(42);
    expect(redact(true)).toBe(true);
    expect(redact(null)).toBe(null);
  });

  it("replaces JWT-shaped strings", () => {
    expect(redact(JWT)).toBe("[REDACTED:JWT]");
  });

  it("replaces JWT inside a longer string", () => {
    const out = redact(`Bearer ${JWT} ok`);
    expect(out).toBe("Bearer [REDACTED:JWT] ok");
  });

  it("redacts deny-listed keys regardless of value type", () => {
    const out = redact({
      token: "abc",
      Password: 123,
      secret: { nested: "x" },
      apiKey: null,
      anonKey: "ey...",
    }) as Record<string, unknown>;
    expect(out["token"]).toBe("[REDACTED]");
    expect(out["Password"]).toBe("[REDACTED]");
    expect(out["secret"]).toBe("[REDACTED]");
    expect(out["apiKey"]).toBe("[REDACTED]");
    expect(out["anonKey"]).toBe("[REDACTED]");
  });

  it("recurses into nested objects and preserves wrappers", () => {
    const input = { user: { apiKey: "abc123", name: "alice" } };
    const out = redact(input) as { user: { apiKey: string; name: string } };
    expect(out.user.apiKey).toBe("[REDACTED]");
    expect(out.user.name).toBe("alice");
  });

  it("walks arrays", () => {
    const out = redact([{ token: "x" }, "plain", { name: "y" }]) as Array<
      Record<string, unknown> | string
    >;
    expect((out[0] as Record<string, unknown>)["token"]).toBe("[REDACTED]");
    expect(out[1]).toBe("plain");
    expect((out[2] as Record<string, unknown>)["name"]).toBe("y");
  });

  it("redacts JWT substrings even when key is benign", () => {
    const out = redact({ message: `Auth: ${JWT}` }) as Record<string, unknown>;
    expect(out["message"]).toBe("Auth: [REDACTED:JWT]");
  });
});
