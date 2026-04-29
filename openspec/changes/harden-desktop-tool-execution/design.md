## Context

The desktop agent currently exposes local tools through Electron main-process execution and LiveKit agent calls. The next commercial step is to make this boundary explicit: every tool call must be classified, bounded, auditable, and confirmable without exposing `ipcRenderer` or bypassing `window.electronAPI`.

## Goals / Non-Goals

**Goals:**

- Define a policy registry for every desktop tool.
- Block unknown tools and high-risk tools without user confirmation.
- Keep tool execution in Electron main and expose confirmation state only through contextBridge.
- Produce speech-safe summaries and full UI inspectable results.
- Add tests for policy and confirmation behavior.

**Non-Goals:**

- Remote enterprise policy administration.
- OS-level sandboxing beyond Electron process isolation.
- New tool categories unrelated to existing desktop bridge work.

## Decisions

### D1: Central policy registry in Electron main

**Decision:** Add a typed policy registry beside the main-process tool executor. Each tool entry declares risk level, confirmation requirement, output budget, and audit mode.

**Rationale:** Main process owns file I/O and local execution, so policy enforcement must happen before any side effect. Renderer UI can display policy state but cannot authorize execution by mutating policy directly.

**Alternative considered:** Store policy in renderer state. Rejected because renderer state is less trusted and would weaken the Electron contextBridge security boundary.

### D2: Confirmation handshake over contextBridge

**Decision:** For high-risk calls, main creates a pending confirmation request, exposes it via `window.electronAPI`, and executes only after an explicit approve response.

**Rationale:** This keeps `nodeIntegration: false` and `contextIsolation: true` intact while still letting the React UI present a clear confirmation decision.

**Alternative considered:** Let the LiveKit agent ask for confirmation in natural language only. Rejected because voice-only confirmation is harder to audit and can be ambiguous after STT errors.

### D3: Dual result shape for speech and inspection

**Decision:** Tool results return `{ speech, fullResult, audit }`, where `speech` is short and redacted, while `fullResult` remains structured for the UI.

**Rationale:** Voice responses need concise summaries, but commercial users also need inspectable detail for trust and debugging.

**Alternative considered:** Return only full JSON to the agent. Rejected because it causes long spoken responses and unnecessary token usage.

## Risks / Trade-offs

| Risk                                             | Mitigation                                                                                |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Confirmation prompts slow down trusted workflows | Keep low-risk read-only tools auto-approved and allow policy metadata to mark safe tools. |
| Audit logs may capture sensitive data            | Redact secrets, cap payload size, and store summaries instead of full file contents.      |
| Agent and desktop policy drift                   | Share zod schemas through `packages/voice-protocol` and test both sides.                  |

## Migration Plan

1. Add policy metadata for existing tools with read-only defaults.
2. Wrap current executor with unknown-tool denial and output bounding.
3. Add confirmation APIs through contextBridge and renderer UI.
4. Add audit persistence and tests.
5. Switch high-risk tools to confirmation-required.

**Rollback:** Disable confirmation-required policies and fall back to read-only execution while preserving unknown-tool denial. If needed, remove the new confirmation UI without changing existing low-risk tool execution.

## Open Questions

- Should confirmed approvals expire per call, per session, or per tool category?
- Which future tools count as destructive versus external-network actions?
