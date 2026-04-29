## Why

VoiceAgent should not depend on one hosted model provider for product quality, cost, privacy, or availability. Supporting multiple OpenAI-compatible and hosted LLM providers lets the system route by latency, capability, privacy boundary, and fallback needs.

## What Changes

- Add a provider registry for LLM backends with model metadata, base URL, API key source, timeout, and capability tags.
- Support environment-driven default provider selection without hardcoding a single vendor.
- Add fallback and health-check behavior for provider failures.
- Preserve current OpenAI-compatible agent behavior while enabling local or alternative hosted models.
- Add tests for provider selection, validation, fallback, and redacted configuration logging.

## Capabilities

### New Capabilities

- `llm-provider-routing`: Provider registry, model selection, health checks, and fallback behavior for multiple LLM providers.

### Modified Capabilities

_(none)_

## Impact

- `services/agent`: provider configuration, model selection, fallback, and logging.
- `packages/shared-types` or `voice-protocol`: shared provider metadata types if surfaced to UI.
- `apps/desktop-app`: optional provider visibility in diagnostics, not provider secret storage.
- Documentation for `.env.example` variables and local model endpoints.
