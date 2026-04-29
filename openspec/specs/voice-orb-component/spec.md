# voice-orb-component Specification

## Purpose

TBD - created by archiving change desktop-voice-ui. Update Purpose after archive.

## Requirements

### Requirement: VoiceOrb renders as animated SVG ring

`src/components/VoiceOrb.tsx` SHALL export a `VoiceOrb` component accepting `{ isActive: boolean; size?: number }` props. It renders a centered SVG circle with an outer ring that pulses (scale + opacity) when `isActive` is `true`.

#### Scenario: Active orb shows pulsing animation

- **WHEN** `isActive={true}`
- **THEN** the outer ring SVG element has the CSS class `animate-ping` (or equivalent Tailwind keyframe animation) and the inner circle glows with an indigo radial gradient

#### Scenario: Inactive orb is static

- **WHEN** `isActive={false}`
- **THEN** no animation classes are applied; the orb renders in a muted gray state

#### Scenario: Custom size prop scales the orb

- **WHEN** `size={120}` is passed
- **THEN** the SVG `width` and `height` are set to `120` and all internal radii scale proportionally

### Requirement: VoiceOrb uses only Tailwind + SVG (no external animation library)

The component SHALL NOT import any third-party animation library (Framer Motion, GSAP, etc.). All animation is achieved via Tailwind `animate-*` classes and CSS custom properties.

#### Scenario: Bundle remains free of animation libraries

- **WHEN** the renderer bundle is built
- **THEN** no animation library (framer-motion, gsap, react-spring) appears in the dependency graph

### Requirement: VoiceOrb is accessible

The SVG element SHALL include `role="img"` and `aria-label` attribute indicating the current state.

#### Scenario: Screen reader receives state description

- **WHEN** `isActive={true}`
- **THEN** `aria-label="AI agent is listening"` is set on the SVG

#### Scenario: Screen reader receives inactive state

- **WHEN** `isActive={false}`
- **THEN** `aria-label="AI agent is idle"` is set on the SVG
