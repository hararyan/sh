#!/usr/bin/env bash
# Install and enable Nginx.
set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "Run as root: curl -fsSL <url> | sudo bash"; exit 1; }

echo "[+] Installing Nginx..."
if command -v apt-get >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y nginx
elif command -v dnf >/dev/null 2>&1 || command -v yum >/dev/null 2>&1; then
  PM=$(command -v dnf || command -v yum)
  $PM install -y nginx
else
  echo "Unsupported OS"; exit 1
fi

systemctl enable --now nginx
echo "[✓] Nginx running on port 80 (open it in your cloud firewall)."
