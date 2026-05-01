## ADDED Requirements

### Requirement: First-audible latency budget for short Chinese replies

On the reference local stack (RTX 3060, faster-whisper large-v3 fp16, Fish Speech via the bundled config, GPT-4o), the system SHALL deliver the first audible TTS frame within **3500 ms** of the agent's `starting preemptive generation` event for assistant replies whose total text length is at most 30 Chinese characters.

#### Scenario: Short reply meets first-audible budget

- **WHEN** the assistant reply for a turn is `"你好！需要帮忙吗？"` (9 chars) on the reference stack
- **THEN** the time between `starting preemptive generation` and `agent.tts.first_sentence_audible` is `<= 3500ms`

#### Scenario: Per-turn first-audible event is recorded

- **WHEN** any voice turn completes with assistant speech
- **THEN** debug logs include exactly one `agent.tts.first_sentence_audible` event for that turn with a measured `latencyFromTurnStartMs`
