# local-gpu-voice-stack Specification

## ADDED Requirements

### Requirement: Configurable Whisper GPU Profile

The Whisper API SHALL expose runtime configuration for CUDA compute type, beam size, VAD filtering, CPU threads, and worker count through environment variables.

#### Scenario: Default RTX 3060 profile

- **GIVEN** no Whisper tuning environment variables are set
- **WHEN** the Whisper API starts
- **THEN** it uses CUDA `float16`, beam size `5`, VAD filtering disabled for realtime chunks, four CPU threads, and one worker

### Requirement: Configurable Fish Speech Stability Profile

The Fish Speech API SHALL expose runtime configuration for max new tokens, chunk length, top-p, repetition penalty, temperature, seed, and compile mode through environment variables.

#### Scenario: Default interactive TTS profile

- **GIVEN** no Fish Speech tuning environment variables are set
- **WHEN** the Fish Speech API starts
- **THEN** it uses a bounded interactive profile with `128` max new tokens, lower temperature, and a fixed seed

### Requirement: Fish Speech Reference Voices

The Fish Speech API SHALL map non-default `voice` request values to local reference files under `MODEL_PATH/voices/<voice>.wav` with optional `MODEL_PATH/voices/<voice>.txt` reference text.

#### Scenario: Named reference voice exists

- **GIVEN** `MODEL_PATH/voices/alice.wav` exists with `MODEL_PATH/voices/alice.txt`
- **WHEN** a TTS request uses `voice: "alice"`
- **THEN** the API passes that reference audio and text to Fish Speech inference

### Requirement: Local Benchmark Command

The repository SHALL provide a benchmark command that reports Whisper and Fish Speech health, active runtime options, STT/TTS latency, and GPU usage snapshots.

#### Scenario: Running the voice benchmark

- **GIVEN** the local Docker voice stack is running
- **WHEN** the developer runs `pnpm voice:bench`
- **THEN** the command prints STT/TTS latency and GPU usage without exposing configured API keys
