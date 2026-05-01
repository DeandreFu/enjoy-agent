## Why

After `improve-realtime-voice-latency` shipped streaming PCM and a custom Fish TTS adapter, real-hardware testing on the local stack still measures **4.5–10 s** from end-of-user-speech to first audible TTS frame (see [doc/cases/06-realtime-voice-first-audio-latency.md](../../doc/cases/06-realtime-voice-first-audio-latency.md)). The two remaining bottlenecks are: (a) the agent waits for the **whole** LLM reply before issuing a TTS request, and (b) Fish Speech's `chunk_length=120` makes streaming behave like buffered synthesis for typical short replies.

## What Changes

- Stream LLM output to TTS at sentence granularity: split the assistant token stream on Chinese/English sentence terminators (`。！？!?…`) and on long-clause commas (`，,` after ≥ N chars), and dispatch each sentence as its own Fish Speech request as soon as it is complete.
- Concurrency rule: keep at most one in-flight Fish request per agent turn; subsequent sentences queue and are flushed in order so audio playback stays linear and interruptible.
- Tune `FISH_SPEECH_CHUNK_LENGTH` default from 120 to 50 (still bounded `[30, 120]`) so even single-sentence requests emit their first PCM chunk earlier.
- Preserve current rollback flag: when `AGENT_TTS_SENTENCE_STREAMING=false` the agent reverts to whole-utterance TTS, mirroring `FISH_SPEECH_FORCE_BUFFERED_TTS`.
- Extend timing markers: emit `agent.tts.sentence_dispatch` (per sentence) and `agent.tts.first_sentence_audible` (turn-level) so the debug harness can assert latency per sentence and per turn.
- Update [doc/cases/06-realtime-voice-first-audio-latency.md](../../doc/cases/06-realtime-voice-first-audio-latency.md) with before/after numbers after implementation.

## Capabilities

### New Capabilities

(none — this change refines existing capabilities)

### Modified Capabilities

- `livekit-agent`: TTS pipeline becomes sentence-streaming. Existing requirement "TTS plugin wiring" is unchanged; a new requirement covers sentence-level dispatch, ordered playback, and rollback flag.
- `fish-speech-api`: Default `chunk_length` lowered and bounds documented as configuration contract; behavior of `POST /v1/audio/speech` is otherwise unchanged.
- `realtime-voice-latency`: First-audible budget tightened for short Chinese replies (≤ 30 chars total) to ≤ 3.5 s on the reference RTX 3060 stack.

## Impact

- `services/agent/src/plugins/fish-tts.ts` — sentence dispatcher, per-sentence timing, ordered queue, rollback flag.
- `services/agent/src/agent.ts` — wire the LLM token stream into the dispatcher; do not change instructions.
- `services/agent/src/__tests__/` — unit tests for sentence splitting, ordered dispatch, rollback flag, timing-marker emission.
- `services/fish-speech-api/src/tts.py` — default `chunk_length=50`, keep clamp `[30, 120]`; tests for new default and clamp.
- `.env.example`, `docker-compose.yml`, `docker-compose.prod.yml` — `FISH_SPEECH_CHUNK_LENGTH` default and new `AGENT_TTS_SENTENCE_STREAMING` flag.
- `doc/cases/06-realtime-voice-first-audio-latency.md` — append measured latency after rollout.
- No desktop renderer changes; no Supabase or API Gateway changes.
