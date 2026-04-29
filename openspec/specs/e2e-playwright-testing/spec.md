# e2e-playwright-testing Specification

## Purpose

TBD - created by archiving change desktop-dev-environment. Update Purpose after archive.

## Requirements

### Requirement: Playwright configured for Electron E2E testing

The project SHALL include `playwright.config.ts` in `apps/desktop-app/` using the `@playwright/test` Electron integration. Tests live in `src/e2e/`.

#### Scenario: App window launches in E2E test

- **WHEN** `pnpm test:e2e` is run
- **THEN** Playwright launches the Electron app via `electronApplication = await electron.launch(...)`, a `BrowserWindow` appears, and the test can interact with the renderer

#### Scenario: E2E test asserts page title

- **WHEN** the app launches and `src/e2e/smoke.spec.ts` runs
- **THEN** the test verifies the window title contains "VoiceAgent"

### Requirement: E2E tests run in CI headless

The CI workflow SHALL run E2E tests without a display server by configuring `xvfb-run` or using Playwright's built-in headless support for Electron.

#### Scenario: E2E passes on Ubuntu CI runner

- **WHEN** the GitHub Actions job runs on `ubuntu-latest`
- **THEN** `pnpm test:e2e` completes without "no display" errors
