import { describe, expect, it, vi } from "vitest";
import { handleAgentControlData } from "../agent.js";

function encodeMessage(payload: unknown): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(payload));
}

describe("handleAgentControlData", () => {
  it("forces the active voice session to interrupt on desktop user interrupt", () => {
    const interruptAwait = Promise.resolve();
    const interrupt = vi.fn(() => ({ await: interruptAwait }));

    const handled = handleAgentControlData({
      data: encodeMessage({ type: "voice:user-interrupt" }),
      session: { interrupt },
      bridgeProcessor: null,
      disconnectRoom: vi.fn(),
    });

    expect(handled).toBe(true);
    expect(interrupt).toHaveBeenCalledWith({ force: true });
  });

  it("disposes bridge sessions on bridge hangup", () => {
    const dispose = vi.fn();
    const disconnectRoom = vi.fn();

    const handled = handleAgentControlData({
      data: encodeMessage({ type: "bridge:hangup" }),
      session: { interrupt: vi.fn() },
      bridgeProcessor: { dispose },
      disconnectRoom,
    });

    expect(handled).toBe(true);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(disconnectRoom).toHaveBeenCalledTimes(1);
  });

  it("ignores malformed or unrelated data messages", () => {
    const interrupt = vi.fn();

    expect(
      handleAgentControlData({
        data: new TextEncoder().encode("not json"),
        session: { interrupt },
        bridgeProcessor: null,
        disconnectRoom: vi.fn(),
      }),
    ).toBe(false);

    expect(
      handleAgentControlData({
        data: encodeMessage({ type: "voice:transcript" }),
        session: { interrupt },
        bridgeProcessor: null,
        disconnectRoom: vi.fn(),
      }),
    ).toBe(false);
    expect(interrupt).not.toHaveBeenCalled();
  });
});
