#!/usr/bin/env bash
# Install Jenkins (LTS) from scratch: Java 21 + Jenkins + service enabled.
# Supports Debian/Ubuntu and RHEL/CentOS/Rocky/Alma/Amazon Linux.
set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "Run as root: curl -fsSL <url> | sudo bash"; exit 1; }

echo "[+] Installing Jenkins..."

if command -v apt-get >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y curl ca-certificates fontconfig openjdk-21-jre-headless \
    || apt-get install -y curl ca-certificates fontconfig openjdk-17-jre-headless
  mkdir -p /etc/apt/keyrings
  curl -fsSL https://pkg.jenkins.io/debian-stable/jenkins.io-2026.key \
    -o /etc/apt/keyrings/jenkins-keyring.asc
  echo "deb [signed-by=/etc/apt/keyrings/jenkins-keyring.asc] https://pkg.jenkins.io/debian-stable binary/" \
    > /etc/apt/sources.list.d/jenkins.list
  apt-get update -y
  apt-get install -y jenkins
elif command -v dnf >/dev/null 2>&1 || command -v yum >/dev/null 2>&1; then
  PM=$(command -v dnf || command -v yum)
  $PM install -y curl fontconfig java-21-openjdk || $PM install -y curl fontconfig java-17-openjdk
  curl -fsSL https://pkg.jenkins.io/redhat-stable/jenkins.repo -o /etc/yum.repos.d/jenkins.repo
  rpm --import https://pkg.jenkins.io/redhat-stable/jenkins.io-2026.key
  $PM install -y jenkins
else
  echo "Unsupported OS (no apt/dnf/yum found)"; exit 1
fi

systemctl daemon-reload
systemctl enable --now jenkins

# Wait for the initial admin password to appear
PASS_FILE=/var/lib/jenkins/secrets/initialAdminPassword
for _ in $(seq 1 60); do [ -f "$PASS_FILE" ] && break; sleep 2; done

IP=$(curl -fsS --max-time 3 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
echo
echo "=============================================="
echo " Jenkins is up:  http://${IP}:8080"
echo " Admin password: $(cat "$PASS_FILE" 2>/dev/null || echo 'not ready yet, check: sudo cat '$PASS_FILE)"
echo " (open TCP port 8080 in your cloud firewall / security group)"
echo "=============================================="
