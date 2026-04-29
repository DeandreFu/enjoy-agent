## Why

Desktop tools can read local context and execute user-requested actions, so production readiness requires explicit safety policy, consent, auditing, and failure isolation before expanding tool coverage. Hardening this boundary now reduces the risk of accidental destructive actions while preserving fast voice workflows.

## What Changes

- Add a typed desktop tool execution policy registry covering risk level, required consent, output limits, and audit requirements.
- Require confirmation for high-risk tool calls before execution through the Electron contextBridge IPC boundary.
- Normalize tool results into bounded, speech-safe summaries plus full structured data for UI inspection.
- Persist local audit records for tool calls without leaking secrets or large file contents.
- Add unit and E2E coverage for allowed, denied, confirmed, failed, and redacted tool execution paths.

## Capabilities

### New Capabilities

- `desktop-tool-execution-safety`: Policy-based execution guardrails, confirmation, auditing, and bounded output for desktop tools.

### Modified Capabilities

_(none)_

## Impact

- `apps/desktop-app/electron/main/tool.executor.ts`: policy checks, confirmation flow, audit writes, and bounded result shaping.
- `apps/desktop-app/electron/preload.ts`: contextBridge API additions for pending tool confirmations.
- `apps/desktop-app/src/pages/VoiceSession.tsx`: confirmation and audit feedback surface.
- `services/agent/src/tools/desktop.ts`: risk metadata and speech summary handling.
- `packages/voice-protocol`: zod schemas for confirmation requests and tool audit events.
- Tests in desktop main, renderer, protocol, and agent packages.
