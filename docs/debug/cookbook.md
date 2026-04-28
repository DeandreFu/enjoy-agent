# Debug Cookbook

Each entry below is a YAML-frontmatter block followed by prose. Entries are
parsed by `scripts/debug/cookbook.ts` and matched against an NDJSON run via
`matchAgainstRun(runId)`. The harness uses `symptom_jq` (a [`jq`][jq]
filter expression) to detect occurrences in each listed `sources` file.

[jq]: https://jqlang.github.io/jq/

---
id: bundle-pt111-collision
symptom_jq: '(.event // "") == "renderer.console.error" and ((.payload.text // "") | test("BUNDLE PT=?111"))'
sources:
  - renderer
likely_cause: Two LiveKit clients (or multiple bundle policies) racing inside the renderer; PT=111 is opus.
fix_pattern: Ensure exactly one `livekit-client` instance is bundled. Pin via packageManager and disable the duplicate room.connect path. Confirm with `pnpm why livekit-client` showing one version.
verified_in_run: null
---

When two RTCPeerConnections in the renderer attempt to negotiate Opus on the
same payload type, browsers log a "BUNDLE PT=111 collision" error and audio
publish silently fails. The harness flags this whenever the renderer console
emits the string above.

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
