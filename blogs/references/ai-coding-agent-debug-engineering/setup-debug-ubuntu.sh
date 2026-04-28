#!/bin/bash
# 位置：scripts/setup-debug-ubuntu.sh
# 用途：Ubuntu 开发环境首次配置，或调试端口被防火墙拦截时运行
# macOS 上无需运行此脚本

set -e

if [ "$(uname)" != "Linux" ]; then
  echo "⚠️  This script is for Ubuntu only. Skipping on $(uname)."
  exit 0
fi

echo "🔧 Setting up Electron debug ports on Ubuntu..."

# Electron Renderer 远程调试端口
sudo ufw allow 9222/tcp comment "Electron Renderer Debug (Chrome DevTools Protocol)"

# Vite Dev Server
sudo ufw allow 5173/tcp comment "Vite Dev Server (Electron Renderer)"

# Expo Metro Bundler
sudo ufw allow 8081/tcp comment "Expo Metro Bundler"

echo "✅ Done. Ports opened: 9222 (Electron), 5173 (Vite), 8081 (Metro)"
echo ""
echo "If Electron Renderer debugger still fails to attach in VS Code:"
echo "  1. Confirm Electron started with --remote-debugging-port=9222"
echo "  2. Visit http://localhost:9222/json in browser to verify"
