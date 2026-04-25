#!/usr/bin/env bash
# scripts/verify.sh — Smoke tests to confirm MVP is running

set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$ROOT_DIR/.env"

BASE_URL="https://${SERVER_DOMAIN}"
PASS=0
FAIL=0

check() {
  local name="$1"
  local cmd="$2"
  if eval "$cmd" > /dev/null 2>&1; then
    echo "  ✓ $name"
    PASS=$((PASS+1))
  else
    echo "  ✗ $name"
    FAIL=$((FAIL+1))
  fi
}

echo ""
echo "Running smoke tests against $BASE_URL ..."
echo ""

# Health checks
check "API Gateway /health" \
  "curl -sf $BASE_URL/health | grep -q '\"status\":\"ok\"'"

check "Whisper API /health (internal)" \
  "docker compose -f docker-compose.prod.yml exec whisper-api curl -sf http://localhost:8001/health | grep -q model_loaded"

check "Fish Speech API /health (internal)" \
  "docker compose -f docker-compose.prod.yml exec fish-speech-api curl -sf http://localhost:8002/health | grep -q model_loaded"

check "LiveKit server reachable" \
  "curl -sf http://localhost:7880/ | grep -q livekit"

# API functional
check "Auth token endpoint" \
  "curl -sf -X POST $BASE_URL/api/auth/token \
    -H 'Content-Type: application/json' \
    -d '{\"email\":\"smoke@test.com\",\"password\":\"testpassword123\"}' \
    | grep -q accessToken"

check "OpenAPI docs accessible" \
  "curl -sf $BASE_URL/api/docs | grep -q VoiceAgent"

echo ""
echo "Results: $PASS passed, $FAIL failed"
echo ""

if [[ $FAIL -gt 0 ]]; then
  echo "Some checks failed. Check voiceagent-build.log for details."
  exit 1
else
  echo "All smoke tests passed! 🎉"
fi
