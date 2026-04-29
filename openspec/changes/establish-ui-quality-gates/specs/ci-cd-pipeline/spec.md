## MODIFIED Requirements

### Requirement: Desktop UI quality gate in CI

The CI pipeline SHALL run deterministic desktop UI quality gates for changes that affect `apps/desktop-app/**`.

#### Scenario: Desktop pull request is opened

- **WHEN** a pull request changes desktop renderer files
- **THEN** CI runs lint, unit tests, E2E smoke, and configured UI quality checks
- **AND** the pull request cannot pass CI if any required gate fails

#### Scenario: Screenshot diff is produced

- **WHEN** a screenshot comparison fails
- **THEN** CI uploads the actual, expected, and diff images as artifacts
