## MODIFIED Requirements

### Requirement: VoiceOrb renders as a state-driven dot

`src/components/VoiceOrb.tsx` SHALL export a `VoiceOrb` component accepting `{ state: VoiceOrbState; size?: number; opacity?: number }` props. It renders a single circular SVG element whose fill color is bound to a `--orb-{state}` CSS custom property and whose intrinsic size SHALL default to 40px and SHALL accept any value in the range 20–48px.

#### Scenario: State drives color

- **WHEN** `state="listening"`
- **THEN** the rendered SVG circle's fill is `var(--orb-listening)`

#### Scenario: State drives motion

- **WHEN** `state` is `listening`, `thinking`, or `speaking`
- **THEN** the orb element animates with a state-appropriate Tailwind keyframe class (`animate-pulse` for `listening`, a slow shimmer for `thinking`, a wave-like pulse for `speaking`); other states render statically

#### Scenario: Size prop respects 20–48px envelope

- **WHEN** a `size` value outside `[12, 32]` is passed
- **THEN** the component clamps to the nearest bound and the SVG `width` and `height` reflect the clamped value

#### Scenario: Idle-fade via opacity prop

- **WHEN** `opacity={0.3}` is passed
- **THEN** the orb's outer wrapper applies the corresponding inline opacity and transitions changes over 600ms

### Requirement: VoiceOrb is accessible

The SVG element SHALL include `role="img"` and an `aria-label` derived from the current `state` (e.g., "Voice agent is listening", "Voice agent is idle", "Voice agent encountered an error").

#### Scenario: Screen reader receives state description

- **WHEN** `state="speaking"`
- **THEN** the SVG `aria-label` reads "Voice agent is speaking"

#### Scenario: Error state announces error

- **WHEN** `state="error"`
- **THEN** the SVG `aria-label` reads "Voice agent encountered an error"

### Requirement: VoiceOrb uses only Tailwind + SVG (no external animation library)

The component SHALL NOT import any third-party animation library (Framer Motion, GSAP, etc.). All animation is achieved via Tailwind `animate-*` classes, CSS custom properties, and inline opacity transitions.

#### Scenario: Bundle remains free of animation libraries

- **WHEN** the renderer bundle is built
- **THEN** no animation library (framer-motion, gsap, react-spring) appears in the dependency graph
