## MODIFIED Requirements

### Requirement: Visual and responsive E2E coverage

The Playwright E2E suite SHALL cover critical desktop voice states across at least one desktop viewport and one narrow viewport.

#### Scenario: Voice surface screenshot test runs

- **WHEN** Playwright renders a critical voice state fixture
- **THEN** it captures and compares a screenshot for the configured viewport

#### Scenario: Narrow viewport test runs

- **WHEN** Playwright renders the voice surface in the minimum supported narrow viewport
- **THEN** primary controls remain visible and no text overlaps adjacent UI
