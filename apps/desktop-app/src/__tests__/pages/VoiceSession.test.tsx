import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { VoiceSession } from "../../pages/VoiceSession";

vi.mock("@/hooks/useDesktopSession", () => ({
  useDesktopSession: () => ({
    connectionStatus: "connected",
    deviceId: "dev-xyz",
    connect: vi.fn(),
    disconnect: vi.fn(),
  }),
}));

describe("VoiceSession", () => {
  it("passes isActive=true to VoiceOrb when connected", () => {
    render(
      <VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />,
    );
    // VoiceOrb renders with aria-label "Listening for voice calls" when active
    expect(
      screen.getByRole("img", { name: "Listening for voice calls" }),
    ).toBeInTheDocument();
  });

  it("shows Disconnect button", () => {
    render(
      <VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />,
    );
    expect(
      screen.getByRole("button", { name: /disconnect/i }),
    ).toBeInTheDocument();
  });

  it("shows skeleton when no tool entries", () => {
    render(
      <VoiceSession onDisconnect={vi.fn()} onSignOut={vi.fn()} />,
    );
    expect(screen.getByText("Waiting for tool activity…")).toBeInTheDocument();
  });
});
