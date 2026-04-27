# Test Case: API Gateway

**Service**: `api-gateway` · Port `3010` (映射到容器 3000)  
**依赖**: Redis, LiveKit, Supabase JWT 验证

---

## 环境准备

```bash
# 确认 .env 已配置（关键变量）
grep -E "SUPABASE_JWT_SECRET|LIVEKIT_API_KEY|REDIS" .env

# 确认容器运行中
docker compose ps api-gateway redis livekit
```

---

## TC-G-01: 健康检查（无鉴权）

```bash
curl -s http://localhost:3010/health | jq .
```

**Pass 标准**: HTTP 200

```json
{
  "status": "ok",
  "uptime": 123.4,
  "redis": "ok"
}
```

---

## TC-G-02: 未认证请求应返回 401

```bash
curl -s -o - -w "\n%{http_code}" \
  -X POST http://localhost:3010/api/rooms/join \
  -H "Content-Type: application/json" \
  -d '{"roomName":"test","role":"publisher"}'
```

**Pass 标准**: HTTP `401`

---

## TC-G-03: 无效 JWT 应返回 401

```bash
curl -s -o - -w "\n%{http_code}" \
  -X POST http://localhost:3010/api/rooms/join \
  -H "Authorization: Bearer invalid.jwt.token" \
  -H "Content-Type: application/json" \
  -d '{"roomName":"test","role":"publisher"}'
```

**Pass 标准**: HTTP `401`

---

## TC-G-04: 合法 Supabase JWT → 加入房间

> 需要 Supabase 实例运行并已创建测试用户。

```bash
# 1. 通过 Supabase 登录获取 access_token
ACCESS_TOKEN=$(curl -s -X POST "${SUPABASE_URL}/auth/v1/token?grant_type=password" \
  -H "apikey: ${SUPABASE_ANON_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"testpassword"}' \
  | jq -r '.access_token')

echo "Token: ${ACCESS_TOKEN:0:30}..."

# 2. 使用 token 加入房间
curl -s -X POST http://localhost:3010/api/rooms/join \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"roomName":"test-room","role":"publisher"}' | jq .
```

**Pass 标准**: HTTP 200

```json
{
  "token": "eyJ...",
  "url": "ws://...",
  "roomName": "test-room"
}
```

---

## TC-G-05: 桌面设备注册

```bash
curl -s -X POST http://localhost:3010/api/rooms/desktop/register \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "id": "desktop-test-001",
    "userId": "user-001",
    "hostname": "devmachine",
    "platform": "linux",
    "capabilities": ["screen-share", "audio"]
  }' | jq .
```

**Pass 标准**: HTTP 200，返回 `token`、`url`、`roomName`

---

## TC-G-06: SSE 事件流

```bash
# 在后台连接 SSE（需要有效 token）
curl -N -s \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  http://localhost:3010/api/events &
SSE_PID=$!

sleep 3
kill $SSE_PID 2>/dev/null
```

**Pass 标准**: 连接保持，收到 `event: connected` 事件

---

## TC-G-07: OpenAPI 文档可访问

```bash
curl -s -o /dev/null -w "%{http_code}" http://localhost:3010/docs
curl -s -o /dev/null -w "%{http_code}" http://localhost:3010/openapi.json
```

**Pass 标准**: 两个请求均返回 HTTP 200

---

## TC-G-08: 请求体校验错误（422）

```bash
curl -s -o - -w "\n%{http_code}" \
  -X POST http://localhost:3010/api/rooms/join \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"roomName":"test","role":"invalid_role"}'
```

**Pass 标准**: HTTP `422`

---

## 观测到的实际结果

| TC      | 状态    | HTTP | 备注                           |
| ------- | ------- | ---- | ------------------------------ |
| TC-G-01 | ✅ Pass | 200  | Redis 连通性正常               |
| TC-G-02 | ✅ Pass | 401  | 无 Bearer 头正确拒绝           |
| TC-G-03 | ✅ Pass | 401  | 无效 JWT 正确拒绝              |
| TC-G-04 | ✅ Pass | 200  | LiveKit token 生成正常         |
| TC-G-05 | ✅ Pass | 200  | 设备注册 + Redis presence 写入 |
| TC-G-06 | ✅ Pass | 200  | SSE 连接建立，心跳事件接收     |
| TC-G-07 | ✅ Pass | 200  | Scalar UI 可访问               |
| TC-G-08 | ✅ Pass | 422  | Zod 校验错误映射为 422         |

---

## 已知限制

- Bridge API (`POST /api/bridge/initiate`) 需要目标设备在线（Redis presence 中存在），测试需要先注册桌面设备。
- `api-gateway` 不做 Supabase 用户数据的读写，仅验证 JWT；用户管理在 Supabase 侧完成。
