# Nginx — Production Configuration Guide

> **Deployment note**: Nginx is deployed directly on the cloud server (not as a Docker container). This document describes how to configure it to front the VoiceAgent services.

---

## Architecture Overview

```
Internet
    │  HTTPS 443 / HTTP 80
    ▼
 Nginx (cloud server, bare metal)
    ├── /api/          → api-gateway:3000  (Fastify)
    ├── /livekit/      → livekit:7880      (WebSocket, UDP remains direct)
    ├── /whisper/      → whisper-api:8001  (internal only, optional)
    └── /tts/          → fish-speech-api:8002 (internal only, optional)
```

**LiveKit UDP ports** (7881, 7882) are **not** proxied through Nginx — clients connect directly to the server IP. Configure firewall to allow these UDP ports.

---

## TLS Certificates

Use Let's Encrypt with `certbot`:

```bash
# Install certbot
sudo apt install certbot python3-certbot-nginx

# Issue certificate
sudo certbot --nginx -d yourdomain.com

# Auto-renewal (should be configured automatically by certbot)
sudo systemctl status certbot.timer

# Manual renew
sudo certbot renew --dry-run
```

Certificates are stored at:

- `/etc/letsencrypt/live/yourdomain.com/fullchain.pem`
- `/etc/letsencrypt/live/yourdomain.com/privkey.pem`

---

## Nginx Configuration

### Install Nginx

```bash
sudo apt update && sudo apt install -y nginx
```

### Main config: `/etc/nginx/sites-available/voiceagent`

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

# HTTP → HTTPS redirect
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com;

    ssl_certificate     /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;

    # API Gateway
    location /api/ {
        proxy_pass         http://127.0.0.1:3000/;
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;

        # SSE (Server-Sent Events) support for /api/v1/events
        proxy_buffering    off;
        proxy_cache        off;
    }

    # LiveKit WebSocket
    location /livekit/ {
        proxy_pass         http://127.0.0.1:7880/;
        proxy_http_version 1.1;
        proxy_set_header   Upgrade $http_upgrade;
        proxy_set_header   Connection $connection_upgrade;
        proxy_set_header   Host $host;
        proxy_read_timeout 3600s;
    }
}
```

**Note**: `whisper-api` (8001) and `fish-speech-api` (8002) are **internal only** — do not expose them through Nginx. The agent accesses them via internal Docker network.

### Enable and test

```bash
# Enable site
sudo ln -s /etc/nginx/sites-available/voiceagent /etc/nginx/sites-enabled/

# Test configuration
sudo nginx -t

# Reload
sudo systemctl reload nginx

# Check status
sudo systemctl status nginx
```

---

## Firewall Rules

Allow required ports on the cloud server:

```bash
# HTTP/HTTPS
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# LiveKit WebRTC (UDP required for media)
sudo ufw allow 7881/udp
sudo ufw allow 7882/udp

# Block direct access to internal services (from outside)
# redis (6379), api-gateway direct (3000), whisper (8001), tts (8002) should NOT be reachable from internet
# Docker bind on 127.0.0.1 automatically prevents external access

sudo ufw enable
sudo ufw status
```

---

## Rate Limiting (Recommended)

Add rate limiting for the API to prevent abuse:

```nginx
# Add inside http{} block in /etc/nginx/nginx.conf
limit_req_zone $binary_remote_addr zone=api:10m rate=30r/m;

# Inside /api/ location block:
location /api/ {
    limit_req zone=api burst=10 nodelay;
    # ... existing proxy settings
}
```

---

## Logging

```bash
# Access logs
tail -f /var/log/nginx/access.log

# Error logs
tail -f /var/log/nginx/error.log

# Filter by endpoint
grep "POST /api/v1" /var/log/nginx/access.log | tail -20
```

---

## Health Check for Nginx

```bash
# Verify Nginx responds
curl -I https://yourdomain.com/api/health

# Expected:
# HTTP/2 200
```

---

## Troubleshooting

| Symptom                                 | Cause                             | Fix                                                              |
| --------------------------------------- | --------------------------------- | ---------------------------------------------------------------- |
| `502 Bad Gateway`                       | api-gateway container not running | `docker compose -f docker-compose.prod.yml up api-gateway`       |
| `403 Forbidden` on `/livekit/`          | WebSocket headers missing         | Ensure `Upgrade` and `Connection` headers are proxied            |
| `ERR_SSL_PROTOCOL_ERROR`                | Cert not issued                   | Run `certbot --nginx -d yourdomain.com`                          |
| SSE disconnects immediately             | `proxy_buffering on`              | Set `proxy_buffering off` for `/api/v1/events`                   |
| LiveKit media fails                     | UDP ports blocked                 | Open 7881/udp and 7882/udp in firewall                           |
| `nginx: [warn] conflicting server name` | Duplicate `server_name`           | Remove default Nginx site: `rm /etc/nginx/sites-enabled/default` |

---

## References

- [Nginx docs](https://nginx.org/en/docs/)
- [certbot](https://certbot.eff.org/)
- [LiveKit deployment guide](https://docs.livekit.io/deploy/)
- [infra/nginx/nginx.conf](../infra/nginx/nginx.conf) — reference config template
