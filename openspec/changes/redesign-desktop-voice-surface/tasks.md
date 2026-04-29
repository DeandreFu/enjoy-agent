## 1. Presentation Model

- [ ] 1.1 Add tested presentation helpers that map voice events to surface states, labels, and action availability
- [ ] 1.2 Add fixture data for idle, listening, holding, thinking, speaking, interruption, clarification, tool, and failure states
- [ ] 1.3 Verify helpers with Vitest unit tests

## 2. Voice Surface Layout

- [ ] 2.1 Refactor `VoiceSession.tsx` into conversation, control, and activity regions
- [ ] 2.2 Compose common controls with shadcn `Button`, `Badge`, `Card`, `ScrollArea`, `Separator`, `Sheet`, and `Tooltip`
- [ ] 2.3 Add responsive constraints for desktop and narrow windows
- [ ] 2.4 Verify the layout with renderer unit tests

## 3. VoiceOrb Upgrade

- [ ] 3.1 Extend VoiceOrb props to support all voice interaction states
- [ ] 3.2 Add accessible labels and non-color state text
- [ ] 3.3 Add stable sizing for hover, active, loading, and error states
- [ ] 3.4 Verify VoiceOrb state rendering with component tests

## 4. Action Panels

- [ ] 4.1 Add transcript review and confidence detail panel
- [ ] 4.2 Add recoverable failure retry and dismiss controls
- [ ] 4.3 Add tool confirmation dialog integration for pending desktop tool calls
- [ ] 4.4 Verify clarification, failure, and confirmation flows with tests

## 5. Final Validation

- [ ] 5.1 Run `pnpm --filter @voiceagent/desktop lint && pnpm --filter @voiceagent/desktop test:unit`
- [ ] 5.2 Run `pnpm --filter @voiceagent/desktop test:e2e`
- [ ] 5.3 Capture desktop and narrow viewport screenshots for review
- [ ] 5.4 Commit all changes with `feat(desktop): redesign voice surface`
