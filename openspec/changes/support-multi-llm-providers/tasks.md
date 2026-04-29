## 1. Provider Configuration

- [ ] 1.1 Add zod schema for provider id, model id, base URL, API key source, timeout, capability tags, and fallback priority
- [ ] 1.2 Load provider configuration from agent environment variables with the current provider as default
- [ ] 1.3 Add tests for valid config, invalid config, and secret redaction

## 2. Agent Integration

- [ ] 2.1 Add a provider registry module in `services/agent/src`
- [ ] 2.2 Route LLM creation through the provider registry
- [ ] 2.3 Preserve current single-provider behavior when only one provider is configured
- [ ] 2.4 Verify agent behavior with unit tests

## 3. Fallback and Diagnostics

- [ ] 3.1 Implement health-aware fallback for configured retryable failures
- [ ] 3.2 Emit safe diagnostics for provider selection, latency, fallback, and failure
- [ ] 3.3 Add debug harness coverage for default provider success and fallback provider success
- [ ] 3.4 Verify diagnostics never include API keys or authorization headers

## 4. Documentation

- [ ] 4.1 Update `.env.example` documentation for provider registry variables
- [ ] 4.2 Document local OpenAI-compatible provider examples for Ollama, LM Studio, or vLLM where applicable
- [ ] 4.3 Document operational guidance for choosing hosted versus local providers
- [ ] 4.4 Verify docs and examples are consistent with the zod schema

## 5. Final Validation

- [ ] 5.1 Run `pnpm --filter @voiceagent/agent test && pnpm --filter @voiceagent/agent type-check`
- [ ] 5.2 Run `pnpm --filter @voiceagent/debug-scripts test`
- [ ] 5.3 Commit all changes with `feat(agent): support multi-llm providers`
