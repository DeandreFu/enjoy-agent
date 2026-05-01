## ADDED Requirements

### Requirement: Sentence-level TTS dispatch

The agent SHALL split the LLM assistant token stream at sentence boundaries (`。．！？!?…`) and at long-clause commas (`，,;；` after at least 28 characters of buffered clause), and SHALL dispatch each finalized sentence as its own request to `POST /v1/audio/speech` as soon as the sentence is complete, not after the full LLM response is received.

#### Scenario: First Chinese sentence dispatched before LLM completes

- **WHEN** the LLM token stream emits "你好。今天有什么可以帮您的吗？" while the assistant is still generating
- **THEN** the agent issues two Fish Speech requests, the first containing exactly "你好。" before the second sentence is finalized

#### Scenario: Single-character sentence does not dispatch immediately

- **WHEN** the LLM token stream emits "好。" before any other content
- **THEN** the agent buffers and waits for either the next sentence terminator or end of stream, so the first dispatched sentence is at least 4 characters

#### Scenario: End of stream flushes residual

- **WHEN** the LLM stream ends with un-terminated text (e.g. "正在查找")
- **THEN** the agent dispatches that residual as the final sentence request

### Requirement: Ordered sentence playback

The agent SHALL hold at most one in-flight Fish Speech request per turn and SHALL queue subsequent sentences until the prior request's response body completes, so audio frames reach LiveKit in the same order the sentences were emitted by the LLM.

#### Scenario: Two sentences arrive playback in order

- **WHEN** sentences A and B are dispatched in order during the same turn
- **THEN** all audio frames produced from A are queued to the LiveKit publisher before any frame from B

#### Scenario: At most one Fish request in flight

- **WHEN** sentence B is finalized while sentence A's HTTP response body is still being read
- **THEN** the agent waits for A's body to finish before issuing B's HTTP request

### Requirement: Sentence streaming rollback flag

The agent SHALL accept a boolean env var `AGENT_TTS_SENTENCE_STREAMING` (default `true`) and SHALL fall back to whole-utterance dispatch when set to `false`.

#### Scenario: Default sentence streaming enabled

- **WHEN** `AGENT_TTS_SENTENCE_STREAMING` is unset
- **THEN** the agent uses sentence-level dispatch

#### Scenario: Rollback path uses single Fish request

- **WHEN** `AGENT_TTS_SENTENCE_STREAMING=false` and a multi-sentence assistant reply is generated
- **THEN** the agent issues exactly one `POST /v1/audio/speech` request containing the whole reply

### Requirement: Sentence-level latency telemetry

The agent SHALL emit `agent.tts.sentence_dispatch` per finalized sentence and SHALL emit `agent.tts.first_sentence_audible` exactly once per turn when the first audio frame from sentence index 0 is queued to the LiveKit publisher.

#### Scenario: First-sentence audible event fires once

- **WHEN** sentence 0's first audio frame is queued during a turn
- **THEN** the agent emits exactly one `agent.tts.first_sentence_audible` event for that turn with `sentenceIndex: 0` and a non-zero `latencyFromTurnStartMs`

#### Scenario: Per-sentence dispatch event includes index

- **WHEN** the splitter finalizes the second sentence of a reply
- **THEN** the agent emits `agent.tts.sentence_dispatch` with `sentenceIndex: 1` and `charLength` equal to that sentence's length
