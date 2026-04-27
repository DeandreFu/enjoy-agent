import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import IncomingCall from "../../pages/IncomingCall";
import type { IncomingCall as IncomingCallData } from "../../hooks/useBridgeIncoming";

const mockPayload: IncomingCallData = {
  sessionId: "sess-001",
  fromUserId: "alice@example.com",
};

describe("IncomingCall", () => {
  it("renders heading and caller name", () => {
    render(
      <IncomingCall
        payload={mockPayload}
        onAccept={vi.fn()}
        onReject={vi.fn()}
      />,
    );
    expect(screen.getByText("Incoming Bridge Call")).toBeInTheDocument();
    expect(screen.getByText("alice@example.com")).toBeInTheDocument();
  });

  it("renders 'AL' initials from fromUserId", () => {
    render(
      <IncomingCall
        payload={mockPayload}
        onAccept={vi.fn()}
        onReject={vi.fn()}
      />,
    );
    expect(screen.getByText("AL")).toBeInTheDocument();
  });

  it("calls onAccept after accepting", async () => {
    const onAccept = vi.fn();
    render(
      <IncomingCall
        payload={mockPayload}
        onAccept={onAccept}
        onReject={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /accept/i }));
    await waitFor(() => expect(onAccept).toHaveBeenCalled());
  });

  it("calls onReject after rejecting", async () => {
    const onReject = vi.fn();
    render(
      <IncomingCall
        payload={mockPayload}
        onAccept={vi.fn()}
        onReject={onReject}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /reject/i }));
    await waitFor(() => expect(onReject).toHaveBeenCalled());
  });

  it("shows '??' initials when fromUserId is null/undefined", () => {
    const nullPayload: IncomingCallData = {
      sessionId: "sess-002",
      fromUserId: undefined as unknown as string,
    };
    render(
      <IncomingCall
        payload={nullPayload}
        onAccept={vi.fn()}
        onReject={vi.fn()}
      />,
    );
    expect(screen.getByText("??")).toBeInTheDocument();
  });
});
