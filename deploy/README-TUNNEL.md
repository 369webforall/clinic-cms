# Cloudflare Tunnel — remote access to Clinic CMS

Run the app on the **clinic LAN** (PostgreSQL + Next.js local).  
Expose only the web UI securely with Cloudflare Tunnel — **no open inbound ports**.

## Prerequisites

1. Cloudflare account + a domain on Cloudflare DNS
2. App running locally: `pnpm start` (or `pnpm dev` for testing) on port 3000
3. Install cloudflared: https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/

## Quick start

```bash
# 1. Login
cloudflared tunnel login

# 2. Create tunnel
cloudflared tunnel create clinic-cms

# 3. Route DNS (replace with your domain)
cloudflared tunnel route dns clinic-cms clinic.yourdomain.com

# 4. Config
cp deploy/cloudflared-config.example.yml ~/.cloudflared/config.yml
# Edit tunnel ID + credentials path + hostname

# 5. Run tunnel (keep process alive — use systemd/PM2 in production)
cloudflared tunnel run clinic-cms
```

## App env for public URL

When accessing via HTTPS domain, set:

```env
AUTH_URL="https://clinic.yourdomain.com"
AUTH_TRUST_HOST="true"
```

Restart Next.js after changing env.

## Optional: Cloudflare Access

Add a Cloudflare Access policy on `clinic.yourdomain.com` so only clinic staff emails can reach the login page (extra layer on top of Auth.js).

## Production process tips

- Run Next with `pnpm build && pnpm start`
- Run PostgreSQL on localhost only (do not expose 5432)
- Run cloudflared as a systemd service
- Prefer Tailscale if you want fully private VPN access instead of a public hostname

## Tailscale alternative

```bash
# On clinic server and doctor laptop
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
# Open http://100.x.y.z:3000 from any device on your tailnet
```

No public DNS required. Good for small clinics.
