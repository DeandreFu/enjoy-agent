# Local RTX 3060 Voice Benchmark

This project targets a practical local baseline for one NVIDIA RTX 3060 12GB:

- Whisper runs `large-v3` on CUDA with `float16` compute by default.
- Fish Speech runs on CUDA with a short interactive response profile.
- The agent still uses hosted or configured LLMs, so this benchmark isolates STT/TTS and GPU pressure.

## Default 12GB Profile

```env
WHISPER_COMPUTE_TYPE=float16
WHISPER_BEAM_SIZE=5
WHISPER_VAD_FILTER=false
WHISPER_CPU_THREADS=4
WHISPER_NUM_WORKERS=1

# Fish acoustic token budget; keep >=96 to avoid clipped audio.
FISH_SPEECH_MAX_NEW_TOKENS=128
FISH_SPEECH_CHUNK_LENGTH=120
FISH_SPEECH_TOP_P=0.7
FISH_SPEECH_REPETITION_PENALTY=1.2
FISH_SPEECH_TEMPERATURE=0.45
FISH_SPEECH_SEED=42
FISH_SPEECH_COMPILE=false
FISH_SPEECH_FORCE_BUFFERED_TTS=false
FISH_SPEECH_REFERENCE_TEXT=你好，这是我的声音。
```

Rationale:

- `float16` keeps Whisper quality higher than `int8` while fitting comfortably in 12GB.
- `beam_size=5` is the quality baseline for short Chinese commands; raise only when latency budget allows.
- `WHISPER_VAD_FILTER=false` avoids double-VAD clipping because the LiveKit agent already segments speech with Silero VAD.
- Fish Speech uses lower temperature and fixed seed to reduce voice drift between short responses.
- `max_new_tokens` is a Fish Speech acoustic-token budget, not a text-length control. Keep it at least `96`; lower values such as `32` can clip even short spoken replies. Bound spoken response length in the agent/tool prompt instead.
- For stable timbre, place a reference voice at `/home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models/fish-speech/voices/<voice>.wav` and matching `<voice>.txt`, then set `AGENT_TTS_VOICE=<voice>`.

## Benchmark

```bash
pnpm voice:bench
```

For recognition quality, pass a real recorded command:

```bash
VOICE_BENCH_AUDIO=/absolute/path/to/command.wav pnpm voice:bench
```

The output includes service health, runtime options, STT/TTS latency, response size, and `nvidia-smi` snapshots before and after the run.
It also prints `voice.latency.milestones` with the perceived-latency fields used by debug runs: user speech end, first UI feedback, assistant speaking start, first TTS chunk, and first renderer playback. Fields that are not observable in the standalone service benchmark are emitted as `null` unless passed through `VOICE_BENCH_*` environment variables.

## Current Baseline

Measured on local RTX 3060 12GB after enabling the 12GB profile:

```text
resident GPU memory: ~5.6GB / 12GB
peak benchmark GPU utilization: ~94%
fish-speech-api.tts: ~3.1s for "你好，帮我看一下桌面上的项目。"
whisper-api.stt: ~0.7s on generated TTS audio
closed-loop recall without reference voice: ~0.08
```

Interpretation: the GPU is now being exercised properly for STT/TTS, but no-reference Fish Speech output is not stable enough to use as the quality baseline. The next quality jump requires a real 5–10 second reference voice sample rather than more VRAM pressure.

## Reference Voice Check

Current reference voice:

```text
MODEL_PATH/voices/ZH_female_shaonv.wav
MODEL_PATH/voices/ZH_female_shaonv.txt
```

The WAV was normalized to 24 kHz mono PCM and the TXT sidecar was aligned to the local Whisper transcription:

```text
有一天，你会发现，那些你以为没有意义的时间，其实都在悄悄地推动你。你读过的书，
```

Measured after enabling `AGENT_TTS_VOICE=ZH_female_shaonv` and tightening Fish sampling to `top_p=0.5`, `temperature=0.3`:

```text
resident GPU memory: ~5.7GB / 12GB
peak benchmark GPU utilization: ~94-100%
fish-speech-api.tts: ~2.6-3.2s for the default Chinese command
whisper-api.stt: ~0.6-0.8s on generated TTS audio
closed-loop recall with ZH_female_shaonv: ~0.15-0.23
```

This confirms the reference is being used and the GPU path is healthy, but this specific prompt still produces unstable generated text. Save generated audio for manual listening with:

```bash
VOICE_BENCH_SAVE_DIR=.debug/voice-bench pnpm voice:bench
```

If the saved WAV sounds incorrect to a human, improve the reference voice sample/transcript. If the saved WAV sounds correct but Whisper recall is poor, tune Whisper/normalization separately.

## Buffered TTS Baseline

Measured on 2026-04-30 before enabling Fish Speech stream-first synthesis:

```text
gpu.before NVIDIA GeForce RTX 3060, 0, 5703, 12288, 20.06, 170.00
ok whisper-api.health 34ms vram=0MB runtime={"compute_type":"float16","beam_size":5,"vad_filter":false,"cpu_threads":4,"num_workers":1}
ok fish-speech-api.health 4ms vram=1578MB runtime={"max_new_tokens":128,"chunk_length":120,"top_p":0.7,"repetition_penalty":1.2,"temperature":0.45,"seed":42,"compile":false}
ok fish-speech-api.tts 2451ms voice=ZH_female_shaonv bytes=274476 header=2447ms firstChunk=2448ms contentType=audio/wav
ok whisper-api.stt 513ms confidence=0.631 recall=0.769 expected="你好，帮我看一 下桌面上的项目。" text="你好,帮我看一下图面上的相簿"
voice.latency.milestones {"userSpeechEndMs":null,"firstUiFeedbackMs":null,"assistantSpeakingStartMs":null,"firstTtsChunkMs":2447.974605,"firstRendererPlaybackMs":null}
gpu.after NVIDIA GeForce RTX 3060, 96, 5701, 12288, 103.47, 170.00
```

Desktop debug baseline: `pnpm debug:e2e` passed with run id `01KQEHC538E5EZTM0SEPF58ZB2`; the report showed `status: pass`, no failed step, zero unmatched errors, and no cookbook matches.

## Stream-First PCM Smoke

Measured on 2026-04-30 after enabling Fish Speech stream-first synthesis and rebuilding `fish-speech-api`:

```json
{
  "ok": true,
  "status": 200,
  "contentType": "audio/pcm",
  "headerMs": 34.823895,
  "firstChunkMs": 2397.257564,
  "totalMs": 2490.0567730000002,
  "bytes": 274432
}
```

The default benchmark phrase produced one useful synthesis segment, so the first PCM chunk arrived shortly before the response completed. This still verifies that the HTTP body can yield audio before final response completion; longer or multi-segment utterances should show a larger first-chunk gap.

## Agent TTS Forwarding Check

The installed `@livekit/agents-plugin-openai` TTS path requests `response_format: "pcm"`, but its `ChunkedStream.run()` reads the full response with `response.arrayBuffer()` before writing LiveKit audio frames. For Fish Speech streaming, the agent now uses a local `FishTTS` adapter that reads `response.body.getReader()` and queues `AudioFrame`s as HTTP body chunks arrive.

Verification on 2026-04-30:

```text
pnpm --filter @voiceagent/agent test           # 50 passed
pnpm --filter @voiceagent/agent type-check     # passed
pnpm debug:e2e                                 # run 01KQEJ55129GZ39F7P5NNKRCW4 passed
```

The unit test `services/agent/src/__tests__/fish-tts.test.ts` keeps the final mocked HTTP chunk blocked until after the first synthesized audio frame is observed, proving that the agent adapter can forward streamed chunks before response completion. The current debug E2E harness passed after deploying the adapter, but its scripted desktop smoke does not yet drive a real assistant speech turn, so no `agent.tts.*` marker was emitted in that run.

## Desktop Perceived-Latency Cues

The desktop renderer now emits `voice.latency.renderer_cue` through the existing `window.electronAPI.debugLog` contextBridge surface when it receives the two perceptual transition events:

```text
voice:user-state speaking -> listening     budgetMs=200 cue=user-turn-complete
voice:agent-state !speaking -> speaking    budgetMs=50  cue=assistant-start
```

The cue hook also honors `localStorage["voice:cues-muted"] === "true"`, which keeps future settings wiring simple while preserving debug telemetry.

Verification on 2026-04-30:

```text
pnpm --filter @voiceagent/desktop test:unit -- DesktopSessionContext  # 135 passed
pnpm --filter @voiceagent/desktop lint                                # passed
pnpm --filter @voiceagent/desktop build                               # passed
pnpm --filter @voiceagent/desktop exec playwright test src/e2e/floating-island.spec.ts  # 1 passed
openspec validate improve-realtime-voice-latency --strict             # valid
```

## Boundary Notes

- If Fish Speech latency jumps to tens of seconds, first verify container CUDA: `docker compose exec -T fish-speech-api nvidia-smi`.
- If Whisper or Fish health reports `vram_mb: 0`, the service is not using CUDA even if the host GPU is healthy.
- If VRAM becomes tight, relax Whisper in this order: `int8_float16`, then `int8`, then reduce `WHISPER_BEAM_SIZE`.
- Do not lower `FISH_SPEECH_MAX_NEW_TOKENS` below `96` for realtime tuning; that knob limits generated acoustic tokens and can cut speech mid-utterance. Shorten LLM/tool response text instead.
- If TTS sounds unstable, lower `FISH_SPEECH_TEMPERATURE` toward `0.3`; if it sounds dull or clipped, raise toward `0.6` and increase `FISH_SPEECH_MAX_NEW_TOKENS`.
- If closed-loop benchmark recall is poor with `voice=default`, add a real reference voice; the model directory currently has no bundled voice reference, and no-reference synthesis is the main stability boundary.
- `FISH_SPEECH_COMPILE=true` may improve repeated-call throughput after warmup, but it increases startup time and can consume extra VRAM. Benchmark it separately before treating it as default.
