## 1. Quality Model

- [ ] 1.1 Define the desktop UI state matrix for voice, dashboard, auth, and incoming call surfaces
- [ ] 1.2 Add fixture builders for critical voice states
- [ ] 1.3 Verify fixture builders with unit tests

## 2. Unit Quality Checks

- [ ] 2.1 Add assertions for accessible names on icon buttons and controls
- [ ] 2.2 Add tests for long transcript, long tool name, and long state label rendering
- [ ] 2.3 Add tests for stable dimensions on VoiceOrb, tool rows, and toolbar controls
- [ ] 2.4 Run `pnpm --filter @voiceagent/desktop test:unit`

## 3. Playwright Visual Checks

- [ ] 3.1 Add Playwright fixture route or test harness for deterministic voice states
- [ ] 3.2 Add screenshot baselines for desktop and narrow viewports
- [ ] 3.3 Upload screenshot diffs as CI artifacts when comparisons fail
- [ ] 3.4 Run `pnpm --filter @voiceagent/desktop test:e2e`

## 4. CI Integration

- [ ] 4.1 Add desktop UI quality scripts to `apps/desktop-app/package.json`
- [ ] 4.2 Update `.github/workflows/desktop-ci.yml` to run the deterministic quality gate
- [ ] 4.3 Document baseline review and update workflow
- [ ] 4.4 Validate workflow YAML with actionlint

## 5. Final Validation

- [ ] 5.1 Run `pnpm --filter @voiceagent/desktop lint && pnpm --filter @voiceagent/desktop test:unit && pnpm --filter @voiceagent/desktop test:e2e`
- [ ] 5.2 Run `pnpm dlx github-actionlint .github/workflows/desktop-ci.yml`
- [ ] 5.3 Commit all changes with `test(ui): establish quality gates`
