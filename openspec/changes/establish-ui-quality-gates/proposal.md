## Why

The project can now build UI quickly with AI assistance, but commercial polish requires repeatable quality gates that catch layout regressions, inaccessible controls, broken states, and visual drift before merge. Establishing these gates turns UI quality from subjective review into a predictable engineering workflow.

## What Changes

- Add a UI state matrix for desktop voice surfaces and reusable fixture-driven tests.
- Add automated checks for accessibility labels, no overlapping text, stable dimensions, and responsive layouts.
- Extend Playwright coverage with screenshot and interaction checks for key desktop states.
- Wire quality gates into CI so desktop UI changes must pass lint, unit, E2E, and visual checks.
- Document the review process and acceptable baseline update workflow.

## Capabilities

### New Capabilities

- `ui-quality-gates`: Automated UI quality rules, fixtures, screenshot checks, and review workflow for desktop UI.

### Modified Capabilities

- `ci-cd-pipeline`: Desktop CI must run UI quality gates for relevant app changes.
- `e2e-playwright-testing`: E2E coverage must include visual and responsive checks for core voice states.

## Impact

- `apps/desktop-app/src/__tests__/`: fixture-driven component and state coverage.
- `apps/desktop-app/src/e2e/`: Playwright screenshot and responsive checks.
- `.github/workflows/desktop-ci.yml`: additional quality gate steps.
- `blogs/how-to-design-voice-agent/ai-coded-ui-quality-system.md`: process reference may be linked from README or instructions.
