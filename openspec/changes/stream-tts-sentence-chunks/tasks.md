## 1. Fish Speech default chunk length

- [ ] 1.1 Update `resolve_runtime_options()` in [`services/fish-speech-api/src/tts.py`](../../services/fish-speech-api/src/tts.py) so `chunk_length` defaults to `50` and is clamped to `[30, 120]`; update the inline comment to document the rationale.
- [ ] 1.2 Add unit tests in [`services/fish-speech-api/src/test_main.py`](../../services/fish-speech-api/src/test_main.py) covering: unset → 50, value `10` → 30, value `500` → 120, invalid `"abc"` → 50.
- [ ] 1.3 Update `.env.example`, `docker-compose.yml`, and `docker-compose.prod.yml` to document `FISH_SPEECH_CHUNK_LENGTH` default `50`.
- [ ] 1.4 Run `cd services/fish-speech-api && python3 -m pytest -q src/test_main.py` and confirm all tests pass.

## 2. Agent sentence splitter

- [ ] 2.1 Add a new file `services/agent/src/plugins/sentence-splitter.ts` exporting a `SentenceSplitter` class with `push(token: string): string[]` and `flush(): string[]` methods, returning finalized sentences in order.
- [ ] 2.2 Implement boundary rules: split on `[。．！？!?…]`, on `[，,;；]` only when buffered length ≥ 28; enforce minimum sentence length 4 chars; trim leading whitespace; preserve closing punctuation.
- [ ] 2.3 Write unit tests in `services/agent/src/__tests__/sentence-splitter.test.ts` covering: short Chinese sentence, English sentence with `?`, comma split only after long clause, residual flush, minimum-length deferral, mixed Chinese/English.

## 3. Agent TTS dispatcher

- [ ] 3.1 Refactor `FishTTSChunkedStream` in [`services/agent/src/plugins/fish-tts.ts`](../../services/agent/src/plugins/fish-tts.ts) so its `run()` consumes the input text token stream through `SentenceSplitter`, dispatching one Fish HTTP request per finalized sentence; keep at most one in-flight request via an internal FIFO queue.
- [ ] 3.2 Track `sentenceIndex` per turn; emit `agent.tts.sentence_dispatch` per finalized sentence and `agent.tts.first_sentence_audible` exactly once per turn (when sentence 0's first audio frame is queued).
- [ ] 3.3 Continue emitting per-request `agent.tts.request`, `agent.tts.first_chunk`, `agent.tts.first_audio_frame` so per-sentence latency is still attributable.
- [ ] 3.4 Read `AGENT_TTS_SENTENCE_STREAMING` (default `true`); when `false`, buffer the entire LLM stream and issue exactly one Fish request per turn while still emitting `agent.tts.first_sentence_audible`.
- [ ] 3.5 Write unit tests in `services/agent/src/__tests__/fish-tts.test.ts` covering: two-sentence reply produces two ordered Fish requests; rollback flag produces one request; `first_sentence_audible` fires exactly once; `sentence_dispatch` payload includes `sentenceIndex` and `charLength`.

## 4. Configuration & docs

- [ ] 4.1 Add `AGENT_TTS_SENTENCE_STREAMING=true` to `.env.example` and to `docker-compose.yml` / `docker-compose.prod.yml` `agent` service environment block.
- [ ] 4.2 Update [doc/cases/06-realtime-voice-first-audio-latency.md](../../doc/cases/06-realtime-voice-first-audio-latency.md) "What remains" section to reference this change name once landed.
- [ ] 4.3 Update repo memory `/memories/repo/voiceagent-gpu-services.md` (or successor) with: `FISH_SPEECH_CHUNK_LENGTH` default 50, `AGENT_TTS_SENTENCE_STREAMING` default true, and the rule "do not parallelize Fish requests; ordered FIFO only".

## 5. Validation & finalization

- [ ] 5.1 Run `pnpm --filter @voiceagent/agent test` and confirm all tests pass.
- [ ] 5.2 Run `pnpm --filter @voiceagent/agent build` to confirm the agent compiles.
- [ ] 5.3 Run `openspec validate stream-tts-sentence-chunks --strict` and resolve any issues.
- [ ] 5.4 Rebuild and restart `agent` and `fish-speech-api` containers, then run a 5-turn debug E2E mirroring the case 06 baseline; record `agent.tts.first_sentence_audible` for each turn.
- [ ] 5.5 Append before/after numbers to [doc/cases/06-realtime-voice-first-audio-latency.md](../../doc/cases/06-realtime-voice-first-audio-latency.md); confirm short-reply turns meet the 3500 ms budget.
- [ ] 5.6 Manually validate with developer voice hardware: confirm first-sentence audible feels under 3.5 s and there are no audible reordering or clipping artifacts.
- [ ] 5.7 Commit as `feat(voice): stream TTS at sentence boundaries with tuned fish chunk_length`.
