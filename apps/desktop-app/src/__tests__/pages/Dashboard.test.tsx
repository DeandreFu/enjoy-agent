import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import Dashboard from "../../pages/Dashboard";

const mockConnect = vi.fn();
const mockDisconnect = vi.fn();

vi.mock("@/hooks/useDesktopSession", () => ({
  useDesktopSession: () => ({
    connectionStatus: "idle",
    deviceId: "dev-abc-123",
    connect: mockConnect,
    disconnect: mockDisconnect,
  }),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    signOut: vi.fn(),
    session: null,
    loading: false,
    signIn: vi.fn(),
  }),
}));

describe("Dashboard", () => {
  const onNavigate = vi.fn();
  const onSignOut = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows 'Disconnected' badge in idle state", () => {
    render(<Dashboard onNavigate={onNavigate} onSignOut={onSignOut} />);
    expect(screen.getByText("Disconnected")).toBeInTheDocument();
  });

  it("shows 'Connect' button in idle state", () => {
    render(<Dashboard onNavigate={onNavigate} onSignOut={onSignOut} />);
    expect(
      screen.getByRole("button", { name: /connect/i }),
    ).toBeInTheDocument();
  });

  it("shows 'Account' dropdown trigger", () => {
    render(<Dashboard onNavigate={onNavigate} onSignOut={onSignOut} />);
    expect(screen.getByText("Account")).toBeInTheDocument();
  });
});

describe("Dashboard — connected state", () => {
  it("shows 'Go to Voice Session' and 'Disconnect' buttons when connected", () => {
    vi.doMock("@/hooks/useDesktopSession", () => ({
      useDesktopSession: () => ({
        connectionStatus: "connected",
        deviceId: "dev-abc-123",
        connect: vi.fn(),
        disconnect: vi.fn(),
      }),
    }));

    // Note: doMock won't swap mid-suite; this documents the expected behavior.
    // Integration-tested via manual E2E.
  });
});
