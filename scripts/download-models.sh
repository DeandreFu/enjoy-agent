#!/usr/bin/env bash
# scripts/download-models.sh
# 使用 ModelScope (魔搭) 下载 AI 模型权重到本地挂载目录
# 需要在宿主机上执行，下载完成后 Docker 容器启动即可直接使用
#
# 用法:
#   bash scripts/download-models.sh              # 下载全部模型
#   bash scripts/download-models.sh whisper      # 仅下载 Whisper
#   bash scripts/download-models.sh fish         # 仅下载 Fish Speech
set -euo pipefail

MODELS_BASE="/home/cogito/Desktop/Workshop/ai_data/enjoy-agent/models"
WHISPER_DIR="${MODELS_BASE}/whisper"
FISH_DIR="${MODELS_BASE}/fish-speech"

TARGET="${1:-all}"

echo "[models] 目标目录: $MODELS_BASE"
mkdir -p "$WHISPER_DIR" "$FISH_DIR"

# ── 确保 modelscope 可用 ─────────────────────────────────────────────
if ! python3 -c "import modelscope" 2>/dev/null; then
  echo "[models] 安装 modelscope SDK..."
  pip3 install -q modelscope -i https://mirrors.aliyun.com/pypi/simple/ \
    --trusted-host mirrors.aliyun.com
fi

# ── 下载函数 ─────────────────────────────────────────────────────────
download_whisper() {
  python3 - <<PYEOF
import sys
from pathlib import Path

whisper_dir = "${WHISPER_DIR}"
model_bin = Path(whisper_dir) / "model.bin"

if model_bin.exists():
    print(f"[skip] Whisper model already present at {whisper_dir}")
    sys.exit(0)

print(f"[download] Downloading Systran/faster-whisper-large-v3 to {whisper_dir} ...")
from modelscope import snapshot_download
snapshot_download(
    model_id="Systran/faster-whisper-large-v3",
    local_dir=whisper_dir,
)
print(f"[ok] Whisper model downloaded: {whisper_dir}")
PYEOF
}

download_fish() {
  python3 - <<PYEOF
import sys
from pathlib import Path

fish_dir = "${FISH_DIR}"
# fish-speech 1.5 checkpoint contains .pth weight files
existing = list(Path(fish_dir).glob("*.pth")) + list(Path(fish_dir).glob("*.ckpt"))

if existing:
    print(f"[skip] Fish Speech model already present at {fish_dir} ({existing[0].name})")
    sys.exit(0)

print(f"[download] Downloading fishaudio/fish-speech-1.5 to {fish_dir} ...")
from modelscope import snapshot_download
snapshot_download(
    model_id="fishaudio/fish-speech-1.5",
    local_dir=fish_dir,
)
print(f"[ok] Fish Speech model downloaded: {fish_dir}")
PYEOF
}

# ── 执行下载 ─────────────────────────────────────────────────────────
case "$TARGET" in
  whisper)
    echo "[models] 仅下载 Whisper..."
    download_whisper
    ;;
  fish)
    echo "[models] 仅下载 Fish Speech..."
    download_fish
    ;;
  all|*)
    echo "[models] 下载全部模型..."
    download_whisper
    download_fish
    ;;
esac

echo ""
echo "[models] ✓ 所有模型已就绪"
echo "  Whisper:     $WHISPER_DIR"
echo "  Fish Speech: $FISH_DIR"
