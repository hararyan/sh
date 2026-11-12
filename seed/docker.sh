#!/usr/bin/env bash
# Install Docker Engine using Docker's official convenience script,
# enable it on boot, and add the invoking user to the docker group.
set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "Run as root: curl -fsSL <url> | sudo bash"; exit 1; }

echo "[+] Installing Docker..."
command -v curl >/dev/null 2>&1 || {
  if command -v apt-get >/dev/null 2>&1; then apt-get update -y && apt-get install -y curl ca-certificates
  else "$(command -v dnf || command -v yum)" install -y curl; fi
}

curl -fsSL https://get.docker.com | sh

systemctl enable --now docker

if [ -n "${SUDO_USER:-}" ] && [ "$SUDO_USER" != "root" ]; then
  usermod -aG docker "$SUDO_USER"
  echo "[+] Added $SUDO_USER to the docker group (log out/in to use docker without sudo)."
fi

docker --version
docker compose version || true
echo "[✓] Docker installed."
