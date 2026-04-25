#!/usr/bin/env bash
# scripts/docker-up.sh — Build and start all Docker services

set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

log() { echo "[docker-up] $1"; }

log "Building Docker images..."
docker compose -f docker-compose.prod.yml build --parallel

log "Starting infrastructure services first (postgres, redis, livekit)..."
docker compose -f docker-compose.prod.yml up -d postgres redis livekit

log "Waiting for postgres to be ready..."
until docker compose -f docker-compose.prod.yml exec postgres pg_isready -U "$DB_USER" > /dev/null 2>&1; do
  sleep 2
done
log "Postgres ready."

log "Running Prisma migrations..."
docker compose -f docker-compose.prod.yml run --rm api-gateway \
  sh -c "npx prisma migrate deploy"

log "Starting remaining services..."
docker compose -f docker-compose.prod.yml up -d

log "Waiting for services to be healthy (up to 120s)..."
TIMEOUT=120
ELAPSED=0
while [[ $ELAPSED -lt $TIMEOUT ]]; do
  UNHEALTHY=$(docker compose -f docker-compose.prod.yml ps --format json \
    | python3 -c "import sys,json; ps=json.load(sys.stdin) if isinstance(json.load(open('/dev/stdin'))if False else json.loads('['+','.join(l for l in sys.stdin)+']'), list) else []; print(sum(1 for p in ps if p.get('Health') not in ('healthy','')))" 2>/dev/null || echo "0")
  if [[ "$UNHEALTHY" == "0" ]]; then
    break
  fi
  sleep 5
  ELAPSED=$((ELAPSED + 5))
done

log "All services started."
docker compose -f docker-compose.prod.yml ps
