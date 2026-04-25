#!/usr/bin/env bash
# scripts/start.sh — Master orchestration script
# Developer runs this ONCE after filling in .env
# This script drives the full scaffold → implement → test → deploy flow

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"
LOG_FILE="$ROOT_DIR/voiceagent-build.log"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log() { echo -e "${BLUE}[VoiceAgent]${NC} $1" | tee -a "$LOG_FILE"; }
ok()  { echo -e "${GREEN}[✓]${NC} $1" | tee -a "$LOG_FILE"; }
warn(){ echo -e "${YELLOW}[!]${NC} $1" | tee -a "$LOG_FILE"; }
err() { echo -e "${RED}[✗]${NC} $1" | tee -a "$LOG_FILE"; exit 1; }

checkpoint() {
  echo ""
  echo -e "${YELLOW}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo -e "${YELLOW}[CHECKPOINT] $1${NC}"
  echo -e "${YELLOW}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""
  read -r -p "$(echo -e "${YELLOW}Continue? [yes/no]: ${NC}")" answer
  if [[ "$answer" != "yes" ]]; then
    warn "Stopped at checkpoint. Re-run start.sh to resume."
    exit 0
  fi
}

echo ""
echo -e "${BLUE}╔══════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║       VoiceAgent MVP — Build Orchestrator    ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════╝${NC}"
echo ""
log "Build log: $LOG_FILE"
echo ""

# ── Pre-flight checks ─────────────────────────────────────────────────────────

log "Running pre-flight checks..."

command -v node >/dev/null 2>&1 || err "Node.js >= 20 not found. Install it first."
NODE_VER=$(node --version | sed 's/v//' | cut -d. -f1)
[[ "$NODE_VER" -ge 20 ]] || err "Node.js >= 20 required. Found: $(node --version)"

command -v pnpm >/dev/null 2>&1 || err "pnpm not found. Run: npm install -g pnpm"
PNPM_VER=$(pnpm --version | cut -d. -f1)
[[ "$PNPM_VER" -ge 9 ]] || err "pnpm >= 9 required. Run: npm install -g pnpm@9"

command -v docker >/dev/null 2>&1 || err "Docker not found. Install Docker first."
command -v docker compose >/dev/null 2>&1 || err "Docker Compose plugin not found."

if [[ ! -f "$ROOT_DIR/.env" ]]; then
  warn ".env file not found. Copying .env.example → .env"
  cp "$ROOT_DIR/.env.example" "$ROOT_DIR/.env"
  err "Please fill in all values in .env and re-run this script."
fi

# Check required env vars are not placeholder values
source "$ROOT_DIR/.env" 2>/dev/null || true
REQUIRED_VARS=("SERVER_DOMAIN" "REDIS_PASSWORD" "SUPABASE_JWT_SECRET" "LIVEKIT_API_KEY" "LIVEKIT_API_SECRET" "OPENAI_API_KEY")
for var in "${REQUIRED_VARS[@]}"; do
  val="${!var:-}"
  if [[ -z "$val" || "$val" == *"CHANGE_ME"* || "$val" == "your."* ]]; then
    err "Environment variable $var is not set or still has placeholder value. Edit .env"
  fi
done

ok "Pre-flight checks passed"

# ── CHECKPOINT 1: Environment verified ────────────────────────────────────────
checkpoint "Environment verified. Proceeding with monorepo scaffold?"

# ── Step 1: Scaffold ─────────────────────────────────────────────────────────
log "Step 1/5: Scaffolding project structure..."
bash "$SCRIPT_DIR/scaffold.sh" 2>&1 | tee -a "$LOG_FILE"
ok "Scaffold complete"

# ── CHECKPOINT 2: Scaffold done ───────────────────────────────────────────────
checkpoint "Scaffold complete. Proceed with installing dependencies?"

# ── Step 2: Install dependencies ─────────────────────────────────────────────
log "Step 2/5: Installing dependencies..."
cd "$ROOT_DIR"
pnpm install 2>&1 | tee -a "$LOG_FILE"
ok "Dependencies installed"

# ── Step 3: Build shared packages ────────────────────────────────────────────
log "Step 3/5: Building shared packages..."
pnpm --filter @voiceagent/shared-types build 2>&1 | tee -a "$LOG_FILE"
pnpm --filter @voiceagent/voice-protocol build 2>&1 | tee -a "$LOG_FILE"
pnpm --filter @voiceagent/livekit-utils build 2>&1 | tee -a "$LOG_FILE"
ok "Shared packages built"

# ── Step 4: Run tests ─────────────────────────────────────────────────────────
log "Step 4/5: Running test suite..."
pnpm test 2>&1 | tee -a "$LOG_FILE"
ok "Tests passed"

# ── CHECKPOINT 3: Tests green ─────────────────────────────────────────────────
checkpoint "Tests passing. Proceed to build and start Docker services?"

# ── Step 5: Docker ───────────────────────────────────────────────────────────
log "Step 5/5: Starting Docker services..."
bash "$SCRIPT_DIR/docker-up.sh" 2>&1 | tee -a "$LOG_FILE"

# ── CHECKPOINT 4: Services running ───────────────────────────────────────────
checkpoint "Docker services started. Run smoke tests to verify MVP?"

# ── Verification ─────────────────────────────────────────────────────────────
log "Running smoke tests..."
bash "$SCRIPT_DIR/verify.sh" 2>&1 | tee -a "$LOG_FILE"

echo ""
echo -e "${GREEN}╔══════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║          🎉 MVP is running!                  ║${NC}"
echo -e "${GREEN}╠══════════════════════════════════════════════╣${NC}"
echo -e "${GREEN}║  API Docs:  https://${SERVER_DOMAIN}/api/docs     ║${NC}"
echo -e "${GREEN}║  Health:    https://${SERVER_DOMAIN}/health        ║${NC}"
echo -e "${GREEN}║                                              ║${NC}"
echo -e "${GREEN}║  Next: Build mobile app with Expo Go         ║${NC}"
echo -e "${GREEN}║  Next: Build desktop app with electron-vite  ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════╝${NC}"
