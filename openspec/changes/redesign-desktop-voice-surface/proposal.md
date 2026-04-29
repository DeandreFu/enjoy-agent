## Why

The desktop voice session now exposes raw voice events, but it still needs a production-grade work surface that makes state, transcript confidence, tool actions, and recovery paths understandable at a glance. A focused redesign will make the Electron app feel commercially usable without waiting for a dedicated designer.

## What Changes

- Redesign the voice session into a persistent command surface with conversation timeline, live state, tool activity, and context panels.
- Upgrade the VoiceOrb from decorative status to an actionable state indicator for listening, holding, thinking, speaking, interrupted, and recovering.
- Add compact controls for mute, disconnect, transcript review, clarification, and tool confirmation.
- Use shadcn-ui primitives consistently and keep the design aligned with `design-system/MASTER.md`.
- Add responsive and visual checks for desktop and narrow viewport layouts.

## Capabilities

### New Capabilities

_(none)_

### Modified Capabilities

- `voice-session-ui`: The voice session UI becomes a dense desktop work surface using shadcn components and explicit state panels.
- `voice-orb-component`: The orb becomes a multi-state interaction indicator with accessible labels and stable sizing.
- `desktop-voice-session`: Runtime feedback expands to include visible transcript review, confirmations, and recovery actions.

## Impact

- `apps/desktop-app/src/pages/VoiceSession.tsx`: layout, state panels, controls, and event rendering.
- `apps/desktop-app/src/components/VoiceOrb.tsx`: state-driven visuals and accessibility labels.
- `apps/desktop-app/src/components/ui/`: reuse shadcn `Button`, `Badge`, `Card`, `Dialog`, `Sheet`, `ScrollArea`, `Separator`, and `Tooltip`.
- Desktop unit, E2E, and screenshot-oriented checks.
