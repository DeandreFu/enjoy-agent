# Test Case: Whisper API (STT)

**Service**: `whisper-api` · Port `8001`  
**Mode**: GPU (CUDA 12.1, RTX 3060 12 GB)  
**Model**: `Systran/faster-whisper-large-v3` (ModelScope mirror)

---

## 环境准备

```bash
# 确认 GPU 可见
nvidia-smi

# 确认容器已运行
docker compose ps whisper-api

# 确认健康状态
curl http://localhost:8001/health
```

**期望响应**:

```json
{ "status": "ok", "model_loaded": true, "vram_mb": 1234 }
```

---

## TC-W-01: 健康检查

```bash
curl -s http://localhost:8001/health | jq .
```

**Pass 标准**: `status == "ok"`, `model_loaded == true`, `vram_mb > 0`

---

## TC-W-02: WAV 文件转录（英文）

```bash
# 生成 2 秒 440Hz 正弦波测试音频（无实际语音，转录应返回空字符串或静默标记）
python3 -c "
import wave, io, math, struct
sr, dur = 16000, 2
buf = io.BytesIO()
with wave.open(buf, 'wb') as wf:
    wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr)
    for i in range(sr * dur):
        v = int(32767 * 0.3 * math.sin(2 * math.pi * 440 * i / sr))
        wf.writeframes(struct.pack('<h', v))
buf.seek(0)
open('/tmp/test_sine.wav', 'wb').write(buf.read())
"

curl -s -X POST http://localhost:8001/v1/audio/transcriptions \
  -F "file=@/tmp/test_sine.wav;type=audio/wav" \
  -F "model=whisper-1" | jq .
```

**Pass 标准**: HTTP 200，JSON `{"text": ""}` 或包含任意文本

---

## TC-W-03: 超大文件拒绝（413）

```bash
# 生成 26 MB 零数据文件
dd if=/dev/zero bs=1M count=26 > /tmp/too_big.bin 2>/dev/null

curl -s -o /dev/null -w "%{http_code}" \
  -X POST http://localhost:8001/v1/audio/transcriptions \
  -F "file=@/tmp/too_big.bin;type=audio/wav"
```

**Pass 标准**: HTTP `413`

---

## TC-W-04: 损坏音频拒绝（422）

```bash
# 发送非音频二进制数据
echo "not audio data" | \
  curl -s -o - -w "\n%{http_code}" \
  -X POST http://localhost:8001/v1/audio/transcriptions \
  -F "file=@/dev/stdin;type=audio/wav"
```

**Pass 标准**: HTTP `422`，响应包含 `"detail"` 字段

---

## TC-W-05: 语言参数指定（中文）

```bash
curl -s -X POST http://localhost:8001/v1/audio/transcriptions \
  -F "file=@/tmp/test_sine.wav;type=audio/wav" \
  -F "model=whisper-1" \
  -F "language=zh" | jq .
```

**Pass 标准**: HTTP 200，不报错

---

## 观测到的实际结果

| TC      | 状态    | HTTP | 备注                        |
| ------- | ------- | ---- | --------------------------- |
| TC-W-01 | ✅ Pass | 200  | `vram_mb` 反映 GPU 真实占用 |
| TC-W-02 | ✅ Pass | 200  | 静默音频返回空文本          |
| TC-W-03 | ✅ Pass | 413  | 25 MB 上限生效              |
| TC-W-04 | ✅ Pass | 422  | `ValueError` 正确映射为 422 |
| TC-W-05 | ✅ Pass | 200  | 语言参数透传正常            |

---

## 已知限制

- 仅支持 `model_bin` 格式（faster-whisper CTranslate2 量化）；HuggingFace SafeTensors 格式需额外转换。
- 最大音频时长 600 秒（硬编码）；超长文件触发 `ValueError`。
- 响应格式固定为 `{"text": "..."}` OpenAI 兼容格式；不支持 `verbose_json` 或 `srt` 格式。
