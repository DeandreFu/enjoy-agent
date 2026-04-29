## Context

The current agent pipeline is centered on one LiveKit voice agent. To support larger work requests, the system needs orchestration that can route subtasks to specialized agents without exposing internal complexity to the user.

## Goals / Non-Goals

**Goals:**

- Define agent roles, handoff lifecycle, shared task context, and event tracing.
- Keep one user-facing voice conversation while delegated agents operate behind it.
- Support cancellation and recoverable failure across delegated tasks.
- Surface orchestration progress in the desktop activity panel.

**Non-Goals:**

- Building autonomous long-running background jobs without user presence.
- Replacing LiveKit voice transport.
- Selecting multiple LLM providers; that belongs to `support-multi-llm-providers`.

## Decisions

### D1: Primary voice agent remains the user-facing coordinator

**Decision:** The current voice agent stays responsible for conversation, clarification, and final response. Specialist agents receive structured subtasks and return structured results.

**Rationale:** Users should not manage a team of agents manually during voice interaction. A single coordinator preserves conversational continuity.

**Alternative considered:** Let every specialist speak directly in the room. Rejected because overlapping voices and inconsistent personas would confuse the user.

### D2: Role registry and task envelopes

**Decision:** Add a role registry with capabilities, input schema, output schema, timeout, and cancellation behavior. Handoffs use typed task envelopes validated with zod.

**Rationale:** Explicit contracts keep delegated work testable and make failures recoverable.

**Alternative considered:** Free-form prompts between agents. Rejected because it is hard to validate, audit, and debug.

### D3: Observable orchestration events

**Decision:** Emit events for route-selected, handoff-started, progress, completed, failed, and canceled states through the existing voice protocol.

**Rationale:** The desktop UI and debug harness need a trace of why work moved between agents.

**Alternative considered:** Only log orchestration internally. Rejected because invisible delegation makes the product feel unreliable when tasks take time.

### D4: Desktop controls use contextBridge only

**Decision:** Desktop cancellation and confirmation controls call Electron APIs only through `window.electronAPI` where native state is involved; renderer events remain validated protocol messages.

**Rationale:** This preserves Electron `contextIsolation: true` and avoids exposing privileged APIs to the renderer.

**Alternative considered:** Direct renderer access to orchestration internals. Rejected because it violates the established Electron security boundary.

## Risks / Trade-offs

| Risk                              | Mitigation                                                              |
| --------------------------------- | ----------------------------------------------------------------------- |
| Orchestration adds latency        | Route only complex requests and keep simple turns on the primary agent. |
| Debug traces become noisy         | Use structured event types and correlate by task id.                    |
| Specialist contracts change often | Keep role definitions small and validated with zod schemas.             |

## Migration Plan

1. Add protocol schemas for orchestration events and task envelopes.
2. Implement a role registry with no-op specialist adapters.
3. Route only explicit complex tasks through orchestration.
4. Add desktop activity rendering and cancellation.
5. Expand specialists after the coordinator path is tested.

**Rollback:** Disable orchestration routing with a feature flag so all turns return to the single-agent path while leaving protocol schemas unused.

## Open Questions

- Which first specialist roles should ship: research, coding, file operations, or planning?
- Should delegated task history persist locally or in Supabase once RLS tables are ready?
