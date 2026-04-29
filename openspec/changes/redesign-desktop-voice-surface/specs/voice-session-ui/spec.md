## MODIFIED Requirements

### Requirement: Desktop voice work surface

The voice session UI SHALL present a dense desktop work surface with conversation, live voice state, controls, and activity panels visible without navigation.

#### Scenario: Voice session opens

- **WHEN** the user opens the Voice Session screen
- **THEN** the UI displays the conversation timeline, live state area, primary controls, and activity panel in the first viewport
- **AND** uses shadcn `Button`, `Badge`, `Card`, `ScrollArea`, `Separator`, and `Tooltip` for common controls and surfaces

#### Scenario: Narrow viewport is used

- **WHEN** the desktop window is narrow
- **THEN** secondary activity details move into a shadcn `Sheet`
- **AND** primary voice controls remain visible without overlapping text

### Requirement: Visible review and action controls

The voice session UI SHALL expose transcript review, clarification, mute, disconnect, and confirmation controls as stable interactive elements.

#### Scenario: Clarification is pending

- **WHEN** the agent asks the user to clarify a low-confidence transcript
- **THEN** the UI displays the heard text, confidence state, and correction controls

#### Scenario: Tool confirmation is pending

- **WHEN** a tool confirmation request is active
- **THEN** the UI displays approve and deny actions in a shadcn `Dialog`
- **AND** the underlying voice controls remain visually stable
