# Case 06 — Real-time voice first-audio latency breakdown

> Local dev measurement on RTX 3060, 2026-04-30. Whisper + Fish Speech + GPT-4o
> via LiveKit agents 0.13. Captured after the [improve-realtime-voice-latency](../../openspec/changes/improve-realtime-voice-latency/proposal.md)
> change shipped streaming PCM, the `MAX_NEW_TOKENS=96→1024` clipping fix, and
> the [`synthesize_pcm_chunks`](../../services/fish-speech-api/src/tts.py) 44.1k→24k resample fix.

## TL;DR for AI coding agents

- The `improve-realtime-voice-latency` change made TTS streaming work, but the
  user-perceived first-audio latency is still **5~10 seconds** for short replies.
- The bottleneck is no longer Fish Speech — it is **whole-utterance LLM
  generation** plus **Fish Speech computing all acoustic tokens for the full
  reply before emitting the first PCM byte**.
- Concrete numbers and sub-stage attribution are below; do not re-run a full
  benchmark — read this report first.

## Measurement method

- Agent emits structured timing markers `agent.tts.request`,
  `agent.tts.first_chunk`, `agent.tts.first_audio_frame` from
  [`services/agent/src/plugins/fish-tts.ts`](../../services/agent/src/plugins/fish-tts.ts).
- LiveKit agent emits `starting preemptive generation` when STT delivers a final
  transcript, and `playout completed without interruption` when TTS audio
  finishes playing.
- Whisper API emits an HTTP access log per transcription.
- All times read from `docker compose logs --timestamps`.

The user-perceived "first-audio latency" is measured from
`starting preemptive generation` (LLM is handed the transcript) to
`agent.tts.first_audio_frame` (first 50ms PCM frame queued to LiveKit).

## End-to-end timing table (5 turns, real local conversation)

| #   | User said            | Reply len | LLM (s)                | Fish first-chunk (s) | First-frame (s) | Playout (s) |
| --- | -------------------- | --------- | ---------------------- | -------------------- | --------------- | ----------- |
| 1   | 嗯哼                 | 11 chars  | 2.40                   | 2.17                 | **4.57**        | 7.41        |
| 2   | 我们也想要去多一下吗 | 12 chars  | 2.51                   | 2.29                 | **4.80**        | 7.82        |
| 3   | 桌面上有几个文件     | 10 chars  | 4.18 (incl. tool call) | 1.61                 | **5.79**        | 7.79        |
| 4   | 你好                 | 9 chars   | 2.83                   | 1.52                 | **4.35**        | 6.35        |
| 5   | 你能干什么?          | 27 chars  | 1.85                   | 4.18                 | **6.03**        | 11.79       |

Whisper STT response → `starting preemptive generation` is ~5–7 ms; STT is not
the bottleneck.

## Sub-stage attribution

For short Chinese replies on this hardware:

| Stage                                                 | Typical (s) | Worst (s) |
| ----------------------------------------------------- | ----------- | --------- |
| VAD endpointing + STT                                 | 0.5–1.0     | 1.5       |
| LLM produces full reply (GPT-4o, no streaming to TTS) | 2.0–3.0     | 4.5       |
| Fish acoustic-token generation for whole reply        | 1.5–2.5     | 4.2       |
| First PCM chunk → first audio frame queued            | < 0.01      | 0.01      |
| LiveKit jitter buffer + render                        | 0.1–0.3     | 0.4       |
| **User-perceived first audible**                      | **4.5–7**   | **10**    |

Fish Speech generation rate is consistent at ~30 acoustic tokens/sec on the 3060. Each Chinese character costs roughly 5~6 acoustic tokens, so first-chunk
time scales linearly with reply length: ~150 ms/char.

## Why TTS is still slow even with streaming PCM

Two compounding effects:

1. **Whole-utterance LLM**: the agent passes the entire LLM response to Fish in
   one HTTP POST. The TTS request fires only after the LLM finished writing the
   final character. A 27-char reply spends ~4.2 s in fish before the first byte
   leaves the server.
2. **`FISH_SPEECH_CHUNK_LENGTH=120` (characters)**: Fish's streaming mode emits
   PCM chunks per internal sentence chunk; with chunk length 120 a normal short
   reply is one chunk, so streaming behaves like buffered synthesis.

These two together mean the OpenAI-PCM streaming we added in
`improve-realtime-voice-latency` is correct but barely visible to the user.

## What is already fixed (do not redo)

- ✅ Streaming PCM/WAV in [`services/fish-speech-api/src/tts.py`](../../services/fish-speech-api/src/tts.py)
  with the `FISH_SPEECH_FORCE_BUFFERED_TTS` rollback flag.
- ✅ Custom `FishTTS` adapter in [`services/agent/src/plugins/fish-tts.ts`](../../services/agent/src/plugins/fish-tts.ts)
  reading `response.body` chunks into LiveKit `AudioFrame`s.
- ✅ Acoustic token clamp `MIN=96, MAX=1024`. Local `.env` uses `1024`.
  **Never** drop this below 96 to "shorten replies"; it is an acoustic-token
  budget, not a text-length controller.
- ✅ `ZH_female_shaonv.txt` reference text aligned with the 8 s reference WAV
  (single sentence, no whisper-hallucinated duplication).
- ✅ Streaming PCM resample 44.1 kHz → 24 kHz inside `synthesize_pcm_chunks`.
  Without this, the agent's `AudioByteStream(24000, ...)` plays Fish output at
  ~5.4 semitones below pitch (female voice sounding male).
- ✅ Desktop renderer cue telemetry: 200 ms user-turn cue, 50 ms assistant-start
  cue. UI feedback already happens within budget.

## What remains — the next change

See OpenSpec change [`stream-tts-sentence-chunks`](../../openspec/changes/stream-tts-sentence-chunks/proposal.md).

Two coupled levers that together should pull first-audio latency down to
~2–3 s for short Chinese replies:

1. **Sentence-level streaming on the agent side**: split the LLM token stream
   on Chinese/English sentence terminators (`。！？…!?` and `, ，` for long
   clauses ≥ N chars) and dispatch each sentence as a separate TTS request as
   soon as it is complete. The first sentence is usually 4–10 chars.
2. **`FISH_SPEECH_CHUNK_LENGTH` tuning**: drop from 120 to ~30–50 so even when
   a sentence is sent whole, Fish emits its first internal PCM chunk earlier.

Both must ship together. Doing only (2) without (1) still waits for the full
LLM reply; doing only (1) without (2) still has Fish wait on its own internal
chunking before emitting bytes.

## What you should NOT do

- Do not re-tune `FISH_SPEECH_MAX_NEW_TOKENS` for latency. It controls
  acoustic-token budget per chunk, not text length. Values < 96 cut speech.
- Do not switch off streaming via `FISH_SPEECH_FORCE_BUFFERED_TTS=true` to
  "test cleanly" — that masks the streaming code path entirely.
- Do not wire LLM partial outputs straight into Fish character by character.
  Fish needs at least a clause boundary to produce intelligible prosody.
- Do not re-record `ZH_female_shaonv.wav` to chase quality before the streaming
  pipeline lands. Sample-rate/sidecar correctness already passed listening test.

## Files of record

- [`services/fish-speech-api/src/tts.py`](../../services/fish-speech-api/src/tts.py)
- [`services/fish-speech-api/src/main.py`](../../services/fish-speech-api/src/main.py)
- [`services/agent/src/plugins/fish-tts.ts`](../../services/agent/src/plugins/fish-tts.ts)
- [`services/agent/src/agent.ts`](../../services/agent/src/agent.ts)
- [`apps/desktop-app/src/contexts/DesktopSessionContext.tsx`](../../apps/desktop-app/src/contexts/DesktopSessionContext.tsx)
