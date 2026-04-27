# api-gateway — Production Guide

> **AI Coding Tool**: The API Gateway is a Fastify 5 TypeScript service. It validates Supabase JWTs, issues LiveKit tokens, and orchestrates bridge sessions between mobile and desktop clients. It does **not** handle STT/TTS directly.

---

## Resources Required

| Resource | Requirement                                      |
| -------- | ------------------------------------------------ |
| Runtime  | Node.js 22 LTS                                   |
| Port     | 3000 (internal), exposed via Nginx in production |
| Redis    | 7-alpine — session store for bridge state        |
| LiveKit  | Self-hosted (ws://livekit:7880) — token signing  |
| Supabase | Cloud project — JWT verification, DB access      |
| Memory   | ~256 MB                                          |

**Required environment variables** (set in `.env`):

| Variable                    | Description                                              |
| --------------------------- | -------------------------------------------------------- |
| `SUPABASE_URL`              | Supabase project URL                                     |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key for admin Supabase access               |
| `SUPABASE_JWT_SECRET`       | JWT secret from Supabase dashboard → Settings → API      |
| `LIVEKIT_API_KEY`           | LiveKit server API key                                   |
| `LIVEKIT_API_SECRET`        | LiveKit server API secret                                |
| `LIVEKIT_INTERNAL_URL`      | Internal LiveKit address (`ws://livekit:7880` in Docker) |
| `REDIS_URL`                 | Redis connection string (`redis://:password@redis:6379`) |
| `PORT`                      | HTTP port (default: `3000`)                              |

---

## How to Use

### Authentication

All protected routes require a `Authorization: Bearer <token>` header where `<token>` is the Supabase session JWT obtained via `supabase.auth.getSession()` on the client.

```bash
# Get token from Supabase (example via JS client)
const { data } = await supabase.auth.getSession()
const token = data.session?.access_token
```

### Routes

#### `GET /health`

Health check (no auth required).

```json
{ "status": "ok" }
```

#### `GET /v1/rooms` _(authenticated)_

List active LiveKit rooms.

```json
[{ "name": "room-abc123", "numParticipants": 2, "creationTime": 1700000000 }]
```

#### `POST /v1/rooms/:roomName/token` _(authenticated)_

Issue a LiveKit participant token.

**Request body:**

```json
{ "identity": "user-123", "name": "Alice" }
```

**Response:**

```json
{ "token": "<livekit-jwt>" }
```

#### `POST /v1/bridge/sessions` _(authenticated)_

Start a bridge session linking a mobile device to a desktop.

**Request body:**

```json
{ "desktopId": "desktop-abc123" }
```

**Response:**

```json
{
  "sessionId": "sess-xyz",
  "roomName": "bridge-sess-xyz",
  "token": "<livekit-jwt>"
}
```

#### `DELETE /v1/bridge/sessions/:sessionId` _(authenticated)_

End a bridge session.

```json
{ "ok": true }
```

#### `GET /v1/events` _(authenticated, SSE)_

Server-Sent Events stream for real-time session events.

```
data: {"type":"bridge.started","sessionId":"sess-xyz"}
```

---

## How to Develop

### Local setup

```bash
cd services/api-gateway

# Install dependencies
pnpm install

# Set up environment
cp ../../.env.example ../../.env
# Edit .env with Supabase + LiveKit credentials

# Start Redis (required for development)
docker compose up redis -d   # from repo root

# Start api-gateway (with ts-node)
pnpm dev
```

The service starts on `http://localhost:3000`.

### Run tests

```bash
cd services/api-gateway
pnpm test
```

All 10 tests should pass. Tests mock Redis and LiveKit, so no external services needed.

### Watch mode

```bash
pnpm test --watch
```

---

## How to Debug

### Local process

```bash
# Verbose logging
LOG_LEVEL=debug pnpm dev

# Check health
curl http://localhost:3000/health | jq

# Test with Supabase token
TOKEN=$(curl -sX POST 'https://<project>.supabase.co/auth/v1/token?grant_type=password' \
  -H "apikey: <anon-key>" \
  -d '{"email":"user@example.com","password":"password"}' | jq -r '.access_token')

curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/v1/rooms | jq
```

### Docker container

```bash
# Logs
docker logs -f enjoy-agent-api-gateway-1

# Exec into container (runs as non-root user 'voiceagent')
docker exec -it enjoy-agent-api-gateway-1 sh

# Check Redis connectivity
docker exec enjoy-agent-api-gateway-1 \
  node -e "const Redis = require('ioredis'); const r = new Redis(process.env.REDIS_URL); r.ping().then(console.log)"
```

### Common issues

| Symptom                                  | Cause                        | Fix                                                                               |
| ---------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------- |
| `Missing Supabase environment variables` | `.env` not loaded            | Verify `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` are set |
| `401 Invalid token`                      | JWT signed with wrong secret | Check `SUPABASE_JWT_SECRET` matches Supabase Settings → API → JWT Secret          |
| `Redis connection refused`               | Redis not running            | `docker compose up redis -d`                                                      |
| `LiveKit connection failed`              | Wrong `LIVEKIT_INTERNAL_URL` | Use `ws://livekit:7880` inside Docker; `ws://localhost:7880` for local dev        |
| `EADDRINUSE: port 3000`                  | Another process using port   | Change `PORT=3001` in `.env`                                                      |

---

## How to Deploy

### Prerequisites

```bash
# Docker and Docker Compose
docker --version   # ≥ 24
docker compose version   # ≥ v2

# .env file with all variables
cp .env.example .env
# Fill in: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_JWT_SECRET,
#          LIVEKIT_API_KEY, LIVEKIT_API_SECRET, REDIS_PASSWORD
```

### Build production image

```bash
# From repo root (build context is the monorepo to access packages/)
docker build -f services/api-gateway/Dockerfile -t voiceagent/api-gateway:latest .
```

The Dockerfile uses a multi-stage build:

- **deps**: installs all `pnpm` deps from monorepo
- **builder**: runs `tsc` and outputs to `dist/`
- **runner**: minimal Node.js 22-alpine image with non-root `voiceagent` user

### Run standalone (test)

```bash
docker run --rm \
  -p 3000:3000 \
  --env-file .env \
  -e REDIS_URL=redis://:password@host.docker.internal:6379 \
  -e LIVEKIT_INTERNAL_URL=ws://host.docker.internal:7880 \
  voiceagent/api-gateway:latest
```

### Run via docker compose

```bash
# Dev (all services):
docker compose up api-gateway

# Production:
docker compose -f docker-compose.prod.yml up api-gateway
```

The health check runs every 15 seconds: `wget -qO- http://localhost:3000/health`

---

## FAQs

**Q: Why does the gateway handle bridge sessions instead of Supabase directly?**  
A: Bridge sessions require LiveKit room creation and token signing, which need the LiveKit API secret. The gateway keeps this secret server-side.

**Q: Is the Supabase service role key ever exposed to clients?**  
A: No. It stays in the gateway container. Clients only use the anon key + their session JWT.

**Q: How is Redis used?**  
A: Bridge session state (session ID → desktop ID mapping, TTL) is stored in Redis for fast lookup and automatic expiry.

**Q: Can I scale horizontally?**  
A: Yes — Redis is the shared state store. Multiple gateway instances can run behind a load balancer as long as they share the same Redis.

---

## References

- [Fastify 5 docs](https://fastify.dev/)
- [Supabase JWT verification](https://supabase.com/docs/guides/auth/jwts)
- [LiveKit server SDK](https://docs.livekit.io/server-sdk-js/)
- [IORedis](https://github.com/redis/ioredis)
