# VoiceAgent 集成指南

> **面向 AI Coding 工具友好** — 每节包含可直接使用的代码片段。

本文档说明 `apps/mobile`（React Native / Expo）和 `apps/desktop-app`（Electron）
如何与所有基础服务集成。

---

## 架构总览

```
Client App ──Supabase JWT──▶ API Gateway (:3010)
                                    │
                   ┌────────────────┴────────────────┐
                   │                                 │
             LiveKit Token                   Redis Presence
                   │
          LiveKit Room (:7880)
                   │
             AI Agent Worker
            ┌──────┴──────┐
       Whisper (:8001)  Fish Speech (:8002)
```

- **Supabase**: 负责用户认证（Auth）和数据持久化（DB）
- **API Gateway**: 唯一对外 HTTP 服务；签发 LiveKit token；管理设备 presence
- **LiveKit**: 实时 WebRTC 房间；Agent 在此监听并响应语音
- **Whisper API**: 语音识别（STT）— 仅 Agent 直接调用
- **Fish Speech API**: 语音合成（TTS）— 仅 Agent 直接调用

---

## 一、认证流程

所有 API 请求均需 Supabase `access_token` 作为 Bearer token。

### 获取 access_token

```typescript
// packages/shared-types/src/auth.ts 已定义 AuthResponse 类型
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const { data, error } = await supabase.auth.signInWithPassword({
  email: "user@example.com",
  password: "password",
});

const accessToken = data.session?.access_token; // ← 用于所有 API Gateway 请求
```

### 自动刷新 token

Supabase SDK 自动处理 token 刷新。监听 session 变化：

```typescript
supabase.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
    // 更新全局 token 缓存
    store.setAccessToken(session?.access_token ?? null);
  }
});
```

---

## 二、API Gateway 接口

Base URL: `http://<server>:3010`  
所有请求头: `Authorization: Bearer <supabase_access_token>`

### 2.1 加入 LiveKit 房间

```typescript
// POST /api/rooms/join
const res = await fetch(`${API_BASE}/api/rooms/join`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    roomName: "voice-session-room",
    role: "publisher", // "publisher" | "subscriber" | "agent"
  }),
});

const { token, url, roomName } = await res.json();
// token: LiveKit JWT (有效期 1 小时)
// url: "wss://livekit-server:7880"
// roomName: 传入的房间名
```

### 2.2 注册桌面设备（Desktop App 专用）

```typescript
// POST /api/rooms/desktop/register
const res = await fetch(`${API_BASE}/api/rooms/desktop/register`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    id: "desktop-device-uuid", // 本机唯一 ID (electron: uuid())
    userId: supabaseUserId,
    hostname: os.hostname(),
    platform: process.platform, // "darwin" | "win32" | "linux"
    capabilities: ["screen-share", "audio"],
  }),
});

const { token, url, roomName } = await res.json();
// 用此 token 连接 LiveKit 桌面专属房间
```

### 2.3 发起桥接通话（Mobile App 专用）

```typescript
// POST /api/bridge/initiate — 呼叫桌面设备
const res = await fetch(`${API_BASE}/api/bridge/initiate`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    targetDeviceId: "desktop-device-uuid",
  }),
});

const { sessionId, bridgeRoomName, token } = await res.json();
// 用 token 连接 bridgeRoomName LiveKit 房间
```

### 2.4 SSE 事件流（实时通知）

```typescript
// GET /api/events — 监听设备 presence 和 bridge 事件
const evtSource = new EventSource(`${API_BASE}/api/events`, {
  headers: { Authorization: `Bearer ${accessToken}` },
});

evtSource.addEventListener("connected", (e) => {
  console.log("SSE connected:", JSON.parse(e.data));
});

evtSource.addEventListener("bridge:call-request", (e) => {
  const { sessionId, fromUserId } = JSON.parse(e.data);
  // 桌面端收到手机发起的通话请求
});

// React Native 中 EventSource 需使用 react-native-event-source 或自定义实现
```

---

## 三、LiveKit 集成

### 3.1 桌面端（Electron Renderer）

```typescript
// apps/desktop-app/src/hooks/useLiveKitRoom.ts
import { Room, RoomEvent, Track } from "livekit-client";

export function useLiveKitRoom() {
  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
  });

  const connect = async (token: string, url: string) => {
    await room.connect(url, token);

    room.on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind === Track.Kind.Audio) {
        const audioEl = track.attach();
        document.body.appendChild(audioEl);
      }
    });

    // 发布麦克风
    await room.localParticipant.setMicrophoneEnabled(true);
  };

  return { room, connect };
}
```

### 3.2 手机端（React Native）

```typescript
// apps/mobile/hooks/useVoiceSession.ts — 已有文件，参考此模式
import {
  useRoom,
  useLocalParticipant,
  AudioSession,
} from "@livekit/react-native";

// 在组件挂载时初始化音频会话
await AudioSession.startAudioSession();

const room = useRoom();
await room.connect(livekitUrl, token);
await room.localParticipant.setMicrophoneEnabled(true);
```

> **注意**: React Native 中禁止使用 `navigator.mediaDevices`；
> 仅可使用 `@livekit/react-native` 提供的 `AudioSession` API。

---

## 四、Supabase 数据库直读

客户端可直接通过 Supabase SDK 读写数据库（绕过 API Gateway）。

```typescript
// 读取用户绑定的桌面设备列表
const { data: devices } = await supabase
  .from("devices")
  .select("id, hostname, platform, last_seen_at")
  .eq("user_id", supabaseUserId);

// 监听实时更新
supabase
  .channel("devices-channel")
  .on(
    "postgres_changes",
    {
      event: "*",
      schema: "public",
      table: "devices",
      filter: `user_id=eq.${supabaseUserId}`,
    },
    (payload) => {
      console.log("Device changed:", payload);
    },
  )
  .subscribe();
```

---

## 五、端到端语音通话流程

```
Mobile/Desktop App
    │
    ├─1─▶ Supabase.signIn() → access_token
    ├─2─▶ GET /health (api-gateway)      [验证网络连通]
    ├─3─▶ POST /api/rooms/join           [获取 LiveKit token]
    ├─4─▶ room.connect(url, token)       [连接 LiveKit]
    ├─5─▶ localParticipant.setMicrophoneEnabled(true)  [开始发布音频]
    │
    │     [LiveKit Agent 自动加入房间]
    │
    ├─6─▶ [Agent 收到音频轨道]
    ├─7─▶ [Agent → POST /v1/audio/transcriptions (whisper)]
    ├─8─▶ [Agent → OpenAI Chat API (LLM)]
    ├─9─▶ [Agent → POST /v1/audio/speech (fish-speech)]
    └─10▶ [Agent 发布 TTS 音频轨道 → 客户端播放]
```

---

## 六、错误处理规范

| HTTP 状态 | 含义                | 客户端处理                                   |
| --------- | ------------------- | -------------------------------------------- |
| 200       | 成功                | 正常处理响应体                               |
| 401       | 未认证或 token 过期 | 调用 `supabase.auth.refreshSession()` 后重试 |
| 403       | 无权限              | 提示用户，不重试                             |
| 413       | 请求体过大          | 提示用户缩减内容                             |
| 422       | 请求参数错误        | 读取 `detail` 字段提示用户                   |
| 500       | 服务内部错误        | 提示稍后重试，上报错误日志                   |

---

## 七、本地开发 API 地址

```
API Gateway:    http://localhost:3010
LiveKit:        ws://localhost:7880
Whisper API:    http://localhost:8001
Fish Speech:    http://localhost:8002
```

> `.env` 文件中 `LIVEKIT_URL` 变量对于客户端连接应为 `ws://localhost:7880`（开发）
> 或 `wss://your.domain.com/livekit`（生产）。
