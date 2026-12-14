#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ -d "$ROOT/.git" ] && command -v git >/dev/null 2>&1; then
  echo "Pulling latest updates via git..."
  git -C "$ROOT" pull --ff-only origin main
else
  TMP_DIR="$(mktemp -d)"
  trap 'rm -rf "$TMP_DIR"' EXIT
  ZIP_PATH="$TMP_DIR/update.zip"
  UNZIP_DIR="$TMP_DIR/unzipped"
  mkdir -p "$UNZIP_DIR"

  if ! curl -fsSL "https://github.com/Ghost4786/AetherTab-Anime/releases/latest/download/AetherTab-extension.zip" -o "$ZIP_PATH"; then
    curl -fsSL "https://github.com/Ghost4786/AetherTab-Anime/archive/refs/heads/main.zip" -o "$ZIP_PATH"
  fi

  unzip -oq "$ZIP_PATH" -d "$UNZIP_DIR"
  SRC_ROOT="$UNZIP_DIR"
  if [ ! -f "$SRC_ROOT/manifest.json" ]; then
    SRC_ROOT="$(find "$UNZIP_DIR" -maxdepth 2 -name manifest.json -exec dirname {} \; | head -n 1)"
  fi

  for item in manifest.json newtab.html popup.html LICENSE assets css data icons js; do
    if [ -e "$SRC_ROOT/$item" ]; then
      cp -rf "$SRC_ROOT/$item" "$ROOT/"
    fi
  done
fi

echo "AetherTab updated cleanly. Open chrome://extensions and click Reload on AetherTab."
