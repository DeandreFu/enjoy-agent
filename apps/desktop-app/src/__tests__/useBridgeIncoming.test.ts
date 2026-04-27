import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useBridgeIncoming } from "../hooks/useBridgeIncoming";
import { mockElectronAPI } from "./setup";

describe("useBridgeIncoming", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts with no incoming call", () => {
    const { result } = renderHook(() => useBridgeIncoming());
    expect(result.current.incomingCall).toBeNull();
  });

  it("sets incomingCall when a call-request event fires", () => {
    let capturedCallback: ((payload: unknown) => void) | undefined;

    mockElectronAPI.onBridgeIncoming.mockImplementation(
      (cb: (payload: unknown) => void) => {
        capturedCallback = cb;
      },
    );

    const { result } = renderHook(() => useBridgeIncoming());

    act(() => {
      capturedCallback?.({
        type: "call-request",
        sessionId: "session-123",
        fromUserId: "user-456",
      });
    });

    expect(result.current.incomingCall).toEqual({
      sessionId: "session-123",
      fromUserId: "user-456",
    });
  });

  it("clears incomingCall on accept", async () => {
    let capturedCallback: ((payload: unknown) => void) | undefined;

    mockElectronAPI.onBridgeIncoming.mockImplementation(
      (cb: (payload: unknown) => void) => {
        capturedCallback = cb;
      },
    );

    const { result } = renderHook(() => useBridgeIncoming());

    act(() => {
      capturedCallback?.({
        type: "call-request",
        sessionId: "session-123",
        fromUserId: "user-456",
      });
    });

    await act(async () => {
      await result.current.accept();
    });

    expect(mockElectronAPI.acceptBridge).toHaveBeenCalledWith("session-123");
    expect(result.current.incomingCall).toBeNull();
  });

  it("clears incomingCall on reject", async () => {
    let capturedCallback: ((payload: unknown) => void) | undefined;

    mockElectronAPI.onBridgeIncoming.mockImplementation(
      (cb: (payload: unknown) => void) => {
        capturedCallback = cb;
      },
    );

    const { result } = renderHook(() => useBridgeIncoming());

    act(() => {
      capturedCallback?.({
        type: "call-request",
        sessionId: "session-123",
        fromUserId: "user-456",
      });
    });

    await act(async () => {
      await result.current.reject();
    });

    expect(mockElectronAPI.rejectBridge).toHaveBeenCalledWith("session-123");
    expect(result.current.incomingCall).toBeNull();
  });

  it("clears incomingCall when a rejected event fires", () => {
    let capturedCallback: ((payload: unknown) => void) | undefined;

    mockElectronAPI.onBridgeIncoming.mockImplementation(
      (cb: (payload: unknown) => void) => {
        capturedCallback = cb;
      },
    );

    const { result } = renderHook(() => useBridgeIncoming());

    act(() => {
      capturedCallback?.({
        type: "call-request",
        sessionId: "s1",
        fromUserId: "u1",
      });
    });
    act(() => {
      capturedCallback?.({
        type: "rejected",
        sessionId: "s1",
        fromUserId: "u1",
      });
    });

    expect(result.current.incomingCall).toBeNull();
  });
});
