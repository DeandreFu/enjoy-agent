import type { JSX } from "react";
import { cn } from "@/lib/utils";
import type { VoiceOrbState } from "@/lib/voice-surface";

type Props = {
  isActive?: boolean;
  state?: VoiceOrbState;
  size?: number;
  label?: string;
};

const STATE_LABELS: Record<VoiceOrbState, string> = {
  idle: "Ready",
  listening: "Listening",
  holding: "Holding",
  thinking: "Thinking",
  speaking: "Speaking",
  interrupted: "Interrupted",
  recovering: "Recovering",
  error: "Error",
};

const STATE_CLASSES: Record<VoiceOrbState, string> = {
  idle: "fill-zinc-500 stroke-zinc-400",
  listening: "fill-cyan-500",
  holding: "fill-violet-500",
  thinking: "fill-indigo-500",
  speaking: "fill-emerald-500",
  interrupted: "fill-amber-500",
  recovering: "fill-orange-500",
  error: "fill-destructive",
};

const PULSE_CLASSES: Record<VoiceOrbState, string> = {
  idle: "fill-zinc-400/20",
  listening: "fill-cyan-500/30 animate-ping",
  holding: "fill-violet-500/25",
  thinking: "fill-indigo-500/25 animate-pulse",
  speaking: "fill-emerald-500/30 animate-ping",
  interrupted: "fill-amber-500/30",
  recovering: "fill-orange-500/25 animate-pulse",
  error: "fill-destructive/25",
};

export function VoiceOrb({
  isActive = false,
  state,
  size = 96,
  label,
}: Props): JSX.Element {
  const resolvedState = state ?? (isActive ? "listening" : "idle");
  const visibleLabel =
    label ?? (state ? STATE_LABELS[resolvedState] : isActive ? "Voice active" : "Voice inactive");
  const ariaLabel = visibleLabel;
  const cx = size / 2;
  const cy = size / 2;
  const innerR = size * 0.33;
  const outerR = size * 0.46;
  const shouldPulse = resolvedState !== "idle" || isActive;

  return (
    <div className="inline-flex w-32 flex-col items-center gap-2 text-center">
      <div
        data-testid="voice-orb-frame"
        className="grid size-28 shrink-0 place-items-center rounded-full"
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={ariaLabel}
          className="overflow-visible"
        >
          {shouldPulse && (
            <circle cx={cx} cy={cy} r={outerR} className={PULSE_CLASSES[resolvedState]} />
          )}

          <circle
            cx={cx}
            cy={cy}
            r={innerR}
            className={cn(STATE_CLASSES[resolvedState], "transition-colors duration-200")}
            strokeWidth={resolvedState === "idle" ? 1.5 : 0}
          />
        </svg>
      </div>
      <span className="w-full truncate text-xs font-medium text-foreground" title={visibleLabel}>
        {visibleLabel}
      </span>
    </div>
  );
}
