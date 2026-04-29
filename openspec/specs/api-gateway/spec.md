# api-gateway Specification

## Purpose

TBD - created by archiving change build-base-services. Update Purpose after archive.

## Requirements

### Requirement: LiveKit room token endpoint

The gateway SHALL expose `POST /api/rooms/join` (JWT required) that returns a LiveKit token for the requested room name and role.

#### Scenario: Valid request returns token

- **WHEN** an authenticated user sends `{"roomName":"session:u1","role":"publisher"}`
- **THEN** HTTP 200 with `{"token":"<jwt>","url":"<ws>","roomName":"<name>"}`

#### Scenario: Missing auth returns 401

- **WHEN** the Authorization header is absent
- **THEN** HTTP 401

#### Scenario: Invalid role returns 400

- **WHEN** `role` is not one of publisher|subscriber|agent
- **THEN** HTTP 400

### Requirement: Desktop device registration

The gateway SHALL expose `POST /api/rooms/desktop/register` (JWT required) that upserts a device entry in Redis and returns a LiveKit room token for `desktop:{deviceId}`.

#### Scenario: Valid registration returns token

- **WHEN** an authenticated user registers a device with valid fields
- **THEN** HTTP 200 with `{"ok":true,"roomToken":"<jwt>"}`

#### Scenario: Missing auth returns 401

- **WHEN** the Authorization header is absent
- **THEN** HTTP 401

### Requirement: Online device listing

The gateway SHALL expose `GET /api/rooms/desktop/:userId` (JWT required) that returns the list of online desktop devices for that user from Redis.

#### Scenario: Returns empty array when no devices online

- **WHEN** no devices are registered in Redis for a user
- **THEN** HTTP 200 with `[]`

#### Scenario: Missing auth returns 401

- **WHEN** the Authorization header is absent
- **THEN** HTTP 401

### Requirement: Bridge session initiation

The gateway SHALL expose `POST /api/bridge/initiate` (JWT required) that creates a bridge session and sends a `bridge:call-request` DataChannel message to the target desktop device.

#### Scenario: Valid initiation returns session data

- **WHEN** target device is online in Redis
- **THEN** HTTP 200 with `{"sessionId":"<id>","bridgeRoomName":"<name>","token":"<jwt>"}`

#### Scenario: Offline device returns 404

- **WHEN** target device is not found in Redis
- **THEN** HTTP 404 with `{"error":"Device not found or offline"}`

### Requirement: Bridge session termination

The gateway SHALL expose `DELETE /api/bridge/:sessionId` (JWT required) that ends the bridge session and sends `bridge:hangup` to participants.

#### Scenario: Valid termination returns ok

- **WHEN** an existing session is ended
- **THEN** HTTP 200 with `{"ok":true}`

#### Scenario: Missing auth returns 401

- **WHEN** the Authorization header is absent
- **THEN** HTTP 401

### Requirement: Server-Sent Events stream

The gateway SHALL expose `GET /api/events` (JWT required) that streams device and bridge events via SSE.

#### Scenario: Stream opens successfully

- **WHEN** an authenticated client connects
- **THEN** the response Content-Type is `text/event-stream`

### Requirement: Health endpoint

The gateway SHALL expose `GET /health` (no auth) returning service status including uptime, db, and redis health.

#### Scenario: Health returns ok

- **WHEN** `GET /health` is requested
- **THEN** HTTP 200 with `{"status":"ok","uptime":<num>}`

### Requirement: Supabase JWT authentication

The gateway SHALL verify Supabase-issued JWTs using `SUPABASE_JWT_SECRET` and extract `sub` as `userId`.

#### Scenario: Valid JWT grants access

- **WHEN** Authorization header contains a valid Supabase JWT
- **THEN** the request proceeds with `request.user` populated

#### Scenario: Invalid JWT returns 401

- **WHEN** Authorization header contains a tampered token
- **THEN** HTTP 401

### Requirement: Production Docker image

The api-gateway SHALL have a production Dockerfile that runs as a non-root user and exposes port 3000.

#### Scenario: Container starts and passes health check

- **WHEN** the Docker image is run with required env vars
- **THEN** `GET /health` responds with HTTP 200
