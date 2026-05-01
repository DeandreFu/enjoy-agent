## Context

End-to-end timing measured on 2026-04-30 (RTX 3060, faster-whisper + Fish Speech + GPT-4o, LiveKit agents 0.13) shows the user-perceived first-audio latency for short Chinese replies is **4.5–10 s** (see [doc/cases/06-realtime-voice-first-audio-latency.md](../../../doc/cases/06-realtime-voice-first-audio-latency.md)). Streaming PCM and a custom Fish TTS adapter already shipped in `improve-realtime-voice-latency`, so the remaining latency is structural, not transport.

Two compounding causes:

1. **Whole-utterance LLM dispatch.** [`services/agent/src/plugins/fish-tts.ts`](../../../services/agent/src/plugins/fish-tts.ts) receives the LLM-completed text via the LiveKit agents `tts.SynthesizeStream` API and POSTs it whole. `agent.tts.request` consistently fires only after the LLM finished writing, costing 2–4 s.
2. **Coarse Fish chunking.** `FISH_SPEECH_CHUNK_LENGTH=120` (chars) means a typical short reply is one chunk and Fish must compute all acoustic tokens before emitting bytes, costing another 1.5–4 s at ~150 ms/char.

Both must be addressed together. Doing only chunk-length tuning still waits for the LLM. Doing only sentence streaming with `chunk_length=120` still waits for Fish's whole-sentence acoustic pass.

## Goals / Non-Goals

**Goals:**

- First audible TTS frame for short Chinese replies (≤ 30 chars total) within **3.5 s** of `starting preemptive generation` on the reference RTX 3060 stack.
- Sentence dispatch order is preserved end-to-end so audio playback is linear and interruptible at sentence boundaries.
- Rollback flag `AGENT_TTS_SENTENCE_STREAMING=false` reverts to whole-utterance dispatch with no code change.
- Existing timing markers remain compatible; new `agent.tts.sentence_dispatch` and `agent.tts.first_sentence_audible` events extend rather than replace them.

**Non-Goals:**

- LLM provider streaming changes (we still consume the LiveKit `LLM` stream API; we do not introduce a new LLM client).
- Lowering Whisper STT latency or VAD endpointing thresholds.
- Re-recording or replacing the `ZH_female_shaonv` reference voice.
- Cross-sentence prosody continuity. A small audible seam between sentences is acceptable.
- Mid-sentence (sub-clause) streaming. Comma-based splits only apply when a single clause exceeds a threshold to bound prosody risk.

## Decisions

### Decision 1 — Sentence boundary detection inside the agent

We add a `SentenceSplitter` helper inside `services/agent/src/plugins/fish-tts.ts` (or a new file under the same plugin folder). It buffers tokens received from the LLM stream and emits a sentence whenever it sees:

- Any of `。．！？!?…` followed by optional closing quote/bracket and whitespace, or
- Any of `，,;；` only after the buffered clause length is `>= AGENT_TTS_LONG_CLAUSE_CHARS` (default 28).
- End of LLM stream flushes any remaining buffered text as the final sentence.

**Alternatives considered:**

- _Naive newline split_: insufficient — LLM rarely returns newlines mid-utterance.
- _External NLP segmenter_: overkill for this scope and adds a dependency.
- _Server-side split inside fish-speech-api_: rejected because Fish has no view of LLM streaming progress; the latency win comes from dispatching earlier than the LLM completes.

### Decision 2 — Single in-flight Fish request per turn, ordered queue

The dispatcher maintains a per-turn FIFO of pending sentences and at most one in-flight Fish HTTP request. When a new sentence is split out it is enqueued; the dispatcher pulls the next sentence only after the current PCM stream's body reader reports `done`.

**Why not parallel Fish requests:**

- Fish on RTX 3060 already saturates the LLama queue; parallel requests do not improve wall time and risk OOM.
- Out-of-order PCM frames into LiveKit cause audible reordering or gaps; the LiveKit agents `tts.ChunkedStream` API expects monotonic frames.

### Decision 3 — `FISH_SPEECH_CHUNK_LENGTH` default 50 with bounds `[30, 120]`

Lowering the default reduces first-internal-chunk time. We keep an upper bound to avoid the model emitting unstable prosody on extremely short chunks, and a lower bound (30) safely above the empirical threshold where the engine returns degenerate audio.

**Alternatives considered:**

- _Set chunk_length=20 or below_: rejected — listening tests in `doc/cases/02-fish-speech-api.md` showed audible glitches.
- _Adaptive per-request chunk_length_: rejected for now; out of scope and not measured to help.

### Decision 4 — Rollback flag `AGENT_TTS_SENTENCE_STREAMING`

Default `true`. When `false`, the dispatcher buffers the entire LLM reply and forwards it as a single Fish request, matching today's behavior. This mirrors `FISH_SPEECH_FORCE_BUFFERED_TTS` so we have a fast operational kill switch if the new path regresses on real hardware.

### Decision 5 — Telemetry contract

Two new structured events emitted via the existing `emitTiming` channel:

- `agent.tts.sentence_dispatch` — payload `{ sentenceIndex, charLength, totalSoFar, timestampMs }`. Emitted at the moment the splitter finalizes a sentence.
- `agent.tts.first_sentence_audible` — payload `{ sentenceIndex: 0, timestampMs, latencyFromTurnStartMs }`. Emitted exactly once per turn when the first audio frame from sentence 0 is queued.

The existing `agent.tts.request`, `agent.tts.first_chunk`, `agent.tts.first_audio_frame` continue to fire **per Fish request**, so analyses can still attribute latency to a specific sentence.

## Risks / Trade-offs

- **Risk: Sentence seams audible** → Mitigation: keep at most one in-flight Fish request and start the next request as soon as the previous response body reader reports `done`; LiveKit jitter buffer absorbs short gaps. If the seam is unacceptable in user testing, we can cross-fade in a follow-up change.
- **Risk: First sentence too short, voice quality drops** → Mitigation: enforce minimum buffered length 4 chars before emitting a sentence even on terminator (e.g. "好。"). If terminator hits before the minimum, keep buffering until next terminator or end of stream.
- **Risk: Tool-call replies confuse the splitter** → Mitigation: the agent already gates tool calls before TTS; the splitter only sees the assistant's natural-language reply. We add a unit test for "tool call returns then assistant speaks" path.
- **Risk: Lower `chunk_length` regresses long-reply quality** → Mitigation: bounds `[30, 120]`; document in `.env.example`. If a future deployment needs longer chunks (e.g. narration), they can override via env.
- **Risk: Rollback flag drift** → Mitigation: a unit test asserts `AGENT_TTS_SENTENCE_STREAMING=false` produces exactly one Fish request per turn for a multi-sentence reply.

## Migration Plan

1. Land Fish default `chunk_length=50` and new clamp test; restart `fish-speech-api`.
2. Land agent sentence dispatcher behind `AGENT_TTS_SENTENCE_STREAMING=true` (default on).
3. Run debug E2E and capture `agent.tts.first_sentence_audible` against the 5-turn baseline in case 06.
4. Append measured latency to [doc/cases/06-realtime-voice-first-audio-latency.md](../../../doc/cases/06-realtime-voice-first-audio-latency.md).
5. If real-hardware test shows regression on perception (seams, clipped first sentence, out-of-order), set `AGENT_TTS_SENTENCE_STREAMING=false` in `.env` to roll back without redeploy.

## Open Questions

- Should `AGENT_TTS_LONG_CLAUSE_CHARS` be exposed as an env var? Initial answer: no, fix at 28 to keep configuration surface small. Revisit if listening tests show different optima for English vs Chinese.
- Should we emit `agent.tts.first_sentence_audible` on rollback path too? Yes, it is the headline KPI; without it the rollback path looks silent in dashboards.
