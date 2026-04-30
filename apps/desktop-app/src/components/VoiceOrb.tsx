import type { JSX } from "react";
import { cn } from "@/lib/utils";
import type { VoiceOrbState } from "@/lib/voice-surface";
import "./VoiceOrb.css";

type Props = {
  /** State-driven color and motion. Defaults to "idle" if not provided. */
  state?: VoiceOrbState;
  /** Outer-wrapper opacity for idle-fade behavior; clamped to [0, 1]. */
  opacity?: number;
  /** Optional accessible label override. */
  label?: string;
  className?: string;
};

const STATE_LABELS: Record<VoiceOrbState, string> = {
  idle: "Voice agent is idle",
  listening: "Voice agent is listening",
  holding: "Voice agent is holding",
  thinking: "Voice agent is thinking",
  speaking: "Voice agent is speaking",
  interrupted: "Voice agent was interrupted",
  recovering: "Voice agent is recovering",
  error: "Voice agent encountered an error",
};

const STATE_COLOR_VAR: Record<VoiceOrbState, string> = {
  idle: "var(--orb-idle)",
  listening: "var(--orb-listen)",
  holding: "var(--orb-listen)",
  thinking: "var(--orb-think)",
  speaking: "var(--orb-speak)",
  interrupted: "var(--orb-interrupted)",
  recovering: "var(--orb-task)",
  error: "var(--orb-error)",
};

export function VoiceOrb({
  state = "idle",
  opacity = 1,
  label,
  className,
}: Props): JSX.Element {
  const ariaLabel = label ?? STATE_LABELS[state];
  const faded = opacity < 1;

  return (
    <div
      data-testid="voice-orb-frame"
      data-state={state}
      data-faded={faded ? "true" : "false"}
      data-color-token={STATE_COLOR_VAR[state]}
      role="img"
      aria-label={ariaLabel}
      className={cn("voice-orb", className)}
    />
  );
}
