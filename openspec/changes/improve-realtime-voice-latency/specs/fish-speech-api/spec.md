## MODIFIED Requirements

### Requirement: Speech synthesis endpoint

The service SHALL expose `POST /v1/audio/speech` compatible with the OpenAI TTS API, accepting a JSON body with required `input` and optional `model`, `voice`, `response_format`, and `speed` fields. The service SHALL stream audio chunks as soon as Fish Speech produces them for streamable formats, while preserving full-file response behavior for formats that require final container framing.

#### Scenario: Successful synthesis in MOCK_GPU mode

- **WHEN** `MOCK_GPU=true` and a valid JSON body with `input` text is sent
- **THEN** the response is a streaming audio/wav response with HTTP 200

#### Scenario: Missing input field returns 422

- **WHEN** the request body omits the `input` field
- **THEN** the server responds with HTTP 422

#### Scenario: Custom response_format accepted

- **WHEN** `response_format: "mp3"` is specified in the request
- **THEN** the response Content-Type is `audio/mpeg`

#### Scenario: PCM streams first audio chunk

- **WHEN** `MOCK_GPU=false`, Fish Speech emits an audio chunk, and the request uses `response_format: "pcm"`
- **THEN** the HTTP response yields that chunk without waiting for the final utterance

#### Scenario: WAV remains playable

- **WHEN** the request uses `response_format: "wav"`
- **THEN** the response remains a valid WAV file even if internal synthesis uses streamed chunks
