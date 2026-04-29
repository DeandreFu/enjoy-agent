## Context

The desktop app now has Vitest, Playwright, Tailwind, shadcn, and a design system. The missing piece is a repeatable gate that proves AI-generated UI remains usable across state combinations and viewport sizes.

## Goals / Non-Goals

**Goals:**

- Define a desktop UI state matrix and fixtures.
- Add unit-level assertions for accessibility and stable rendering.
- Add Playwright checks for desktop and narrow layouts.
- Integrate gates into CI without making local iteration painful.

**Non-Goals:**

- Pixel-perfect design approval for every minor style change.
- Replacing human product review.
- Adding a new hosted visual testing vendor in this change.

## Decisions

### D1: Fixture-first UI state matrix

**Decision:** Store voice UI state fixtures in test code and render components against every critical state.

**Rationale:** The voice surface has many state combinations. Fixtures make it cheap to reproduce bugs and prevent regressions.

**Alternative considered:** Only test live E2E flows. Rejected because realtime voice and model behavior are too variable for complete UI state coverage.

### D2: Playwright screenshots with reviewed baselines

**Decision:** Use Playwright screenshot assertions for a small set of stable, critical screens and states.

**Rationale:** Screenshots catch visual regressions that DOM assertions miss, while a small baseline set keeps maintenance reasonable.

**Alternative considered:** No visual tests. Rejected because layout overlap and spacing drift are central risks for AI-coded UI.

### D3: CI gates only for deterministic checks

**Decision:** CI runs lint, unit, E2E smoke, accessibility assertions, and deterministic screenshots. Non-deterministic manual review remains documented.

**Rationale:** Quality gates must be trusted and fast enough for routine development.

**Alternative considered:** Run full live service voice E2E in every CI job. Rejected because model and audio services introduce flakiness and external coordination.

## Risks / Trade-offs

| Risk                                 | Mitigation                                                               |
| ------------------------------------ | ------------------------------------------------------------------------ |
| Screenshot tests become noisy        | Limit baselines to stable states and freeze time/data in fixtures.       |
| CI becomes slow                      | Keep visual checks scoped to desktop app changes and critical viewports. |
| Developers update baselines casually | Document baseline update review requirements.                            |

## Migration Plan

1. Add UI fixtures and state matrix documentation in tests.
2. Add unit assertions for labels, overflow, and state rendering.
3. Add Playwright screenshot checks for key states.
4. Add CI steps for the quality gate.
5. Document baseline update workflow.

**Rollback:** Remove screenshot gate from CI while keeping unit accessibility tests if visual snapshots prove too noisy during early redesign work.

## Open Questions

- Should screenshots be committed directly or stored as CI artifacts until the surface stabilizes?
- Which exact viewport sizes define the minimum supported desktop window?
