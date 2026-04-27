# VoiceAgent — Production Deployment Guide

> Full deployment guide for the VoiceAgent system on Ubuntu 22.04 with an NVIDIA GPU. Covers all services: api-gateway, agent, whisper-api, fish-speech-api, Redis, LiveKit, and Nginx.

---

## System Requirements

| Component      | Minimum            | Recommended      |
| -------------- | ------------------ | ---------------- |
| OS             | Ubuntu 22.04 LTS   | Ubuntu 22.04 LTS |
| CPU            | 4 cores            | 8+ cores         |
| RAM            | 16 GB              | 32 GB            |
| GPU            | RTX 3060 12 GB     | RTX 3060+        |
| NVIDIA driver  | ≥ 525              | ≥ 535            |
| Disk           | 50 GB              | 100 GB SSD       |
| Docker         | ≥ 24               | ≥ 24             |
| Docker Compose | ≥ v2.20            | ≥ v2.20          |
| Public IP      | Static             | Static           |
| Domain         | Required (for TLS) | Required         |

---

## Pre-deployment Checklist

- [ ] Ubuntu 22.04 server with static public IP
- [ ] Domain pointed to server IP (A record)
- [ ] NVIDIA driver installed (`nvidia-smi` works)
- [ ] Docker installed
- [ ] NVIDIA Container Toolkit installed
- [ ] Git installed, repo cloned
- [ ] Supabase project created (get URL + keys)
- [ ] LiveKit cloud or self-hosted (get API key + secret)
- [ ] OpenAI API key (or compatible LLM)

---

## Step 1: Server Setup

### Install NVIDIA driver

```bash
# Check current driver
nvidia-smi

# If not installed:
sudo apt update
sudo apt install -y ubuntu-drivers-common
sudo ubuntu-drivers autoinstall
sudo reboot
```

### Install Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker

# Verify
docker run --rm hello-world
```

### Install NVIDIA Container Toolkit

```bash
# Add NVIDIA repo
distribution=$(. /etc/os-release; echo $ID$VERSION_ID)
curl -fsSL https://nvidia.github.io/libnvidia-container/gpgkey | \
  sudo gpg --dearmor -o /usr/share/keyrings/nvidia-container-toolkit-keyring.gpg

curl -s -L "https://nvidia.github.io/libnvidia-container/${distribution}/libnvidia-container.list" | \
  sed 's#deb https://#deb [signed-by=/usr/share/keyrings/nvidia-container-toolkit-keyring.gpg] https://#g' | \
  sudo tee /etc/apt/sources.list.d/nvidia-container-toolkit.list

sudo apt update && sudo apt install -y nvidia-container-toolkit
sudo nvidia-ctk runtime configure --runtime=docker
sudo systemctl restart docker

# Verify GPU access in Docker
docker run --rm --gpus all nvidia/cuda:12.1.1-base-ubuntu22.04 nvidia-smi
```

### Create data directories

```bash
# All persistent data lives here (bind-mounted into containers)
BASE=/home/cogito/Desktop/Workshop/ai_data/enjoy-agent
mkdir -p "$BASE/redis"
mkdir -p "$BASE/models/whisper"
mkdir -p "$BASE/models/fish-speech/voices"

# Set permissions
chmod 755 "$BASE" "$BASE/redis" "$BASE/models"
```

---

## Step 2: Clone and Configure

```bash
# Clone the repository
git clone <your-repo-url> /opt/voiceagent
cd /opt/voiceagent

# Create environment file
cp .env.example .env
```

### Edit `.env`

```bash
nano .env
```

Required values:

```env
# Supabase — from https://supabase.com/dashboard/project/<project>/settings/api
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...
SUPABASE_JWT_SECRET=<jwt-secret>

# LiveKit
LIVEKIT_API_KEY=<your-livekit-key>
LIVEKIT_API_SECRET=<your-livekit-secret>

# Redis
REDIS_PASSWORD=<strong-random-password>

# LLM
OPENAI_API_KEY=sk-...

# Optional: if whisper/fish-speech have auth
WHISPER_API_KEY=<optional>
FISH_SPEECH_API_KEY=<optional>
```

---

## Step 3: Download AI Models

### Whisper model (large-v3, ~3 GB)

```bash
BASE=/home/cogito/Desktop/Workshop/ai_data/enjoy-agent

# Method 1: Docker (safest — uses same Python environment)
docker run --rm \
  -v "$BASE/models/whisper:/models/whisper" \
  -e HF_HOME=/models/whisper \
  python:3.11-slim \
  bash -c "pip install faster-whisper && python -c \
    \"from faster_whisper import WhisperModel; WhisperModel('large-v3', download_root='/models/whisper')\""

# Method 2: Python directly (if Python 3.11 is installed on host)
HF_HOME="$BASE/models/whisper" python -c \
  "from faster_whisper import WhisperModel; WhisperModel('large-v3', download_root='$BASE/models/whisper')"
```

### Fish Speech model (~2 GB)

```bash
# Download from Fish Speech GitHub releases
# https://github.com/fishaudio/fish-speech/releases

# Example (check latest release URL):
wget -O /tmp/fish-speech-model.tar.gz \
  https://github.com/fishaudio/fish-speech/releases/download/1.5.0/model.tar.gz

tar -xzf /tmp/fish-speech-model.tar.gz -C "$BASE/models/fish-speech/"
ls "$BASE/models/fish-speech/"   # should show checkpoint files
```

---

## Step 4: Configure LiveKit

Edit `infra/livekit/livekit.yaml`:

```yaml
port: 7880
rtc:
  udp_port: 7881
  tcp_port: 7882
  use_external_ip: true # critical for cloud servers
keys:
  <LIVEKIT_API_KEY>: <LIVEKIT_API_SECRET>
```

Replace `<LIVEKIT_API_KEY>` and `<LIVEKIT_API_SECRET>` with the values from your `.env`.

---

## Step 5: Configure Nginx

Follow the full instructions in [nginx.md](./nginx.md).

**Quick summary:**

```bash
# Install nginx
sudo apt install -y nginx

# Create config
sudo nano /etc/nginx/sites-available/voiceagent
# (paste config from nginx.md)

sudo ln -s /etc/nginx/sites-available/voiceagent /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl enable nginx
sudo systemctl start nginx

# Issue TLS certificate
sudo certbot --nginx -d yourdomain.com

# Open firewall
sudo ufw allow 80,443/tcp
sudo ufw allow 7881/udp
sudo ufw allow 7882/udp
```

---

## Step 6: Build Docker Images

```bash
cd /opt/voiceagent

# Build all production images
docker build -f services/api-gateway/Dockerfile -t voiceagent/api-gateway:latest .
docker build -f services/agent/Dockerfile -t voiceagent/agent:latest .
docker build -f services/whisper-api/Dockerfile.gpu -t voiceagent/whisper-api:latest services/whisper-api/
docker build -f services/fish-speech-api/Dockerfile.gpu -t voiceagent/fish-speech-api:latest services/fish-speech-api/
```

---

## Step 7: Start Services

```bash
cd /opt/voiceagent

# Start everything
docker compose -f docker-compose.prod.yml up -d

# Check all containers are running
docker compose -f docker-compose.prod.yml ps
```

Expected output:

```
NAME                        STATUS        PORTS
enjoy-agent-redis-1         Up (healthy)
enjoy-agent-livekit-1       Up
enjoy-agent-api-gateway-1   Up (healthy)  0.0.0.0:3000->3000/tcp
enjoy-agent-agent-1         Up
enjoy-agent-whisper-api-1   Up (healthy)  0.0.0.0:8001->8001/tcp
enjoy-agent-fish-speech-1   Up (healthy)  0.0.0.0:8002->8002/tcp
```

---

## Step 8: Verify Deployment

```bash
# API Gateway health
curl https://yourdomain.com/api/health | jq
# → {"status":"ok"}

# Whisper API health (internal only, test from server)
curl http://localhost:8001/health | jq
# → {"status":"ok","model_loaded":true}

# Fish Speech health
curl http://localhost:8002/health | jq
# → {"status":"ok","model_loaded":true}

# LiveKit connectivity (from a client)
# → Open the desktop app or mobile app and attempt a voice session

# GPU utilization during a session
watch -n 1 nvidia-smi
```

---

## Maintenance

### View logs

```bash
docker compose -f docker-compose.prod.yml logs -f
docker compose -f docker-compose.prod.yml logs -f api-gateway
```

### Update a service

```bash
# Rebuild and restart one service
docker build -f services/api-gateway/Dockerfile -t voiceagent/api-gateway:latest .
docker compose -f docker-compose.prod.yml up -d --no-deps api-gateway
```

### Restart all

```bash
docker compose -f docker-compose.prod.yml restart
```

### Stop all

```bash
docker compose -f docker-compose.prod.yml down
```

### Database migrations

```bash
cd /opt/voiceagent

# Install Supabase CLI
npm install -g supabase

# Push migrations
supabase db push --project-ref <project-ref>

# Or apply manually in Supabase SQL editor
# supabase/migrations/001_initial_schema.sql
```

---

## Monitoring

### Health check endpoints

| Service         | URL                                       |
| --------------- | ----------------------------------------- |
| api-gateway     | `https://yourdomain.com/api/health`       |
| whisper-api     | `http://localhost:8001/health` (internal) |
| fish-speech-api | `http://localhost:8002/health` (internal) |

### Resource usage

```bash
# Container stats
docker stats

# GPU usage
nvidia-smi dmon -s um -d 2

# Disk usage
du -sh /home/cogito/Desktop/Workshop/ai_data/enjoy-agent/*
```

---

## Systemd Service (Optional)

To auto-start on boot:

```bash
# Copy service file
sudo cp infra/systemd/voiceagent.service /etc/systemd/system/

# Edit WorkingDirectory to match your repo path
sudo nano /etc/systemd/system/voiceagent.service

sudo systemctl daemon-reload
sudo systemctl enable voiceagent
sudo systemctl start voiceagent
sudo systemctl status voiceagent
```

---

## Troubleshooting

| Symptom                     | Cause                                    | Fix                                                            |
| --------------------------- | ---------------------------------------- | -------------------------------------------------------------- |
| `model_loaded: false`       | Whisper/Fish Speech model not downloaded | Re-run Step 3                                                  |
| GPU OOM                     | VRAM exhausted (both models loaded)      | Use smaller Whisper model or schedule models on different GPUs |
| `502 Bad Gateway`           | Container not healthy                    | `docker compose -f docker-compose.prod.yml ps`, check logs     |
| LiveKit media broken        | UDP ports blocked                        | `sudo ufw allow 7881/udp && sudo ufw allow 7882/udp`           |
| Auth failures               | JWT secret mismatch                      | Verify `SUPABASE_JWT_SECRET` matches Supabase dashboard        |
| Redis connection refused    | Wrong `REDIS_PASSWORD`                   | Check `REDIS_URL` includes correct password                    |
| Container exits immediately | Missing env var                          | Check `.env` has all required variables                        |

---

## References

- [whisper-api.md](./whisper-api.md) — Whisper service details
- [fish-speech-api.md](./fish-speech-api.md) — Fish Speech service details
- [api-gateway.md](./api-gateway.md) — API Gateway details
- [agent.md](./agent.md) — LiveKit Agent details
- [nginx.md](./nginx.md) — Nginx configuration
- [doc/01-architecture.md](../doc/01-architecture.md) — System architecture
- [doc/10-supabase.md](../doc/10-supabase.md) — Supabase schema and auth
