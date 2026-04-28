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
