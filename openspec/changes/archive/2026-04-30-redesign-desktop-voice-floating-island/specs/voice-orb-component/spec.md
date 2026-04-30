## ADDED Requirements

### Requirement: VoiceOrb renders as a state-driven dot

`src/components/VoiceOrb.tsx` SHALL export a `VoiceOrb` component accepting `{ state: VoiceOrbState; opacity?: number }` props. It renders a single CSS-driven circular element whose color, size, and motion are bound to semantic state attributes. The visual orb is centered in a 48px click target outside the component.

#### Scenario: State drives color

- **WHEN** `state="listening"`
- **THEN** the orb element uses the semantic token `var(--orb-listen)`

#### Scenario: State drives motion

- **WHEN** `state` is `listening`, `thinking`, or `speaking`
- **THEN** the orb element animates with CSS only: listening pulses, thinking spins via conic gradient, speaking breathes, and idle remains still

#### Scenario: State controls visual size

- **WHEN** the orb state changes
- **THEN** CSS applies the design-spec size for that state: idle 12px, listening 20px, thinking/error 16px, and speaking 16-32px equivalent motion

#### Scenario: Idle-fade via opacity prop

- **WHEN** `opacity={0.3}` is passed
- **THEN** the orb marks itself as faded via `data-faded="true"` and CSS applies the opacity transition

### Requirement: VoiceOrb uses only CSS (no external animation library)

The component SHALL NOT import any third-party animation library (Framer Motion, GSAP, etc.). All animation is achieved via a co-located CSS file and CSS custom properties; no SVG or Tailwind animation class is required for the orb itself.

#### Scenario: Bundle remains free of animation libraries

- **WHEN** the renderer bundle is built
- **THEN** no animation library (framer-motion, gsap, react-spring) appears in the dependency graph

## MODIFIED Requirements

### Requirement: VoiceOrb is accessible

The orb element SHALL include `role="img"` and an `aria-label` derived from the current `state` (e.g., "Voice agent is listening", "Voice agent is idle", "Voice agent encountered an error").

#### Scenario: Screen reader receives state description

- **WHEN** `state="speaking"`
- **THEN** the SVG `aria-label` reads "Voice agent is speaking"

#### Scenario: Error state announces error

- **WHEN** `state="error"`
- **THEN** the SVG `aria-label` reads "Voice agent encountered an error"

## REMOVED Requirements

### Requirement: VoiceOrb renders as animated SVG ring

**Reason**: The floating island uses a semantic state dot rather than a large SVG voice badge.

**Migration**: Use `VoiceOrb` with `state` and CSS-driven token styling.

### Requirement: VoiceOrb uses only Tailwind + SVG (no external animation library)

**Reason**: The orb no longer renders SVG chrome or Tailwind animation classes.

**Migration**: Use the co-located `VoiceOrb.css` state animations.
