import type { JSX } from "react";

type Props = {
  isActive: boolean;
  size?: number;
  label?: string;
};

export function VoiceOrb({
  isActive,
  size = 96,
  label,
}: Props): JSX.Element {
  const ariaLabel = label ?? (isActive ? "Voice active" : "Voice inactive");
  const cx = size / 2;
  const cy = size / 2;
  const innerR = size * 0.33;
  const outerR = size * 0.46;
  const gradientId = "voiceorb-gradient";

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={ariaLabel}
      style={{ overflow: "visible" }}
    >
      <defs>
        <radialGradient id={gradientId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#7c3aed" />
        </radialGradient>
      </defs>

      {/* Outer pulsing ring — only visible when active */}
      {isActive && (
        <circle
          cx={cx}
          cy={cy}
          r={outerR}
          className="fill-indigo-500/30 animate-ping"
        />
      )}

      {/* Inner orb */}
      <circle
        cx={cx}
        cy={cy}
        r={innerR}
        fill={isActive ? `url(#${gradientId})` : undefined}
        className={isActive ? undefined : "fill-zinc-600 stroke-zinc-500"}
        strokeWidth={isActive ? 0 : 1.5}
      />
    </svg>
  );
}
