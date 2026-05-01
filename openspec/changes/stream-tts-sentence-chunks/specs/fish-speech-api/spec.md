## ADDED Requirements

### Requirement: Configurable streaming chunk length default

The service SHALL read `FISH_SPEECH_CHUNK_LENGTH` (chars) at runtime, clamped to the inclusive range `[30, 120]`, and SHALL default to `50` when the env var is unset or invalid.

#### Scenario: Default chunk length is 50

- **WHEN** `FISH_SPEECH_CHUNK_LENGTH` is unset
- **THEN** runtime options report `chunk_length == 50`

#### Scenario: Below-bound value is clamped up

- **WHEN** `FISH_SPEECH_CHUNK_LENGTH=10`
- **THEN** runtime options report `chunk_length == 30`

#### Scenario: Above-bound value is clamped down

- **WHEN** `FISH_SPEECH_CHUNK_LENGTH=500`
- **THEN** runtime options report `chunk_length == 120`

#### Scenario: Invalid value falls back to default

- **WHEN** `FISH_SPEECH_CHUNK_LENGTH=abc`
- **THEN** runtime options report `chunk_length == 50`
