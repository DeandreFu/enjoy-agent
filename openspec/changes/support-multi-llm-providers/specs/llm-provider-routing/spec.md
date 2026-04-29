## ADDED Requirements

### Requirement: Typed LLM provider registry

The agent service SHALL load LLM providers from typed configuration validated at startup.

#### Scenario: Valid provider configuration is present

- **WHEN** the agent starts with a valid provider configuration
- **THEN** the provider registry includes the configured provider id, model id, base URL, timeout, and capability tags

#### Scenario: Invalid provider configuration is present

- **WHEN** the agent starts with invalid provider configuration
- **THEN** startup fails with a safe error message that does not include secrets

### Requirement: Provider selection and fallback

The agent service SHALL select an LLM provider by default configuration, requested capability, and fallback policy.

#### Scenario: Default provider is healthy

- **WHEN** a voice turn needs an LLM response
- **THEN** the agent uses the configured default provider
- **AND** records provider id and model id in diagnostics

#### Scenario: Default provider fails with fallback-enabled error

- **WHEN** the default provider returns a fallback-enabled failure
- **THEN** the agent retries with the next compatible healthy provider
- **AND** emits fallback diagnostics with the safe reason

### Requirement: Secret-safe diagnostics

Provider diagnostics SHALL expose routing decisions without leaking API keys, authorization headers, or raw provider secrets.

#### Scenario: Provider diagnostics are logged

- **WHEN** the agent logs provider selection, latency, or fallback
- **THEN** the log includes provider id, model id, latency, and safe reason
- **AND** omits API keys, authorization headers, and secret environment values

### Requirement: Local provider support

The provider registry SHALL support local OpenAI-compatible endpoints for self-hosted models.

#### Scenario: Local endpoint is configured

- **WHEN** a provider uses a local OpenAI-compatible base URL
- **THEN** the agent can select it using the same normalized provider interface as hosted providers
- **AND** diagnostics identify it by provider id rather than by secret-bearing URL
