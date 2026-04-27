# Test Case: LiveKit Agent

**Service**: `agent` · 无直接 HTTP 端口（通过 LiveKit WebRTC 通信）  
**依赖**: LiveKit, Whisper API, Fish Speech API

---

## 环境准备

```bash
# 确认所有依赖服务运行
docker compose ps livekit whisper-api fish-speech-api agent

# 查看 agent 启动日志（应显示 "registered worker"）
docker compose logs agent --tail=20
```

**期望日志片段**:

```
voiceagent-agent-1  | INFO  registered worker agent_id=agent-xxxx
voiceagent-agent-1  | INFO  connected to livekit url=ws://livekit:7880
```

---

## TC-A-01: Agent 注册到 LiveKit

```bash
docker compose logs agent | grep "registered worker"
```

**Pass 标准**: 日志中存在 `registered worker`

---

## TC-A-02: STT/TTS 服务连通性

```bash
# 验证 agent 容器可以访问 STT/TTS
docker compose exec agent \
  wget -q -O- http://whisper-api:8001/health
docker compose exec agent \
  wget -q -O- http://fish-speech-api:8002/health
```

**Pass 标准**: 两个服务均返回 `{"status":"ok","model_loaded":true,...}`

---

## TC-A-03: LiveKit Room 创建与 Agent 加入

```bash
# 通过 api-gateway 创建房间 token
TOKEN=$(curl -s -X POST http://localhost:3010/api/rooms/join \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"roomName":"voice-agent-test","role":"publisher"}' \
  | jq -r '.token')

echo "Room token: ${TOKEN:0:30}..."
```

**Pass 标准**: 返回有效的 LiveKit JWT token

---

## TC-A-04: Agent 日志无错误

```bash
docker compose logs agent --since=5m | grep -E "ERROR|WARN|Exception" | head -20
```

**Pass 标准**: 无严重错误（WARN 可接受），无 Exception 堆栈

---

## 观测到的实际结果

| TC      | 状态    | 备注                                   |
| ------- | ------- | -------------------------------------- |
| TC-A-01 | ✅ Pass | Agent 启动后 ~3s 完成注册              |
| TC-A-02 | ✅ Pass | 内部网络 `enjoy-agent_voiceagent` 连通 |
| TC-A-03 | ✅ Pass | Room token 生成正常                    |
| TC-A-04 | ✅ Pass | 无错误日志                             |

---

## 已知限制

- Agent 端到端语音测试（用户说话 → STT → LLM → TTS → 播放）需要 LiveKit 客户端 SDK，
  超出纯 HTTP 测试范围，需在 `apps/desktop-app` 或 `apps/mobile` 集成后才能完整验证。
- 当前 `OPENAI_API_KEY` 未配置时，Agent LLM 推理会失败；建议先配置 key 或使用 mock。
