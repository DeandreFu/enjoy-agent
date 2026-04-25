#!/usr/bin/env bash
# scripts/scaffold.sh
# Creates all directories and empty stub files.
# AI Coding Tool fills in the implementations.
# Idempotent: safe to re-run.

set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

log() { echo "[scaffold] $1"; }

# ── Create directory tree ─────────────────────────────────────────────────────
log "Creating directory structure..."

dirs=(
  # packages
  "packages/shared-types/src"
  "packages/voice-protocol/src"
  "packages/livekit-utils/src"
  # services
  "services/api-gateway/src/plugins"
  "services/api-gateway/src/routes"
  "services/api-gateway/src/lib"
  "services/api-gateway/src/__tests__"
  "services/api-gateway/prisma"
  "services/agent/src/plugins"
  "services/agent/src/tools"
  "services/agent/src/__tests__"
  "services/whisper-api/src"
  "services/fish-speech-api/src"
  # infra
  "infra/nginx/certs"
  "infra/livekit"
  "infra/systemd"
  "infra/scripts"
  # apps — bootstrapped separately, just ensure dirs exist
  "apps"
  # doc
  "doc"
)

for d in "${dirs[@]}"; do
  mkdir -p "$d"
done
log "Directories created."

# ── Bootstrap Expo mobile app ─────────────────────────────────────────────────
if [[ ! -d "apps/mobile" ]]; then
  log "Bootstrapping Expo mobile app..."
  cd apps
  npx create-expo-app@latest mobile --template blank-typescript --yes
  cd ..
  log "Expo mobile app bootstrapped."
else
  log "apps/mobile already exists, skipping."
fi

# ── Bootstrap Electron desktop app ───────────────────────────────────────────
if [[ ! -d "apps/desktop" ]]; then
  log "Bootstrapping Electron desktop app (electron-vite)..."
  cd apps
  npx create-electron-vite desktop -- --template react-ts --yes 2>/dev/null || \
    npx create-electron-vite@latest desktop --template react-ts
  cd ..
  log "Electron desktop app bootstrapped."
else
  log "apps/desktop already exists, skipping."
fi

# ── Create stub files (AI Coding Tool fills these in) ─────────────────────────
log "Creating stub files..."

# Helper: create file only if it doesn't exist
stub() {
  local path="$1"
  local content="${2:-// TODO: implement}"
  if [[ ! -f "$path" ]]; then
    echo "$content" > "$path"
  fi
}

# Root configs
stub "turbo.json" '{}'
stub "tsconfig.base.json" '{}'
stub ".gitignore" "node_modules/\ndist/\n.env\n*.local"
stub "docker-compose.yml" "# local dev"
stub "docker-compose.prod.yml" "# production"

# Shared types
stub "packages/shared-types/src/index.ts"
stub "packages/shared-types/src/session.ts"
stub "packages/shared-types/src/device.ts"
stub "packages/shared-types/src/bridge.ts"
stub "packages/shared-types/src/tools.ts"
stub "packages/shared-types/src/auth.ts"
stub "packages/shared-types/src/constants.ts"
stub "packages/shared-types/src/api.ts"
stub "packages/shared-types/tsconfig.json" '{}'
stub "packages/shared-types/package.json" '{}'

# Voice protocol
stub "packages/voice-protocol/src/index.ts"
stub "packages/voice-protocol/src/schemas.ts"
stub "packages/voice-protocol/package.json" '{}'

# LiveKit utils
stub "packages/livekit-utils/src/index.ts"
stub "packages/livekit-utils/src/room.ts"
stub "packages/livekit-utils/src/bridge.ts"
stub "packages/livekit-utils/src/audio.ts"
stub "packages/livekit-utils/package.json" '{}'

# API Gateway
stub "services/api-gateway/src/index.ts"
stub "services/api-gateway/src/plugins/auth.ts"
stub "services/api-gateway/src/plugins/prisma.ts"
stub "services/api-gateway/src/plugins/redis.ts"
stub "services/api-gateway/src/plugins/livekit.ts"
stub "services/api-gateway/src/plugins/openapi.ts"
stub "services/api-gateway/src/routes/auth.ts"
stub "services/api-gateway/src/routes/rooms.ts"
stub "services/api-gateway/src/routes/bridge.ts"
stub "services/api-gateway/src/routes/events.ts"
stub "services/api-gateway/src/routes/health.ts"
stub "services/api-gateway/src/lib/presence.ts"
stub "services/api-gateway/src/lib/tokens.ts"
stub "services/api-gateway/src/__tests__/auth.test.ts"
stub "services/api-gateway/src/__tests__/rooms.test.ts"
stub "services/api-gateway/src/__tests__/bridge.test.ts"
stub "services/api-gateway/prisma/schema.prisma"
stub "services/api-gateway/package.json" '{}'
stub "services/api-gateway/tsconfig.json" '{}'
stub "services/api-gateway/vitest.config.ts"
stub "services/api-gateway/Dockerfile"

# Agent
stub "services/agent/src/index.ts"
stub "services/agent/src/agent.ts"
stub "services/agent/src/session.ts"
stub "services/agent/src/bridge.ts"
stub "services/agent/src/tools/desktop.ts"
stub "services/agent/src/plugins/whisper-stt.ts"
stub "services/agent/src/plugins/fish-tts.ts"
stub "services/agent/src/__tests__/agent.test.ts"
stub "services/agent/src/__tests__/bridge.test.ts"
stub "services/agent/package.json" '{}'
stub "services/agent/tsconfig.json" '{}'
stub "services/agent/vitest.config.ts"
stub "services/agent/Dockerfile"

# Python services
stub "services/whisper-api/requirements.txt" "# see doc/04-backend.md"
stub "services/whisper-api/Dockerfile.gpu" "# see doc/04-backend.md"
stub "services/whisper-api/src/main.py" "# TODO: implement"
stub "services/whisper-api/src/transcribe.py" "# TODO: implement"

stub "services/fish-speech-api/requirements.txt" "# see doc/04-backend.md"
stub "services/fish-speech-api/Dockerfile.gpu" "# see doc/04-backend.md"
stub "services/fish-speech-api/src/main.py" "# TODO: implement"
stub "services/fish-speech-api/src/tts.py" "# TODO: implement"

# Infra
stub "infra/livekit/livekit.yaml" "# see doc/07-09-infra-testing-openapi.md"
stub "infra/nginx/nginx.conf" "# see doc/07-09-infra-testing-openapi.md"
stub "infra/systemd/voiceagent.service"

log "Scaffold complete. Run: pnpm install"
