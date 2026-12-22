#!/usr/bin/env bash
# Renders public/icon.svg into the PNG app icons. Needs Google Chrome and ImageMagick.
# Usage: scripts/render-icons.sh [path/to/logo.svg]   (default: public/icon.svg)
# The logo needs its drawing in <g id="art"> and its dark-mode rule on one line (dropped for the PNGs).
set -euo pipefail
src="$(realpath "${1:-public/icon.svg}")"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# shoot <svg> <css for #art> <out.png>: 1024 px picture with a transparent page behind it
shoot() {
  { printf '<html><style>body{margin:0}svg{display:block;width:1024px;height:1024px}#art{%s}</style><body>' "$2"
    sed '/prefers-color-scheme/d' "$1"
    printf '</body></html>'; } > "$tmp/icon.html"
  google-chrome --headless=new --no-sandbox --disable-gpu --hide-scrollbars --default-background-color=00000000 --window-size=1024,1024 --screenshot="$3" "file://$tmp/icon.html" >/dev/null 2>&1
}
# Android launchers crop to a circle of radius 40 %, so the drawing is scaled down for them.
safe='transform-origin:512px 512px;transform:scale(.88)'

shoot "$src" '' "$tmp/icon.png"
shoot "$src" "$safe" "$tmp/maskable.png"
shoot design/logo/e-glas-mono.svg "$safe" "$tmp/mono.png"
# iOS wants opaque pictures, so no alpha channel here.
convert "$tmp/icon.png" -alpha off -resize 512x512 public/icon-512.png
convert "$tmp/icon.png" -alpha off -resize 192x192 public/icon-192.png
convert "$tmp/icon.png" -alpha off -resize 180x180 public/apple-touch-icon.png
convert "$tmp/maskable.png" -alpha off -resize 512x512 public/icon-maskable-512.png
convert "$tmp/mono.png" -resize 512x512 public/icon-monochrome-512.png
[ "$src" = "$(realpath public/icon.svg)" ] || cp "$src" public/icon.svg
echo "icons written"
