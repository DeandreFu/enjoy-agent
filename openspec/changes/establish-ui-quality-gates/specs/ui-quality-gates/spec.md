## ADDED Requirements

### Requirement: UI state matrix coverage

The desktop app SHALL define fixture coverage for every critical voice UI state before a voice surface change is considered complete.

#### Scenario: New voice state is introduced

- **WHEN** a new voice interaction state is added
- **THEN** the UI state matrix includes a fixture for that state
- **AND** at least one unit test renders the affected component with that fixture

#### Scenario: Existing state is changed

- **WHEN** UI behavior changes for an existing voice state
- **THEN** the corresponding fixture and assertions are updated in the same change

### Requirement: Automated layout quality checks

The desktop app SHALL include automated checks for accessible labels, stable dimensions, and text overflow in critical UI components.

#### Scenario: Icon button is rendered

- **WHEN** a toolbar or control icon button is rendered
- **THEN** it has an accessible name or tooltip that can be asserted in tests

#### Scenario: Long text appears in a constrained region

- **WHEN** a transcript, tool label, or state label exceeds its container width
- **THEN** the UI wraps or truncates without overlapping adjacent content

### Requirement: Reviewed screenshot baselines

Critical desktop voice screens SHALL have reviewed Playwright screenshot baselines for desktop and narrow viewports.

#### Scenario: Screenshot gate runs in CI

- **WHEN** the desktop UI quality gate runs
- **THEN** Playwright compares critical state screenshots against reviewed baselines
- **AND** reports diffs as CI artifacts
