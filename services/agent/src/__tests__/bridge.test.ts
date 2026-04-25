import { describe, it, expect, vi, beforeEach } from "vitest";
import { BridgeProcessor } from "../bridge.js";

function makeMockRoom() {
  const listeners = new Map<string, ((...args: unknown[]) => void)[]>();
  return {
    on: vi.fn((event: string, fn: (...args: unknown[]) => void) => {
      const list = listeners.get(event) ?? [];
      list.push(fn);
      listeners.set(event, list);
    }),
    off: vi.fn(),
    localParticipant: {
      publishData: vi.fn().mockResolvedValue(undefined),
    },
    emit: (event: string, ...args: unknown[]) => {
      const fns = listeners.get(event) ?? [];
      for (const fn of fns) fn(...args);
    },
  };
}

describe("BridgeProcessor", () => {
  it("sends a tool-call message and resolves with result", async () => {
    const room = makeMockRoom();
    const bridge = new BridgeProcessor(room as any);
    bridge.setDesktopIdentity("desktop:device-1");

    const callPromise = bridge.callTool("read_file", { path: "src/index.ts" });

    // Simulate desktop responding with tool-result
    const sentData = room.localParticipant.publishData.mock
      .calls[0]?.[0] as Uint8Array;
    const sentMsg = JSON.parse(new TextDecoder().decode(sentData)) as {
      callId: string;
    };
    const callId = sentMsg.callId;

    const resultMsg = JSON.stringify({
      type: "bridge:tool-result",
      callId,
      result: "file content here",
    });
    room.emit("dataReceived", new TextEncoder().encode(resultMsg));

    const result = await callPromise;
    expect(result).toBe("file content here");
  });

  it("rejects with error when tool-result has error field", async () => {
    const room = makeMockRoom();
    const bridge = new BridgeProcessor(room as any);

    const callPromise = bridge.callTool("read_file", { path: "missing.ts" });

    const sentData = room.localParticipant.publishData.mock
      .calls[0]?.[0] as Uint8Array;
    const sentMsg = JSON.parse(new TextDecoder().decode(sentData)) as {
      callId: string;
    };
    const callId = sentMsg.callId;

    const resultMsg = JSON.stringify({
      type: "bridge:tool-result",
      callId,
      result: null,
      error: "File not found",
    });
    room.emit("dataReceived", new TextEncoder().encode(resultMsg));

    await expect(callPromise).rejects.toThrow("File not found");
  });

  it("publishes tool-call with correct structure", async () => {
    const room = makeMockRoom();
    const bridge = new BridgeProcessor(room as any);
    bridge.setDesktopIdentity("desktop:device-1");

    // Start call but don't await (it will timeout in real test)
    const callPromise = bridge.callTool("list_files", { directory: "src" });

    expect(room.localParticipant.publishData).toHaveBeenCalled();
    const sentData = room.localParticipant.publishData.mock
      .calls[0]?.[0] as Uint8Array;
    const sentMsg = JSON.parse(new TextDecoder().decode(sentData)) as Record<
      string,
      unknown
    >;
    expect(sentMsg["type"]).toBe("bridge:tool-call");
    expect(sentMsg["toolName"]).toBe("list_files");
    expect(sentMsg["params"]).toEqual({ directory: "src" });

    // Resolve to avoid hanging
    const resultMsg = JSON.stringify({
      type: "bridge:tool-result",
      callId: sentMsg["callId"],
      result: [],
    });
    room.emit("dataReceived", new TextEncoder().encode(resultMsg));
    await callPromise;
  });
});
