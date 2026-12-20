#!/usr/bin/env bash
# Renders public/icon.svg into the PNG app icons. Needs Google Chrome and ImageMagick.
# Usage: scripts/render-icons.sh [path/to/logo.svg]   (default: public/icon.svg)
set -euo pipefail
src="$(realpath "${1:-public/icon.svg}")"
tmp="$(mktemp -d)"
printf '<html><body style="margin:0"><img src="file://%s" width="1024" height="1024"></body></html>' "$src" > "$tmp/icon.html"
google-chrome --headless=new --no-sandbox --disable-gpu --hide-scrollbars --window-size=1024,1024 --screenshot="$tmp/icon.png" "file://$tmp/icon.html" >/dev/null 2>&1
convert "$tmp/icon.png" -resize 512x512 public/icon-512.png
convert "$tmp/icon.png" -resize 192x192 public/icon-192.png
convert "$tmp/icon.png" -resize 180x180 public/apple-touch-icon.png
[ "$src" != "$(realpath public/icon.svg)" ] && cp "$src" public/icon.svg
echo "icons written"
