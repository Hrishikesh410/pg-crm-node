#!/usr/bin/env bash
# One-time bootstrap script for an AWS Free Tier EC2 instance (Ubuntu 22.04/24.04 or Amazon Linux 2023).
# - Adds a 2 GB swap file so 1 GB RAM micro instances never OOM during Docker builds or runtime.
# - Installs Docker Engine and Docker Compose plugin (100% free).
set -euo pipefail

echo "==> 1. Configuring 2 GB swap space (prevents OOM on 1 GB RAM micro instances)..."
if ! swapon --show | grep -q '/swapfile'; then
  sudo fallocate -l 2G /swapfile || sudo dd if=/dev/zero of=/swapfile bs=1M count=2048
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  if ! grep -q '/swapfile' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  fi
  echo "    Swap enabled."
else
  echo "    Swap already active."
fi

echo "==> 2. Installing Docker & Docker Compose..."
if command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update -y
  sudo apt-get install -y ca-certificates curl git
  if ! command -v docker >/dev/null 2>&1; then
    curl -fsSL https://get.docker.com | sudo sh
  fi
  sudo apt-get install -y docker-compose-plugin
elif command -v dnf >/dev/null 2>&1; then
  sudo dnf update -y
  sudo dnf install -y docker git
  sudo systemctl enable --now docker
  if ! docker compose version >/dev/null 2>&1; then
    sudo mkdir -p /usr/local/lib/docker/cli-plugins
    ARCH=$(uname -m)
    sudo curl -SL "https://github.com/docker/compose/releases/latest/download/docker-compose-linux-${ARCH}" \
      -o /usr/local/lib/docker/cli-plugins/docker-compose
    sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
  fi
else
  echo "Unsupported OS package manager. Install Docker + Compose manually."
  exit 1
fi

sudo usermod -aG docker "$USER" || true

echo "==> Done! Log out and log back in (or run 'newgrp docker'), then follow DEPLOY_AWS_FREE_TIER.md."
