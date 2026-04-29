import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { VoiceOrb } from "@/components/VoiceOrb";

describe("VoiceOrb", () => {
  it.each([
    ["idle", "Voice agent is idle"],
    ["listening", "Voice agent is listening"],
    ["holding", "Voice agent is holding"],
    ["thinking", "Voice agent is thinking"],
    ["speaking", "Voice agent is speaking"],
    ["interrupted", "Voice agent was interrupted"],
    ["recovering", "Voice agent is recovering"],
    ["error", "Voice agent encountered an error"],
  ] as const)(
    "renders %s state with the correct aria-label",
    (state, label) => {
      render(<VoiceOrb state={state} />);
      expect(screen.getByRole("img", { name: label })).toBeInTheDocument();
    },
  );

  it("defaults to a 24px dot with full opacity", () => {
    render(<VoiceOrb />);
    const frame = screen.getByTestId("voice-orb-frame");
    expect(frame).toHaveStyle({ width: "24px", height: "24px", opacity: "1" });
  });

  it("clamps oversized values to 32px", () => {
    render(<VoiceOrb state="idle" size={128} />);
    const frame = screen.getByTestId("voice-orb-frame");
    expect(frame).toHaveStyle({ width: "32px", height: "32px" });
  });

  it("clamps undersized values to 12px", () => {
    render(<VoiceOrb state="idle" size={4} />);
    const frame = screen.getByTestId("voice-orb-frame");
    expect(frame).toHaveStyle({ width: "12px", height: "12px" });
  });

  it("applies the requested opacity", () => {
    render(<VoiceOrb state="idle" opacity={0.3} />);
    const frame = screen.getByTestId("voice-orb-frame");
    expect(frame).toHaveStyle({ opacity: "0.3" });
  });

  it("uses the listening color token when state is listening", () => {
    const { container } = render(<VoiceOrb state="listening" />);
    const circle = container.querySelector("circle");
    expect(circle).not.toBeNull();
    expect(circle?.getAttribute("style") ?? "").toContain(
      "var(--orb-listening)",
    );
  });

  it("uses the speaking color token when state is speaking", () => {
    const { container } = render(<VoiceOrb state="speaking" />);
    const circle = container.querySelector("circle");
    expect(circle?.getAttribute("style") ?? "").toContain(
      "var(--orb-speaking)",
    );
  });

  it("animates listening with animate-pulse", () => {
    const { container } = render(<VoiceOrb state="listening" />);
    const circle = container.querySelector("circle");
    expect(circle).toHaveClass("animate-pulse");
  });

  it("does not animate idle state", () => {
    const { container } = render(<VoiceOrb state="idle" />);
    const circle = container.querySelector("circle");
    expect(circle).not.toHaveClass("animate-pulse");
    expect(circle).not.toHaveClass("animate-pulse-ring");
  });

  it("accepts a custom aria-label override", () => {
    render(<VoiceOrb state="idle" label="Custom dot label" />);
    expect(
      screen.getByRole("img", { name: "Custom dot label" }),
    ).toBeInTheDocument();
  });

  it("exposes the state via data-state for E2E hooks", () => {
    render(<VoiceOrb state="speaking" />);
    expect(screen.getByTestId("voice-orb-frame")).toHaveAttribute(
      "data-state",
      "speaking",
    );
  });
});
