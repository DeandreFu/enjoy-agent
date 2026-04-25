# doc/02-monorepo.md — Monorepo Structure

> AI Coding Tool: This document defines every directory and package. Create the structure EXACTLY as shown. Do not add, remove, or rename anything.

---

## Root Structure

```
voiceagent/
├── README.md                        # Entry point (already exists)
├── doc/                             # All spec documents
├── scripts/                         # Orchestration scripts
├── package.json                     # pnpm workspace root
├── pnpm-workspace.yaml
├── turbo.json
├── tsconfig.base.json
├── .env.example
├── .gitignore
├── docker-compose.yml               # Local dev (no GPU required)
├── docker-compose.prod.yml          # Production (GPU enabled)
│
├── packages/                        # Shared, built first
│   ├── shared-types/                # All TypeScript types + constants
│   ├── voice-protocol/              # Zod schemas for DataChannel messages
│   └── livekit-utils/               # LiveKit room helpers (TS)
│
├── services/                        # Backend services
│   ├── api-gateway/                 # Fastify 5, REST + SSE
│   ├── agent/                       # @livekit/agents Node.js worker
│   ├── whisper-api/                 # Python: faster-whisper HTTP wrapper
│   └── fish-speech-api/             # Python: Fish Speech HTTP wrapper
│
└── apps/
    ├── mobile/                      # React Native + Expo 52
    └── desktop/                     # Electron 33 + electron-vite
```

---

## Root Config Files

### `package.json` (root)

```json
{
  "name": "voiceagent",
  "private": true,
  "engines": { "node": ">=20.0.0", "pnpm": ">=9.0.0" },
  "scripts": {
    "dev": "turbo run dev --parallel",
    "build": "turbo run build",
    "test": "turbo run test",
    "lint": "turbo run lint",
    "type-check": "turbo run type-check",
    "clean": "turbo run clean && rm -rf node_modules"
  },
  "devDependencies": {
    "turbo": "^2.3.0",
    "typescript": "^5.6.0",
    "@types/node": "^22.0.0",
    "prettier": "^3.3.0",
    "eslint": "^9.12.0"
  }
}
```

### `pnpm-workspace.yaml`

```yaml
packages:
  - 'apps/*'
  - 'services/*'
  - 'packages/*'
```

### `turbo.json`

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**", "out/**", ".expo/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    },
    "test": {
      "dependsOn": ["^build"],
      "outputs": ["coverage/**"]
    },
    "lint": {},
    "type-check": {
      "dependsOn": ["^build"]
    },
    "clean": {
      "cache": false
    }
  }
}
```

### `tsconfig.base.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022"],
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "exactOptionalPropertyTypes": true,
    "noUncheckedIndexedAccess": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  }
}
```

---

## Package: `packages/shared-types`

**Purpose**: Single source of truth for all TypeScript types used across apps and services. Built first. No runtime dependencies.

```json
{
  "name": "@voiceagent/shared-types",
  "version": "0.1.0",
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": { ".": { "import": "./dist/index.js", "types": "./dist/index.d.ts" } },
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch",
    "type-check": "tsc --noEmit",
    "clean": "rm -rf dist"
  },
  "devDependencies": { "typescript": "^5.6.0" }
}
```

**Files to create** in `packages/shared-types/src/`:

- `index.ts` — re-exports everything
- `session.ts` — `VoiceSession`, `SessionMode`, `SessionStatus`
- `device.ts` — `DesktopDevice`, `DesktopCapability`, `DeviceStatus`
- `bridge.ts` — `BridgeMessage` discriminated union (all variants)
- `tools.ts` — `DesktopTool`, `DesktopToolManifest`, `ToolResult`
- `auth.ts` — `RoomTokenRequest`, `RoomTokenResponse`, `AuthToken`
- `constants.ts` — `ROOM_PREFIX`, `ROOM_NAMES`, audio format constants
- `api.ts` — API request/response types for all Gateway endpoints

---

## Package: `packages/voice-protocol`

**Purpose**: Zod runtime validation schemas for all LiveKit DataChannel messages. Depends on `shared-types`.

```json
{
  "name": "@voiceagent/voice-protocol",
  "version": "0.1.0",
  "type": "module",
  "dependencies": {
    "zod": "^3.23.0",
    "@voiceagent/shared-types": "workspace:*"
  }
}
```

**Files**: `src/schemas.ts` (Zod schemas for every `BridgeMessage` variant), `src/index.ts`

---

## Package: `packages/livekit-utils`

**Purpose**: Shared LiveKit helpers usable in both Web/Electron renderer and React Native contexts.

```json
{
  "name": "@voiceagent/livekit-utils",
  "version": "0.1.0",
  "type": "module",
  "dependencies": {
    "livekit-client": "^2.5.0",
    "@voiceagent/shared-types": "workspace:*",
    "@voiceagent/voice-protocol": "workspace:*"
  }
}
```

**Files**: `src/room.ts` (connection helpers, retry logic), `src/bridge.ts` (DataChannel typed wrapper), `src/audio.ts` (level utils), `src/index.ts`

---

## Service: `services/api-gateway`

**Purpose**: HTTP REST + SSE server. Issues LiveKit tokens, manages device registry, handles bridge initiation.

```json
{
  "name": "@voiceagent/api-gateway",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "test": "vitest run",
    "type-check": "tsc --noEmit"
  },
  "dependencies": {
    "fastify": "^5.1.0",
    "@fastify/cors": "^10.0.0",
    "@fastify/jwt": "^9.0.0",
    "@fastify/swagger": "^9.0.0",
    "@fastify/swagger-ui": "^5.0.0",
    "@scalar/fastify-api-reference": "^1.25.0",
    "livekit-server-sdk": "^2.7.0",
    "@prisma/client": "^5.20.0",
    "ioredis": "^5.4.1",
    "zod": "^3.23.0",
    "@voiceagent/shared-types": "workspace:*",
    "@voiceagent/voice-protocol": "workspace:*"
  },
  "devDependencies": {
    "prisma": "^5.20.0",
    "vitest": "^2.1.0",
    "supertest": "^7.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.6.0"
  }
}
```

---

## Service: `services/agent`

**Purpose**: LiveKit Agents Node.js worker. One Worker process, spawns one AgentSession (Job) per room.

```json
{
  "name": "@voiceagent/agent",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "node --import tsx/esm src/index.ts dev",
    "start": "node dist/index.js start",
    "build": "tsc",
    "test": "vitest run",
    "type-check": "tsc --noEmit"
  },
  "dependencies": {
    "@livekit/agents": "^1.0.0",
    "@livekit/agents-plugin-openai": "^1.0.0",
    "@livekit/agents-plugin-silero": "^1.0.0",
    "openai": "^4.67.0",
    "ioredis": "^5.4.1",
    "zod": "^3.23.0",
    "@voiceagent/shared-types": "workspace:*",
    "@voiceagent/voice-protocol": "workspace:*"
  },
  "devDependencies": {
    "vitest": "^2.1.0",
    "tsx": "^4.19.0",
    "typescript": "^5.6.0"
  }
}
```

---

## Service: `services/whisper-api`

**Purpose**: Python FastAPI wrapping faster-whisper. Exposes OpenAI-compatible `/v1/audio/transcriptions` endpoint so `@livekit/agents-plugin-openai` STT can point to it.

**Not a Node.js package. No `package.json`.**

Files: `requirements.txt`, `Dockerfile.gpu`, `src/main.py`, `src/transcribe.py`

---

## Service: `services/fish-speech-api`

**Purpose**: Python FastAPI wrapping Fish Speech 1.5. Exposes OpenAI-compatible `/v1/audio/speech` endpoint.

**Not a Node.js package. No `package.json`.**

Files: `requirements.txt`, `Dockerfile.gpu`, `src/main.py`, `src/tts.py`

---

## App: `apps/mobile`

**Purpose**: React Native + Expo 52. Users talk to AI and initiate voice bridge calls to their desktop.

Bootstrapped via: `npx create-expo-app@latest mobile --template blank-typescript` inside `apps/`.
Then additional dependencies are added per `doc/05-mobile.md`.

---

## App: `apps/desktop`

**Purpose**: Electron 33 + electron-vite. AI voice assistant with local workspace tool execution.

Bootstrapped via: `npx create-electron-vite desktop -- --template react-ts` inside `apps/`.
Then additional dependencies are added per `doc/06-desktop.md`.

---

## Build Order (Critical)

Turborepo handles this via `dependsOn`, but the explicit order is:

```
1. packages/shared-types          (no deps)
2. packages/voice-protocol        (deps: shared-types)
3. packages/livekit-utils         (deps: shared-types, voice-protocol)
4. services/api-gateway           (deps: shared-types, voice-protocol)
5. services/agent                 (deps: shared-types, voice-protocol)
6. apps/desktop                   (deps: shared-types, livekit-utils)
7. apps/mobile                    (deps: shared-types, livekit-utils)
```

Python services (whisper-api, fish-speech-api) are built by Docker, not Turborepo.
