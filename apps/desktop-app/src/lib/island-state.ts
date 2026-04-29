import type {
  VoiceSurfacePresentation,
  VoiceSurfaceState,
} from "./voice-surface";

export type IslandPhase = "collapsed" | "expanded" | "expanded-sticky";

export type IslandIntent = "click" | "dismiss" | "interrupt" | "pointer-enter";

export type IslandState = {
  phase: IslandPhase;
  opacity: number;
  autoCollapseAt: number | null;
};

export type ComputeIslandStateInput = {
  presentation: VoiceSurfacePresentation;
  lastIntent: IslandIntent | null;
  lastIntentAt: number | null;
  /** Milliseconds the surface has been idle (surfaceState === "idle"). */
  idleSinceMs: number;
  /** Logical clock used for auto-collapse decisions. */
  now: number;
};

const AUTO_COLLAPSE_GRACE_MS = 5_000;
const IDLE_FADE_THRESHOLD_MS = 5_000;
const FADED_OPACITY = 0.3;
const FULL_OPACITY = 1;

const ACTIVE_SURFACE_STATES: ReadonlySet<VoiceSurfaceState> =
  new Set<VoiceSurfaceState>([
    "connecting",
    "listening",
    "holding",
    "thinking",
    "speaking",
    "interrupted",
  ]);

const STICKY_SURFACE_STATES: ReadonlySet<VoiceSurfaceState> =
  new Set<VoiceSurfaceState>(["clarifying", "recovering", "error"]);

function isStickyEligible(presentation: VoiceSurfacePresentation): boolean {
  return (
    STICKY_SURFACE_STATES.has(presentation.surfaceState) ||
    presentation.actions.hasToolConfirmation
  );
}

export function computeIslandState({
  presentation,
  lastIntent,
  lastIntentAt,
  idleSinceMs,
  now,
}: ComputeIslandStateInput): IslandState {
  // 1) User dismiss always wins, even over sticky surfaces.
  if (lastIntent === "dismiss") {
    return { phase: "collapsed", opacity: FULL_OPACITY, autoCollapseAt: null };
  }

  // 2) Sticky surfaces (clarifying / recovering / error / tool confirmation)
  //    keep the panel up until the user acknowledges.
  if (isStickyEligible(presentation)) {
    return {
      phase: "expanded-sticky",
      opacity: FULL_OPACITY,
      autoCollapseAt: null,
    };
  }

  // 3) Active voice states force expanded.
  if (ACTIVE_SURFACE_STATES.has(presentation.surfaceState)) {
    return { phase: "expanded", opacity: FULL_OPACITY, autoCollapseAt: null };
  }

  // 4) Recent click/interrupt intent keeps panel open for a grace window.
  if (
    (lastIntent === "click" || lastIntent === "interrupt") &&
    lastIntentAt !== null
  ) {
    const expiresAt = lastIntentAt + AUTO_COLLAPSE_GRACE_MS;
    if (now < expiresAt) {
      return {
        phase: "expanded",
        opacity: FULL_OPACITY,
        autoCollapseAt: expiresAt,
      };
    }
  }

  // 5) Otherwise we're collapsed; opacity fades after 5s idle.
  const fadedByIdle =
    presentation.surfaceState === "idle" &&
    idleSinceMs >= IDLE_FADE_THRESHOLD_MS &&
    lastIntent !== "pointer-enter";

  return {
    phase: "collapsed",
    opacity: fadedByIdle ? FADED_OPACITY : FULL_OPACITY,
    autoCollapseAt: null,
  };
}
