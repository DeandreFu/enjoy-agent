## 1. Protocol Contracts

- [ ] 1.1 Add zod schemas for orchestration task envelopes and lifecycle events
- [ ] 1.2 Add tests for valid and invalid orchestration protocol messages
- [ ] 1.3 Export typed orchestration events through direct named imports

## 2. Agent Orchestration Core

- [ ] 2.1 Add a role registry with capability metadata, input schema, output schema, timeout, and cancellation policy
- [ ] 2.2 Implement coordinator routing for simple direct responses versus specialist handoff
- [ ] 2.3 Add no-op specialist adapters for initial route testing
- [ ] 2.4 Verify coordinator routing with agent unit tests

## 3. Desktop Activity Integration

- [ ] 3.1 Render orchestration lifecycle events in the desktop activity panel
- [ ] 3.2 Add cancel and retry controls for active delegated work
- [ ] 3.3 Ensure native actions still cross only through `window.electronAPI`
- [ ] 3.4 Verify desktop rendering and cancellation controls with unit tests

## 4. Debug Harness

- [ ] 4.1 Add debug repro scenarios for direct route, specialist handoff, cancellation, and recoverable failure
- [ ] 4.2 Add report output for orchestration traces grouped by task id
- [ ] 4.3 Verify debug scripts with Vitest

## 5. Final Validation

- [ ] 5.1 Run `pnpm --filter @voiceagent/voice-protocol test`
- [ ] 5.2 Run `pnpm --filter @voiceagent/agent test && pnpm --filter @voiceagent/desktop test:unit`
- [ ] 5.3 Run `pnpm --filter @voiceagent/debug-scripts test`
- [ ] 5.4 Commit all changes with `feat(agent): design multi-agent orchestration`
