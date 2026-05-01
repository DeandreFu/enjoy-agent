# Debug Cookbook

Each entry below is a YAML-frontmatter block followed by prose. Entries are
parsed by `scripts/debug/cookbook.ts` and matched against an NDJSON run via
`matchAgainstRun(runId)`. The harness uses `symptom_jq` (a [`jq`][jq]
filter expression) to detect occurrences in each listed `sources` file.

[jq]: https://jqlang.github.io/jq/

---

id: bundle-pt111-collision
symptom_jq: '((.event // "") == "renderer.console.error" or (.event // "") == "chromium.stderr") and ((.payload.text // "") | test("BUNDLE.\*PT=?111|payload_type=.?111|codec collision"))'
sources:

- renderer
- chromium
  likely_cause: LiveKit single-peer-connection startup SDP can expose bundled recvonly audio m-lines with Opus plus RED to Electron Chromium; PT=111 is Opus.
  fix_pattern: Ensure exactly one renderer Room connection path, set desktop `Room` option `singlePeerConnection: false`, pass microphone publish options with `red: false`, set `apps/desktop-app/.env.local` `VITE_LIVEKIT_URL=ws://localhost:7880`, and keep `infra/livekit/livekit.yaml` `room.enabled_codecs` explicitly without `audio/red` for local Electron dev.
  verified_in_run: null

---

When Electron's Chromium sees bundled audio m-lines that reuse payload type 111
with different Opus parameters, it logs a "BUNDLE PT=111 collision" error and
audio publish/subscribe can silently fail. Common causes are duplicate renderer
Room connections, LiveKit's default single-peer-connection startup offer, or
`audio/red` being advertised to the local Electron client.

---

id: electron-mic-permission-missing
symptom_jq: '((.event // "") == "renderer.window.error" and ((.payload.message // "") | test("Permission denied|NotAllowedError"))) or ((.event // "") == "main.permission.denied" and (.payload.permission // "") == "media")'
sources:

- renderer
- main
  likely_cause: Electron `setPermissionRequestHandler` and/or `setPermissionCheckHandler` are missing or return false for `media`.
  fix_pattern: Register a permission handler in the default session as soon as `app.whenReady()` resolves; grant `media` (production) or honor `DEBUG_FAKE_MEDIA=1` (debug). See `apps/desktop-app/electron/main/permissions.ts`.
  verified_in_run: null

---

The renderer requests `getUserMedia` and Chromium asks the main process via
the session permission API. If no handler is registered the request is
denied by default, and the renderer sees `NotAllowedError`.

---

id: livekit-publisher-ice-flap
symptom_jq: '(.event // "") == "livekit.ice.state" and ((.payload.state // "") == "disconnected" or (.payload.state // "") == "failed")'
sources:

- livekit
- renderer
  likely_cause: LiveKit RTC `node_ip` is not reachable from the publisher (often `0.0.0.0` or a Docker bridge IP).
  fix_pattern: Set `rtc.node_ip: 127.0.0.1` and `rtc.use_external_ip: false` in `infra/livekit/livekit.yaml` for local dev; restart the container.
  verified_in_run: null

---

When ICE oscillates between `connecting` and `disconnected`, the most common
local-dev cause is LiveKit advertising an unreachable host candidate.

---

id: agent-vad-missing-warning
symptom_jq: '((.event // "") == "agent.worker.warning" and ((.payload.message // "") | test("VAD"))) or ((.event // "") == "agent.console.warn" and ((.payload.text // "") | test("VAD")))'
sources:

- agent
  likely_cause: `@livekit/agents-plugin-silero` not loaded or VAD model file missing in the agent image.
  fix_pattern: Confirm the silero plugin is registered in `services/agent/src/index.ts` and that the dependency is pinned at `^1.0.0`.
  verified_in_run: null
  expected: false

---

The agent worker logs a VAD warning when no voice-activity detector is
attached. Without VAD the agent will not endpoint user turns correctly.

---

id: tts-list-response-stall
symptom_jq: '((.payload.text // .payload.message // "") | test("TTS stream stalled after producing audio|multi-segment|digit-heavy|numbered list|list-shaped")) or ((.event // "") == "agent.tts.stalled") or ((.event // "") == "fish-speech-api.tts.stall")'
sources:

- agent
- fish-speech-api
  likely_cause: Long, list-shaped, or digit-heavy spoken output after a desktop tool call can make Fish Speech stall before useful playback.
  fix_pattern: Shape desktop tool results at the tool boundary into a short speech-ready summary before TTS; for file lists, speak the total count and at most five representative names instead of a numbered list.
  verified_in_run: null

---

Desktop tool calls can return useful structured data that is hostile to TTS
when read aloud verbatim. A file-list response should remain structured in
tool evidence, but the spoken response must be bounded and conversational so
Fish Speech receives short synthesis input.

---

id: perceived-latency-budget-missed
symptom_jq: '(.event // "") == "voice.latency.milestones" and (((.payload.firstUiFeedbackMs // 0) - (.payload.userSpeechEndMs // 0) > 200) or ((.payload.assistantSpeakingStartMs // 0) > 0 and (.payload.firstTtsChunkMs // 0) > 0 and ((.payload.firstTtsChunkMs // 0) - (.payload.assistantSpeakingStartMs // 0) > 1000)))'
sources:

- harness
- renderer
- agent
- fish-speech-api
  likely_cause: The UI or agent is waiting for a full synthesis boundary instead of recording feedback and first-audio milestones as soon as each subsystem observes them.
  fix_pattern: Record `voice.latency.milestones` with user speech end, first UI feedback, assistant speaking start, first TTS chunk, and first renderer playback; keep local cues renderer-owned and make Fish Speech stream PCM chunks before final utterance completion.
  verified_in_run: null

---

Perceived latency misses are diagnosed from milestone deltas rather than total
turn duration. The important checks are user-turn feedback within 200 ms and a
short assistant-start cue that occurs before or alongside the first streamed TTS
audio.

---

id: fish-speech-pcm-rate-mismatch
symptom_jq: '((.event // "") == "agent.tts.first_audio_frame" or (.event // "") == "agent.tts.first_chunk") and ((.payload.note // "") | test("male|pitch|低沉|音色"))'
sources:
  - agent
likely_cause: services/fish-speech-api `synthesize_pcm_chunks` (or any future PCM exit) returned the engine's native 44.1 kHz PCM without resampling, but the agent's `AudioByteStream(24_000, ...)` interpreted the bytes as 24 kHz, dropping pitch ~5 semitones (女声听起来变成男声).
fix_pattern: Keep `_resample_pcm_int16_to_24khz` on every yielded chunk in [`services/fish-speech-api/src/tts.py`](../../services/fish-speech-api/src/tts.py); contract is "PCM exit is always signed-int16 mono @ 24 kHz". Regression tests `test_synthesize_pcm_chunks_resamples_engine_44100_to_24khz` and `test_resample_pcm_is_identity_when_source_rate_already_24khz` MUST stay green. Do NOT add a new PCM exit path without routing through the resampler.
verified_in_run: null

---

This regression has shipped before; users describe the assistant as "sounding
male" or "low-pitched". Detection: compare a known voice's pitch against the
voice's reference WAV. Always preserve the docstring CONTRACT block on
`synthesize_pcm_chunks` so future refactors notice the constraint.

---

id: fish-speech-token-truncation
symptom_jq: '((.event // "") == "agent.assistant.utterance" and ((.payload.text // "") | test("[a-zA-Z\u4e00-\u9fa5][^。！？!?…，,;；]$"))) or ((.event // "") == "fish.synthesis.complete" and ((.payload.duration_s // 0) < 1.5) and ((.payload.text_len // 0) > 18))'
sources:
  - agent
  - fish-speech-api
likely_cause: `FISH_SPEECH_MAX_NEW_TOKENS` (acoustic-token budget, NOT character count) too low. At ~30 tokens/sec on RTX 3060, values <96 clip even short Chinese replies mid-sentence. Past regression: someone set 32 thinking it was a "latency optimization".
fix_pattern: Keep clamp `[MIN_MAX_NEW_TOKENS=96, MAX_MAX_NEW_TOKENS=1024]` in [`services/fish-speech-api/src/tts.py`](../../services/fish-speech-api/src/tts.py) `resolve_max_new_tokens()`. Local `.env` should set `FISH_SPEECH_MAX_NEW_TOKENS=1024`. Tests `test_resolve_max_new_tokens_clamps_invalid_values` MUST stay green. For latency, use sentence-level streaming (OpenSpec `stream-tts-sentence-chunks`), do NOT lower the token budget.
verified_in_run: null

---

`max_new_tokens` is an acoustic-token budget. At ~30 tokens/sec it covers ~3s
of audio per 96 tokens — about a 20-character Chinese reply. Lowering the
floor is the wrong knob. The right knob for first-audio latency is splitting
the LLM stream at sentence boundaries so Fish Speech starts decoding a short
first sentence immediately.
