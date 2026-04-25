# doc/07-infrastructure.md — Docker, Nginx, Ubuntu

> AI Coding Tool: Generate all files in this document exactly. File paths are relative to repo root.

---

## `docker-compose.prod.yml`

```yaml
version: "3.9"
networks:
  voiceagent: { driver: bridge }
volumes:
  postgres-data:
  redis-data:
  model-cache:            # shared model storage for whisper + fish-speech

services:
  nginx:
    image: nginx:1.27-alpine
    ports: ["80:80", "443:443"]
    volumes:
      - ./infra/nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - ./infra/nginx/certs:/etc/nginx/certs:ro
    depends_on: [api-gateway, livekit]
    networks: [voiceagent]
    restart: unless-stopped

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: voiceagent
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes: [postgres-data:/var/lib/postgresql/data]
    networks: [voiceagent]
    restart: unless-stopped
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER}"]
      interval: 10s
      retries: 5

  redis:
    image: redis:7-alpine
    command: redis-server --requirepass ${REDIS_PASSWORD}
    volumes: [redis-data:/data]
    networks: [voiceagent]
    restart: unless-stopped

  livekit:
    image: livekit/livekit-server:v1.7
    command: --config /etc/livekit.yaml
    ports: ["7880:7880", "7881:7881/udp", "7882:7882/udp"]
    volumes: [./infra/livekit/livekit.yaml:/etc/livekit.yaml:ro]
    networks: [voiceagent]
    restart: unless-stopped

  api-gateway:
    build: { context: ., dockerfile: services/api-gateway/Dockerfile }
    env_file: .env
    environment:
      DATABASE_URL: postgresql://${DB_USER}:${DB_PASSWORD}@postgres:5432/voiceagent
      REDIS_URL: redis://:${REDIS_PASSWORD}@redis:6379
      LIVEKIT_INTERNAL_URL: ws://livekit:7880
    depends_on: [postgres, redis, livekit]
    networks: [voiceagent]
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
      interval: 15s
      retries: 3

  agent:
    build: { context: ., dockerfile: services/agent/Dockerfile }
    env_file: .env
    environment:
      LIVEKIT_URL: ws://livekit:7880
      WHISPER_API_URL: http://whisper-api:8001
      FISH_SPEECH_API_URL: http://fish-speech-api:8002
    depends_on: [livekit, whisper-api, fish-speech-api]
    networks: [voiceagent]
    restart: unless-stopped

  whisper-api:
    build:
      context: services/whisper-api
      dockerfile: Dockerfile.gpu
    env_file: .env
    volumes: [model-cache:/models]
    environment:
      MODEL_PATH: /models/whisper
      CUDA_VISIBLE_DEVICES: "0"
    deploy:
      resources:
        reservations:
          devices: [{ driver: nvidia, count: 1, capabilities: [gpu] }]
    networks: [voiceagent]
    restart: unless-stopped

  fish-speech-api:
    build:
      context: services/fish-speech-api
      dockerfile: Dockerfile.gpu
    env_file: .env
    volumes: [model-cache:/models]
    environment:
      MODEL_PATH: /models/fish-speech
      CUDA_VISIBLE_DEVICES: "0"
    deploy:
      resources:
        reservations:
          devices: [{ driver: nvidia, count: 1, capabilities: [gpu] }]
    networks: [voiceagent]
    restart: unless-stopped
```

## `docker-compose.yml` (local dev, no GPU)

Same as prod but:
- Remove `deploy.resources` from whisper-api and fish-speech-api
- Add `MOCK_GPU=true` env var to both — they return mock audio/text
- Set `LIVEKIT_DEV=true` in livekit service

## `infra/livekit/livekit.yaml`

```yaml
port: 7880
rtc:
  udp_port: 7881
  tcp_port: 7881
  use_external_ip: true
turn:
  enabled: true
  udp_port: 7882
  external_tls: false
keys:
  ${LIVEKIT_API_KEY}: ${LIVEKIT_API_SECRET}
room:
  max_participants: 10
  empty_timeout: 300
  departure_timeout: 20
logging:
  level: info
```

## `infra/nginx/nginx.conf`

```nginx
events { worker_connections 1024; }

http {
  map $http_upgrade $connection_upgrade {
    default upgrade;
    '' close;
  }

  server {
    listen 80;
    server_name ${SERVER_DOMAIN};
    return 301 https://$host$request_uri;
  }

  server {
    listen 443 ssl http2;
    server_name ${SERVER_DOMAIN};
    ssl_certificate /etc/nginx/certs/fullchain.pem;
    ssl_certificate_key /etc/nginx/certs/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    location /api/ {
      proxy_pass http://api-gateway:3000;
      proxy_set_header Host $host;
      proxy_set_header X-Real-IP $remote_addr;
      proxy_read_timeout 300;          # SSE connections stay open
    }

    location /livekit/ {
      proxy_pass http://livekit:7880/;
      proxy_http_version 1.1;
      proxy_set_header Upgrade $http_upgrade;
      proxy_set_header Connection $connection_upgrade;
      proxy_set_header Host $host;
    }
  }
}
```

---

# doc/08-testing.md — TDD Strategy

> AI Coding Tool: Write tests BEFORE implementation for every module. Tests define the contract.

## Testing Stack

| Tool | Purpose |
|------|---------|
| Vitest | Unit + integration tests (all Node.js packages) |
| Supertest | HTTP route tests for API Gateway |
| `@vitest/coverage-v8` | Coverage reporting |
| Playwright | E2E smoke tests (optional, post-MVP) |

## Test-First Workflow (per module)

```
1. Read the [SPEC] section of the module
2. Write test file with all cases (happy + error paths)
3. Run tests → they should ALL FAIL (red)
4. Implement the module
5. Run tests → they should ALL PASS (green)
6. Refactor if needed, keep tests green
```

## Coverage Requirements (MVP)

```
packages/shared-types:     types only, no runtime tests needed
packages/voice-protocol:   100% (Zod schemas must be tested)
services/api-gateway:      >80% line coverage
services/agent:            >70% line coverage
apps/*:                    no automated tests for MVP (manual QA)
```

## `vitest.config.ts` template (for each service)

```typescript
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['dist/**', 'src/__tests__/**'],
    },
  },
})
```

---

# doc/09-openapi.md — API Gateway OpenAPI 3.1 Spec

> AI Coding Tool: Configure `@fastify/swagger` to auto-generate OpenAPI from Zod schemas.
> The spec file `openapi.json` is auto-generated on server start at `/api/docs/json`.
> Use `@scalar/fastify-api-reference` for the browser UI at `/api/docs`.

## Fastify + Zod OpenAPI Setup

Use `fastify-type-provider-zod` to connect Zod schemas to Fastify's type system.
Every route must declare its `schema` using Zod objects — this auto-generates OpenAPI docs.

```typescript
// Pattern for every route:
fastify.post('/api/auth/token', {
  schema: {
    body: z.object({ email: z.string().email(), password: z.string().min(8) }),
    response: {
      200: z.object({ accessToken: z.string(), refreshToken: z.string(), expiresIn: z.number() }),
      401: z.object({ error: z.string() }),
    },
    tags: ['auth'],
    summary: 'Exchange credentials for JWT tokens',
  },
  handler: authController.token,
})
```

## OpenAPI Metadata

```typescript
// In openapi.ts plugin:
{
  openapi: {
    info: {
      title: 'VoiceAgent API',
      version: '0.1.0',
      description: 'API Gateway for VoiceAgent MVP',
    },
    servers: [{ url: 'https://${SERVER_DOMAIN}', description: 'Production' }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
    security: [{ bearerAuth: [] }],
  },
}
```
