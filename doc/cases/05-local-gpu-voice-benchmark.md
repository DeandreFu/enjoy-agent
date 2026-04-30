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

FISH_SPEECH_MAX_NEW_TOKENS=128
FISH_SPEECH_CHUNK_LENGTH=120
FISH_SPEECH_TOP_P=0.7
FISH_SPEECH_REPETITION_PENALTY=1.2
FISH_SPEECH_TEMPERATURE=0.45
FISH_SPEECH_SEED=42
FISH_SPEECH_COMPILE=false
FISH_SPEECH_REFERENCE_TEXT=你好，这是我的声音。
```

Rationale:

- `float16` keeps Whisper quality higher than `int8` while fitting comfortably in 12GB.
- `beam_size=5` is the quality baseline for short Chinese commands; raise only when latency budget allows.
- `WHISPER_VAD_FILTER=false` avoids double-VAD clipping because the LiveKit agent already segments speech with Silero VAD.
- Fish Speech uses lower temperature and fixed seed to reduce voice drift between short responses.
- `max_new_tokens=128` prevents short answers from spending time sampling an oversized tail.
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

## Boundary Notes

- If Fish Speech latency jumps to tens of seconds, first verify container CUDA: `docker compose exec -T fish-speech-api nvidia-smi`.
- If Whisper or Fish health reports `vram_mb: 0`, the service is not using CUDA even if the host GPU is healthy.
- If VRAM becomes tight, relax Whisper in this order: `int8_float16`, then `int8`, then reduce `WHISPER_BEAM_SIZE`.
- If TTS sounds unstable, lower `FISH_SPEECH_TEMPERATURE` toward `0.3`; if it sounds dull or clipped, raise toward `0.6` and increase `FISH_SPEECH_MAX_NEW_TOKENS`.
- If closed-loop benchmark recall is poor with `voice=default`, add a real reference voice; the model directory currently has no bundled voice reference, and no-reference synthesis is the main stability boundary.
- `FISH_SPEECH_COMPILE=true` may improve repeated-call throughput after warmup, but it increases startup time and can consume extra VRAM. Benchmark it separately before treating it as default.
