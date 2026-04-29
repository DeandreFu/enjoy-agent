# vitest-unit-testing Specification

## Purpose

TBD - created by archiving change desktop-dev-environment. Update Purpose after archive.

## Requirements

### Requirement: Vitest configured for renderer unit tests

The project SHALL include a `vitest.config.ts` in `apps/desktop-app/` with `jsdom` environment and path aliases matching `vite.config.ts` (`@/` → `src/`).

#### Scenario: Tests discovered in src/**tests**/

- **WHEN** a file matching `src/__tests__/**/*.test.{ts,tsx}` exists
- **THEN** `pnpm test:unit` discovers and runs it

#### Scenario: Electron module mocked

- **WHEN** a test file uses `vi.mock('electron', ...)`
- **THEN** the mock resolves without error and IPC calls can be asserted

### Requirement: Test coverage reporting

The runner SHALL generate a V8 coverage report when the `--coverage` flag is passed. Coverage output goes to `coverage/` and is gitignored.

#### Scenario: Coverage report generated

- **WHEN** `pnpm test:unit --coverage` is run
- **THEN** a `coverage/index.html` report is generated showing line and branch coverage

### Requirement: Initial test scaffolds for existing modules

Every exported function or React component that already exists SHALL have at least one test file created as a baseline.

#### Scenario: Existing hook tested

- **WHEN** `src/__tests__/hooks/useBridgeIncoming.test.ts` exists
- **THEN** it contains at least one `it(...)` assertion covering the hook's public API
