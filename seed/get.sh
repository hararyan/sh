#!/usr/bin/env bash
# Router: install one or many tools in a single command.
#   curl -fsSL https://YOUR-SITE/get.sh | sudo bash -s jenkins docker nginx
# Edit BASE below once after you deploy the site.
set -euo pipefail

BASE="${DEVOPS_BASE:-https://YOUR-SITE.example}"

[ "$#" -ge 1 ] || { echo "usage: get.sh <tool> [tool...]   (e.g. jenkins docker nginx)"; exit 1; }

for tool in "$@"; do
  case "$tool" in *[!a-zA-Z0-9_-]*) echo "bad tool name: $tool"; exit 1;; esac
  echo ">>> $tool"
  curl -fsSL "$BASE/$tool.sh" | bash
done
