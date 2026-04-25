# doc/06-desktop.md — Desktop App (Electron 33 + electron-vite)

> AI Coding Tool:
> - Scaffold with: `npx create-electron-vite desktop -- --template react-ts`
> - Then add dependencies below. Do NOT build from scratch.
> - Main process: Node.js APIs OK. Renderer process: browser APIs only. No exceptions.
> - Security: `nodeIntegration: false`, `contextIsolation: true` always.

---

## Additional Dependencies

```json
{
  "dependencies": {
    "livekit-client": "^2.5.0",
    "@livekit/components-react": "^2.6.0",
    "zustand": "^5.0.0",
    "@tanstack/react-query": "^5.60.0",
    "zod": "^3.23.0",
    "electron-store": "^10.0.0",
    "electron-log": "^5.2.0",
    "electron-updater": "^6.3.0",
    "chokidar": "^4.0.0",
    "glob": "^11.0.0",
    "better-sqlite3": "^11.3.0",
    "@voiceagent/shared-types": "workspace:*",
    "@voiceagent/livekit-utils": "workspace:*",
    "@voiceagent/voice-protocol": "workspace:*"
  }
}
```

## Directory Structure

```
apps/desktop/
├── electron/
│   ├── main/
│   │   ├── index.ts             # App lifecycle, BrowserWindow, IPC registration
│   │   ├── device.ts            # Generate + persist stable deviceId
│   │   ├── livekit.manager.ts   # Persistent LiveKit room (main process)
│   │   ├── ipc.ts               # All IPC handler registrations
│   │   ├── tool.executor.ts     # Safe local tool execution
│   │   └── bridge.handler.ts    # Incoming bridge call management
│   └── preload/
│       ├── index.ts             # contextBridge.exposeInMainWorld
│       └── api.d.ts             # Type declarations for window.electronAPI
├── src/
│   ├── App.tsx
│   ├── pages/
│   │   ├── Dashboard.tsx        # Status, session history
│   │   ├── VoiceSession.tsx     # Active AI session
│   │   └── IncomingCall.tsx     # Bridge call notification
│   ├── hooks/
│   │   ├── useDesktopSession.ts # Via window.electronAPI IPC
│   │   └── useBridgeIncoming.ts # IPC event listener
│   └── components/
│       ├── ConnectionStatus.tsx
│       └── ToolCallLog.tsx
├── electron.vite.config.ts
└── package.json
```

## [SPEC] IPC Channels

All channels defined as string constants in `packages/shared-types/src/constants.ts`:

```typescript
// IPC channel constants
export const IPC = {
  // Voice
  VOICE_START: 'voice:start',
  VOICE_END: 'voice:end',
  VOICE_STATUS: 'voice:status',
  // Device
  DEVICE_GET_ID: 'device:get-id',
  DEVICE_REGISTER: 'device:register',
  // Bridge
  BRIDGE_INCOMING: 'bridge:incoming',       // main → renderer (event)
  BRIDGE_ACCEPT: 'bridge:accept',
  BRIDGE_REJECT: 'bridge:reject',
  BRIDGE_END: 'bridge:end',
  // Tools
  TOOL_LIST: 'tool:list',
  TOOL_EXECUTE: 'tool:execute',
  TOOL_CONFIRM: 'tool:confirm',             // renderer → main: user confirmed
  // Workspace
  WORKSPACE_LIST: 'workspace:list',
  WORKSPACE_READ: 'workspace:read',
  WORKSPACE_SEARCH: 'workspace:search',
} as const
```

## [SPEC] Tool Executor Security Rules

In `electron/main/tool.executor.ts`:

1. All file operations must resolve paths against `WORKSPACE_ROOT` env var
2. Reject any path containing `..` after resolution
3. `desktop_write_file` and `desktop_run_llm_on_file` MUST call `dialog.showMessageBox()` and wait for user confirmation before executing
4. Log all tool executions to `electron-log` with timestamp, tool name, params (redact file contents)
5. Store last 100 tool executions in `better-sqlite3` local DB for display in `ToolCallLog`

## [SPEC] Persistent LiveKit Room

`electron/main/livekit.manager.ts`:
- On app `ready`, connect to room `desktop:{deviceId}` using token from API Gateway
- If connection drops, retry with exponential backoff (1s, 2s, 4s, 8s, max 30s)
- Listen for `DataReceived` events → parse as `BridgeMessage` via voice-protocol Zod schema
- Forward `bridge:call-request` to renderer via `BRIDGE_INCOMING` IPC event
- The LiveKit room runs in the **main process** — not the renderer
