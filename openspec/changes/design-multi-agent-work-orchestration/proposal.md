## Why

A single voice agent can answer simple requests, but commercial work assistants need specialized agents for planning, coding, document review, local tool use, and follow-up execution. Designing multi-agent orchestration now gives the product a durable architecture before adding more workflows.

## What Changes

- Introduce a multi-agent orchestration model with roles, routing, task handoff, shared context, and observable decisions.
- Define how the primary voice agent delegates work while preserving a single user-facing conversation.
- Add protocol events for agent routing, handoff, progress, and completion.
- Add safeguards for cancellation, failure, and user confirmation across delegated work.
- Add tests and debug harness support for orchestration traces.

## Capabilities

### New Capabilities

- `multi-agent-work-orchestration`: Role-based agent routing, handoff, progress tracking, cancellation, and observable orchestration for work tasks.

### Modified Capabilities

_(none)_

## Impact

- `services/agent`: orchestration planner, role registry, handoff lifecycle, and tracing.
- `packages/voice-protocol`: orchestration event schemas.
- `apps/desktop-app`: activity UI for delegated work and cancellation.
- `scripts/debug`: reproducible orchestration scenarios and log reporting.
- Future provider integrations remain out of scope except where needed for routing abstraction.
