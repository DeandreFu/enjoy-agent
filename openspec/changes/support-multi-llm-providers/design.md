## Context

The agent currently operates with OpenAI-compatible model configuration. The project also targets local RTX 3060 deployments and production commercial reliability, so provider selection must become explicit and testable.

## Goals / Non-Goals

**Goals:**

- Add typed provider configuration for hosted and local OpenAI-compatible models.
- Route model usage by configured default, task capability, and fallback availability.
- Redact provider secrets in logs and diagnostics.
- Keep provider secrets in service environment variables, never in the Electron renderer.

**Non-Goals:**

- Building a full model marketplace.
- Adding billing integration.
- Changing STT or TTS provider contracts in this change.

## Decisions

### D1: Provider registry in agent service

**Decision:** Add an agent-side provider registry that loads providers from environment configuration and validates them with zod.

**Rationale:** The agent service owns LLM calls, and secrets must remain server-side. This keeps the Electron renderer free of provider API keys.

**Alternative considered:** Let the desktop app choose providers and pass keys. Rejected because it risks exposing secrets and violates the renderer/main separation goals.

### D2: OpenAI-compatible adapter first

**Decision:** Start with OpenAI-compatible chat/completion providers and include provider-specific metadata only behind a normalized interface.

**Rationale:** Existing self-hosted model servers and many hosted vendors expose OpenAI-compatible APIs, so this gives broad coverage with low integration risk.

**Alternative considered:** Implement every vendor SDK separately. Rejected because it increases dependency and version churn before provider needs are proven.

### D3: Health-aware fallback

**Decision:** Track provider health and fall back to the next compatible provider when configured failure classes occur.

**Rationale:** Voice interaction is latency-sensitive. A quick fallback is better than a silent failed turn.

**Alternative considered:** Fail immediately on first provider error. Rejected because commercial reliability needs graceful degradation.

### D4: Diagnostics without secrets

**Decision:** Expose provider id, model id, latency, and fallback reason in logs and optional UI diagnostics, but never expose API keys or raw headers.

**Rationale:** Operators need visibility into routing decisions without leaking credentials. Electron UI can display diagnostics through validated events, while secrets stay in the agent environment.

**Alternative considered:** Hide provider routing completely. Rejected because debugging model quality and latency requires traceability.

## Risks / Trade-offs

| Risk                                              | Mitigation                                                                   |
| ------------------------------------------------- | ---------------------------------------------------------------------------- |
| Provider APIs differ despite OpenAI compatibility | Keep the first interface narrow and add provider capability tags.            |
| Fallback changes answer style                     | Emit fallback metadata and keep system instructions stable across providers. |
| Local models may be slower                        | Route by capability and expose latency diagnostics.                          |

## Migration Plan

1. Add provider config schema and registry with current OpenAI-compatible config as default.
2. Add selection and fallback logic behind the existing agent LLM creation point.
3. Add diagnostics events with redacted provider metadata.
4. Document environment variables and local provider examples.
5. Add tests for current behavior and multi-provider fallback.

**Rollback:** Configure a single provider and disable fallback so behavior matches the current agent path while leaving the registry in place.

## Open Questions

- Which providers should be first-class presets: OpenAI, Anthropic via proxy, Ollama, LM Studio, vLLM, or OpenRouter?
- Should per-task routing wait until multi-agent orchestration lands?
