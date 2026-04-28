## ADDED Requirements

### Requirement: Desktop file-list voice repro scenario

The harness SHALL provide a named repro scenario `desktop-list-files-voice` that exercises desktop file listing through the voice-agent path. The scenario SHALL use deterministic fixture data or a controlled temporary workspace rather than the developer's private real desktop contents. It SHALL validate that the desktop tool result is converted into a short speech-ready response before TTS and that the run report captures enough evidence to diagnose TTS stalls.

#### Scenario: Repro executes only the desktop file-list voice path

- **WHEN** the developer runs `pnpm debug:repro -- desktop-list-files-voice`
- **THEN** only the desktop file-list voice scenario executes
- **AND** `.debug/runs/<runId>/report.json` is produced with the same summary shape as `debug:e2e`

#### Scenario: Speech-shaped tool result reaches TTS

- **WHEN** the scenario asks the agent to list desktop files
- **THEN** the desktop tool call returns bounded fixture metadata
- **AND** the agent response sent toward TTS is a short speech-ready summary rather than a numbered file list
- **AND** the report records evidence for the tool call and TTS first audio output

#### Scenario: List-shaped TTS stall fails with cookbook evidence

- **WHEN** the scenario produces a long numbered or digit-heavy spoken list
- **AND** the agent or Fish Speech logs show stalled TTS output
- **THEN** the run fails at log scan or TTS validation
- **AND** `matchedCookbookIds` includes the TTS list-response cookbook entry
