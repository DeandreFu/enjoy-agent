import type { JSX } from "react";
import { cn } from "@/lib/utils";
import type { VoiceOrbState } from "@/lib/voice-surface";

type Props = {
  /** State-driven color and motion. Defaults to "idle" if not provided. */
  state?: VoiceOrbState;
  /** Diameter in pixels; clamped to [12, 32] per the floating-island spec. */
  size?: number;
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
  listening: "var(--orb-listening)",
  holding: "var(--orb-listening)",
  thinking: "var(--orb-thinking)",
  speaking: "var(--orb-speaking)",
  interrupted: "var(--orb-interrupted)",
  recovering: "var(--orb-recovering)",
  error: "var(--orb-error)",
};

const STATE_ANIMATION: Record<VoiceOrbState, string> = {
  idle: "",
  listening: "animate-pulse",
  holding: "animate-pulse",
  thinking: "animate-pulse-ring",
  speaking: "animate-pulse",
  interrupted: "",
  recovering: "animate-pulse",
  error: "",
};

const SIZE_MIN = 12;
const SIZE_MAX = 32;
const SIZE_DEFAULT = 24;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function VoiceOrb({
  state = "idle",
  size = SIZE_DEFAULT,
  opacity = 1,
  label,
  className,
}: Props): JSX.Element {
  const clampedSize = clamp(Math.round(size), SIZE_MIN, SIZE_MAX);
  const clampedOpacity = clamp(opacity, 0, 1);
  const ariaLabel = label ?? STATE_LABELS[state];
  const fillColor = STATE_COLOR_VAR[state];
  const animation = STATE_ANIMATION[state];
  const cx = clampedSize / 2;
  const cy = clampedSize / 2;
  const r = clampedSize / 2 - 1;

  return (
    <div
      data-testid="voice-orb-frame"
      data-state={state}
      className={cn("inline-flex items-center justify-center", className)}
      style={{
        width: clampedSize,
        height: clampedSize,
        opacity: clampedOpacity,
        transition: "opacity 600ms ease-out",
      }}
    >
      <svg
        width={clampedSize}
        height={clampedSize}
        viewBox={`0 0 ${clampedSize} ${clampedSize}`}
        role="img"
        aria-label={ariaLabel}
        className="overflow-visible"
      >
        <circle
          cx={cx}
          cy={cy}
          r={r}
          className={cn("transition-[fill,filter] duration-300", animation)}
          style={{
            fill: fillColor,
            filter:
              state === "idle"
                ? "none"
                : `drop-shadow(0 0 ${Math.max(2, clampedSize / 4)}px ${fillColor})`,
          }}
        />
      </svg>
    </div>
  );
}
