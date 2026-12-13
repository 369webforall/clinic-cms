#!/usr/bin/env bash
# Start Cloudflare Tunnel for Clinic CMS
set -euo pipefail
if ! command -v cloudflared >/dev/null 2>&1; then
  echo "Install cloudflared first: https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/"
  exit 1
fi
exec cloudflared tunnel run clinic-cms
