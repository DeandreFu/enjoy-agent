# Optimize Local GPU Voice Stack

## Why

The local RTX 3060 12GB was not being used as the primary performance budget for STT/TTS. Whisper used an `int8` profile that underused available VRAM, while Fish Speech exposed too few runtime knobs to tune latency and voice stability.

## What Changes

- Add a 12GB local voice profile for Whisper: CUDA `float16`, beam/VAD/thread/worker controls.
- Add a stable interactive profile for Fish Speech: shorter max token bound, lower temperature, fixed seed, configurable sampling and compile options.
- Wire Fish Speech `voice` to local reference WAV/TXT files so timbre stability can be benchmarked with a real voice sample.
- Expose the active runtime profile through service health endpoints.
- Add a local benchmark command for measuring STT/TTS latency and GPU memory pressure.

## Impact

- Services: `services/whisper-api`, `services/fish-speech-api`.
- Runtime config: `.env.example`, `docker-compose.yml`, `docker-compose.prod.yml`.
- Tooling: `pnpm voice:bench`.
