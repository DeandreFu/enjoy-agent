import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { VoiceOrb } from "../../components/VoiceOrb";

describe("VoiceOrb", () => {
  it("renders with aria-label 'Voice active' when isActive=true", () => {
    render(<VoiceOrb isActive={true} />);
    expect(
      screen.getByRole("img", { name: "Voice active" }),
    ).toBeInTheDocument();
  });

  it("renders with aria-label 'Voice inactive' when isActive=false", () => {
    render(<VoiceOrb isActive={false} />);
    expect(
      screen.getByRole("img", { name: "Voice inactive" }),
    ).toBeInTheDocument();
  });

  it("applies animate-ping class to outer ring when isActive=true", () => {
    const { container } = render(<VoiceOrb isActive={true} />);
    const circles = container.querySelectorAll("circle");
    // First circle is the outer ring when active
    expect(circles[0]).toHaveClass("animate-ping");
  });

  it("does NOT render outer ring (animate-ping) when isActive=false", () => {
    const { container } = render(<VoiceOrb isActive={false} />);
    const circles = container.querySelectorAll("circle");
    // Only inner circle when inactive
    expect(circles).toHaveLength(1);
    expect(circles[0]).not.toHaveClass("animate-ping");
  });

  it("accepts a custom aria-label via label prop", () => {
    render(<VoiceOrb isActive={false} label="Custom orb label" />);
    expect(
      screen.getByRole("img", { name: "Custom orb label" }),
    ).toBeInTheDocument();
  });

  it("scales with custom size prop", () => {
    const { container } = render(<VoiceOrb isActive={false} size={128} />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("width", "128");
    expect(svg).toHaveAttribute("height", "128");
  });

  it.each([
    ["idle", "Ready"],
    ["listening", "Listening"],
    ["holding", "Holding"],
    ["thinking", "Thinking"],
    ["speaking", "Speaking"],
    ["interrupted", "Interrupted"],
    ["recovering", "Recovering"],
    ["error", "Error"],
  ] as const)("renders the %s state with text", (state, text) => {
    render(<VoiceOrb state={state} />);

    expect(screen.getByRole("img", { name: text })).toBeInTheDocument();
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("keeps a stable frame for long labels", () => {
    render(
      <VoiceOrb
        state="recovering"
        label="Recovering from a very long tool execution failure state"
      />,
    );

    expect(screen.getByTestId("voice-orb-frame")).toHaveClass("size-28");
    expect(screen.getByText(/Recovering from a very long/)).toHaveClass(
      "truncate",
    );
  });
});
