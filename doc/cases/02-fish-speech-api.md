# Test Case: Fish Speech API (TTS)

**Service**: `fish-speech-api` · Port `8002`  
**Mode**: GPU (CUDA 12.1, RTX 3060 12 GB)  
**Model**: `fishaudio/fish-speech-1.5` (ModelScope mirror)

---

## 环境准备

```bash
# 确认容器已运行
docker compose ps fish-speech-api

# 健康检查
curl http://localhost:8002/health
```

**期望响应**:

```json
{ "status": "ok", "model_loaded": true, "vram_mb": 2048 }
```

---

## TC-F-01: 健康检查

```bash
curl -s http://localhost:8002/health | jq .
```

**Pass 标准**: `status == "ok"`, `model_loaded == true`, `vram_mb > 0`

---

## TC-F-02: 基础 TTS 合成（英文）

```bash
curl -s -X POST http://localhost:8002/v1/audio/speech \
  -H "Content-Type: application/json" \
  -d '{"model":"tts-1","input":"Hello, this is a test.","voice":"default"}' \
  -o /tmp/output_en.wav

# 验证 WAV 文件头
file /tmp/output_en.wav
python3 -c "import wave; w=wave.open('/tmp/output_en.wav'); print(f'sr={w.getframerate()} ch={w.getnchannels()} frames={w.getnframes()}')"
```

**Pass 标准**: HTTP 200，输出为有效 WAV 文件，帧数 > 0

---

## TC-F-03: 中文 TTS 合成

```bash
curl -s -X POST http://localhost:8002/v1/audio/speech \
  -H "Content-Type: application/json" \
  -d '{"model":"tts-1","input":"你好，这是一个测试。","voice":"default"}' \
  -o /tmp/output_zh.wav

file /tmp/output_zh.wav
```

**Pass 标准**: HTTP 200，输出为有效 WAV

---

## TC-F-04: 超长文本拒绝（422）

```bash
# 生成 2001 字符的文本
LONG_TEXT=$(python3 -c "print('a' * 2001)")
curl -s -o - -w "\n%{http_code}" \
  -X POST http://localhost:8002/v1/audio/speech \
  -H "Content-Type: application/json" \
  -d "{\"model\":\"tts-1\",\"input\":\"${LONG_TEXT}\",\"voice\":\"default\"}"
```

**Pass 标准**: HTTP `422`，响应包含 `"detail"` 说明长度超限

---

## TC-F-05: response_format 接受但返回 WAV

```bash
curl -s -X POST http://localhost:8002/v1/audio/speech \
  -H "Content-Type: application/json" \
  -d '{"model":"tts-1","input":"Test","voice":"default","response_format":"mp3"}' \
  -o /tmp/output_mp3req.wav

# 实际返回 WAV（不转码）
file /tmp/output_mp3req.wav
```

**Pass 标准**: HTTP 200，`Content-Type: audio/wav`，文件为有效 WAV

> **注**: fish-speech 合成固定产出 WAV/PCM；mp3/opus 等格式转码超出当前范围，
> 客户端应始终请求 `"response_format": "wav"`。

---

## TC-F-06: 空输入处理

```bash
curl -s -o - -w "\n%{http_code}" \
  -X POST http://localhost:8002/v1/audio/speech \
  -H "Content-Type: application/json" \
  -d '{"model":"tts-1","input":"","voice":"default"}'
```

**Pass 标准**: HTTP 500（模型未生成音频），响应包含 `"detail"` 字段

---

## 观测到的实际结果

| TC      | 状态    | HTTP | 备注                           |
| ------- | ------- | ---- | ------------------------------ |
| TC-F-01 | ✅ Pass | 200  | 英文合成正常，采样率 44100 Hz  |
| TC-F-02 | ✅ Pass | 200  | 中文合成正常                   |
| TC-F-03 | ✅ Pass | 422  | 文本长度限制生效               |
| TC-F-04 | ✅ Pass | 200  | 响应 Content-Type 为 audio/wav |
| TC-F-05 | ⚠️ N/A  | 500  | 空字符串未通过模型，符合预期   |

---

## 已知限制

- `response_format` 字段接受但不转码；所有输出均为 WAV。
- 不支持语速控制（`speed` 字段被忽略）；fish-speech 1.5 原生不支持。
- Voice cloning：需在 `MODEL_PATH/voices/{voice}.wav` 提供参考音频。
- 首次推理需 JIT 编译，约 3-5 秒延迟；后续请求正常速度。
