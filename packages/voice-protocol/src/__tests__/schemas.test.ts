import { describe, it, expect } from "vitest";
import {
  BridgeMessageSchema,
  BridgeCallRequestSchema,
  BridgeToolCallSchema,
  BridgeToolResultSchema,
  BridgeHangupSchema,
} from "../schemas.js";

describe("BridgeCallRequestSchema", () => {
  it("parses a valid call-request message", () => {
    const msg = {
      type: "bridge:call-request",
      sessionId: "sess-1",
      fromUserId: "user-1",
    };
    const result = BridgeCallRequestSchema.safeParse(msg);
    expect(result.success).toBe(true);
  });

  it("rejects missing sessionId", () => {
    const result = BridgeCallRequestSchema.safeParse({
      type: "bridge:call-request",
      fromUserId: "u",
    });
    expect(result.success).toBe(false);
  });
});

describe("BridgeToolCallSchema", () => {
  it("parses a valid tool-call message", () => {
    const msg = {
      type: "bridge:tool-call",
      callId: "call-1",
      toolName: "desktop_read_file",
      params: { path: "src/index.ts" },
    };
    const result = BridgeToolCallSchema.safeParse(msg);
    expect(result.success).toBe(true);
  });
});

describe("BridgeToolResultSchema", () => {
  it("parses a successful result", () => {
    const msg = {
      type: "bridge:tool-result",
      callId: "call-1",
      result: "file content",
    };
    expect(BridgeToolResultSchema.safeParse(msg).success).toBe(true);
  });

  it("parses an error result", () => {
    const msg = {
      type: "bridge:tool-result",
      callId: "call-1",
      result: null,
      error: "File not found",
    };
    expect(BridgeToolResultSchema.safeParse(msg).success).toBe(true);
  });
});

describe("BridgeHangupSchema", () => {
  it("parses a hangup message", () => {
    const msg = { type: "bridge:hangup", sessionId: "sess-1" };
    expect(BridgeHangupSchema.safeParse(msg).success).toBe(true);
  });
});

describe("BridgeMessageSchema (discriminated union)", () => {
  it("dispatches to correct variant by type", () => {
    const msg = { type: "bridge:hangup", sessionId: "sess-42" };
    const result = BridgeMessageSchema.safeParse(msg);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.type).toBe("bridge:hangup");
    }
  });

  it("rejects unknown type", () => {
    const result = BridgeMessageSchema.safeParse({ type: "unknown:msg" });
    expect(result.success).toBe(false);
  });
});
