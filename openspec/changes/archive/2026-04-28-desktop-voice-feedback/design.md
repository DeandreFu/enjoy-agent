## Context

The desktop voice session previously connected to LiveKit and could play agent audio, but it gave the user little runtime feedback. When speech recognition, agent thinking, TTS, or desktop tools failed, the UI did not show what the agent heard, what state it was in, or why a response was missing. The implementation spans shared protocol schemas, the LiveKit agent runtime, and the Electron renderer/main bridge.

## Goals / Non-Goals

**Goals:**

- Stream voice session state, transcript, message, metric, and error events from the agent to the desktop renderer.
- Render a conversation timeline, live status, runtime log, and desktop tool history in the Voice Session screen.
- Persist recent local conversation messages through the existing Electron store bridge.
- Use the feedback surface to diagnose complex utterance and TTS failures.

**Non-Goals:**

- Sync voice conversation history to Supabase.
- Add mobile voice UI changes.
- Replace manual audible validation for local desktop voice behavior.
- Change Electron security boundaries or let renderer code access Node APIs directly.

## Decisions

### Decision: Use LiveKit data messages for voice UI telemetry

The agent publishes `voice:*` events over LiveKit reliable data messages, and the renderer parses them with shared zod schemas from `@voiceagent/voice-protocol`. This reuses the existing room connection and keeps event validation shared across packages.

Alternative considered: add a Fastify websocket endpoint for voice telemetry. That would introduce another transport and authentication path even though the desktop session already has an authenticated LiveKit room.

### Decision: Keep renderer-main communication behind `window.electronAPI`

Desktop tool calls and local persistence continue to flow through the contextBridge API. Renderer code parses LiveKit events and calls `window.electronAPI.executeTool`, `storeGet`, and `storeSet`; it does not import `electron`, `ipcRenderer`, or Node file-system APIs.

Alternative considered: call desktop file-system helpers directly from the renderer for speed. That violates the Electron contextBridge constraint and would weaken the production security model.

### Decision: Make desktop-room tools available to the voice agent

The agent enables desktop tools for both `bridge:*` and `desktop:*` rooms so direct desktop voice sessions can answer file/workspace questions instead of claiming no access.

Alternative considered: keep tools limited to bridge calls. That avoids widening tool availability, but it breaks the primary desktop voice workflow where the user expects the local assistant to inspect the local workspace.

### Decision: Shape file-list tool output before TTS

The desktop file-list tool returns bounded metadata from Electron main, and the agent tool wrapper converts it into a short speech-ready sentence. This keeps long, digit-heavy file names out of TTS by default.

Alternative considered: rely on the LLM prompt to summarize raw file lists. The latest validation showed prompts alone were insufficient; list-shaped content reached Fish Speech and stalled audio output.

## Risks / Trade-offs

- Voice event publish failures may be best-effort only -> UI feedback is diagnostic telemetry and must not crash the agent session.
- Local conversation persistence can grow stale -> keep only recent messages and clear current in-memory state on disconnect.
- Enabling desktop tools in direct rooms increases tool surface -> execution still goes through the existing Electron IPC tool confirmation/executor path.
- Speech-ready summaries omit some file names -> the spoken path favors audibility; richer file data can still be shown through tool history/UI later.

## Migration Plan

1. Add shared voice event schemas and tests.
2. Publish agent session events over LiveKit data messages.
3. Parse voice and tool-call data messages in the desktop renderer.
4. Render feedback UI and persist local conversation messages.
5. Tune desktop tool output and TTS constraints based on runtime logs.
6. Validate with focused tests, full typecheck/test runs, doctor preflight, and manual desktop voice acceptance.

Rollback strategy: disable `attachVoiceEventForwarding` and desktop-room tool enablement while leaving the existing LiveKit room connection intact. The renderer can fall back to the previous VoiceOrb/tool-history-only screen if voice events stop arriving.