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

  it("renders a CSS-driven orb without SVG chrome", () => {
    render(<VoiceOrb />);
    const frame = screen.getByTestId("voice-orb-frame");
    expect(frame).toHaveClass("voice-orb");
    expect(frame.querySelector("svg")).toBeNull();
  });

  it("applies the requested opacity", () => {
    render(<VoiceOrb state="idle" opacity={0.3} />);
    const frame = screen.getByTestId("voice-orb-frame");
    expect(frame).toHaveAttribute("data-faded", "true");
  });

  it("uses the listening color token when state is listening", () => {
    render(<VoiceOrb state="listening" />);
    expect(screen.getByTestId("voice-orb-frame")).toHaveAttribute(
      "data-color-token",
      "var(--orb-listen)",
    );
  });

  it("uses the speaking color token when state is speaking", () => {
    render(<VoiceOrb state="speaking" />);
    expect(screen.getByTestId("voice-orb-frame")).toHaveAttribute(
      "data-color-token",
      "var(--orb-speak)",
    );
  });

  it("exposes listening through state data for CSS animation", () => {
    render(<VoiceOrb state="listening" />);
    expect(screen.getByTestId("voice-orb-frame")).toHaveAttribute(
      "data-state",
      "listening",
    );
  });

  it("does not fade when opacity is full", () => {
    render(<VoiceOrb state="idle" />);
    expect(screen.getByTestId("voice-orb-frame")).toHaveAttribute(
      "data-faded",
      "false",
    );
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
