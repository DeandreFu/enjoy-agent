## Context

VoiceSession currently renders a functional event stream. The next iteration should behave like a desktop command center: it must be scan-friendly, stable during realtime updates, and explicit about risky or uncertain states.

## Goals / Non-Goals

**Goals:**

- Create a work-focused voice session layout for repeated daily use.
- Keep all UI inside the Electron renderer and all native actions behind `window.electronAPI`.
- Use shadcn components before custom UI.
- Preserve local conversation persistence and existing voice events.

**Non-Goals:**

- Replacing LiveKit voice transport.
- Introducing a marketing landing page.
- Building mobile UI parity in this change.

## Decisions

### D1: Three-zone desktop work surface

**Decision:** Use a central conversation timeline, a left or top live voice control zone, and a right-side activity/context panel.

**Rationale:** Voice work needs quick scanning of what was heard, what the agent is doing, and what tools ran. Separating these concerns prevents the timeline from becoming a mixed log dump.

**Alternative considered:** Single-column chat layout. Rejected because tool activity and confirmations compete with conversation messages.

### D2: shadcn primitives for controls and surfaces

**Decision:** Compose with shadcn `Button`, `Badge`, `Card`, `Dialog`, `Sheet`, `ScrollArea`, `Separator`, and `Tooltip`; reserve custom code for `VoiceOrb` and voice-specific visualizations.

**Rationale:** The project already standardized on shadcn for desktop UI, and accessible primitives reduce interaction bugs.

**Alternative considered:** Hand-rolled controls for visual freedom. Rejected because it would duplicate accessibility and focus-management work.

### D3: Stable dimensions for realtime regions

**Decision:** Give the orb, toolbar, timeline rows, and activity panel responsive constraints so live updates do not resize core layout.

**Rationale:** Voice events arrive continuously; layout jumps reduce trust and make tool confirmations harder to review.

**Alternative considered:** Content-sized panels. Rejected because transcript and metric length would shift controls during use.

### D4: Confirmation and recovery remain UI-first

**Decision:** Risk confirmations and recoverable failures are presented as explicit UI states, with voice narration as a supplement.

**Rationale:** STT can be wrong, so approval and correction must be visible and clickable. Native actions remain behind Electron contextBridge IPC.

**Alternative considered:** Voice-only approvals. Rejected because commercial workflows need auditable, unambiguous confirmation.

## Risks / Trade-offs

| Risk                                   | Mitigation                                                         |
| -------------------------------------- | ------------------------------------------------------------------ |
| Dense UI can feel busy                 | Use clear hierarchy, compact panels, and restrained color accents. |
| Realtime events can cause layout shift | Add stable dimensions and regression tests for long labels.        |
| Accessibility regressions              | Use shadcn primitives and assert labels in unit tests.             |

## Migration Plan

1. Add state mapping utilities and tests for voice surface presentation.
2. Refactor VoiceSession layout while keeping existing event data shape.
3. Upgrade VoiceOrb to multi-state rendering.
4. Add confirmation and recovery panels.
5. Add responsive E2E and screenshot checks.

**Rollback:** Keep the existing event parsing and persistence untouched so the previous VoiceSession layout can be restored by reverting renderer-only components.

## Open Questions

- Should the activity panel default to tool history, transcript details, or runtime metrics?
- Which keyboard shortcuts are needed for push-to-talk and quick mute?
