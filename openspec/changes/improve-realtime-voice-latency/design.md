## Context

The current desktop voice stack already uses LiveKit for realtime media, faster-whisper for STT, and Fish Speech behind an OpenAI-compatible `/v1/audio/speech` endpoint. The desktop floating island now provides immediate UI feedback and short local cues, but the service path still synthesizes Fish Speech with `streaming=False`, then returns a buffered WAV through `StreamingResponse`. That means the browser can hear only after a full utterance is generated.

## Goals / Non-Goals

**Goals:**

- Define an end-to-end latency contract for perceived responsiveness, not just total STT/LLM/TTS duration.
- Stream Fish Speech audio chunks when the model engine emits them, and preserve OpenAI-compatible behavior for clients that still request a complete file.
- Verify that the LiveKit agent forwards TTS chunks to room audio as they arrive.
- Instrument first-feedback and first-audio milestones in the debug harness and benchmark script.

**Non-Goals:**

- Replacing LiveKit, faster-whisper, or Fish Speech.
- Optimizing LLM latency or model quality prompts.
- Changing Supabase auth, API Gateway token signing, or desktop security boundaries.

## Decisions

1. Use Fish Speech engine streaming as the source of truth for chunk delivery.
   Alternative considered: split the final WAV into artificial chunks. Rejected because it improves network shape without improving time-to-first-audio.

2. Keep the OpenAI-compatible `/v1/audio/speech` route, but add stream-first behavior for `response_format: "pcm"` and validated WAV framing for full-file formats.
   Alternative considered: add a separate proprietary `/v1/audio/speech/stream` route only. Rejected because the existing OpenAI plugin integration depends on the current path and would drift from documented external contracts.

3. Verify the `@livekit/agents-plugin-openai` TTS implementation before replacing it.
   Alternative considered: immediately write a custom LiveKit TTS plugin. Rejected because the existing plugin may already consume streamed HTTP bodies correctly once the service stops buffering.

4. Keep desktop cue playback inside the isolated renderer via `window.electronAPI` event inputs and browser Web Audio APIs.
   Alternative considered: play cues in Electron main. Rejected because renderer owns user-facing voice session state, and Electron security requires IPC through contextBridge rather than exposing low-level main process primitives.

## Risks / Trade-offs

- Fish Speech streaming result shape may differ across package versions -> first implementation MUST include mocked engine streaming tests plus a local GPU smoke benchmark.
- Raw PCM streaming is easier to start quickly but less portable than WAV/MP3 -> clients MUST declare accepted `response_format`, and full-file formats remain supported.
- More audible cues can become distracting -> cue volume and duration MUST stay tiny, and settings/mute controls can follow separately.
- Measuring first audible playback in Electron is approximate -> combine service timestamps, LiveKit agent logs, and renderer receipt/playback markers for diagnosis.

## Migration Plan

1. Add tests around Fish Speech chunk streaming and keep full-buffer WAV tests green.
2. Enable streaming behind existing env/config defaults, with rollback to buffered synthesis via a feature flag if needed.
3. Validate agent plugin behavior; replace only if it buffers despite streamed service responses.
4. Extend `pnpm voice:bench` and debug harness logs with first-token/first-audio milestones.
5. Rollback strategy: set the service flag to buffered synthesis and keep current `/v1/audio/speech` full WAV behavior.
