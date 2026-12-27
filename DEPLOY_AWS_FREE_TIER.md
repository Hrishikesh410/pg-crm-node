# Deploying PG CRM on AWS Free Tier ($0 Setup)

This setup runs the entire stack (**React SPA + Nginx + Node.js 20 / Express + MySQL 8 + optional free Let's Encrypt HTTPS**) on a **single AWS Free Tier EC2 instance** (`t3.micro` or `t4g.micro`, 1 GB RAM) with zero paid add-ons.

---

## 1. Launch a Free Tier EC2 Instance
1. In the AWS Console (**Mumbai `ap-south-1`** recommended for India), go to **EC2 → Launch Instance**:
   - **AMI:** Ubuntu Server 24.04 LTS (Free tier eligible)
   - **Instance type:** `t3.micro` (or `t4g.micro` ARM — both supported by our Dockerfiles)
   - **Storage:** `20 GB gp3` (fits well within the 30 GB EBS free allowance)
   - **Security Group (Inbound rules):**
     - `22 (SSH)` — **My IP** only
     - `80 (HTTP)` — `0.0.0.0/0`
     - `443 (HTTPS)` — `0.0.0.0/0`
     - *(Do NOT open port 3306 or 8080 — MySQL and the Node.js backend stay private inside Docker.)*
2. Immediately set an **AWS Budget Alert** at **$1** under *Billing → Budgets* so you're alerted before any Free Tier credits run out.

---

## 2. Bootstrap the EC2 Server (One-Time)
SSH into your instance and run:

```bash
git clone <YOUR_REPO_URL> pg-crm
cd pg-crm
./deploy/aws-ec2-setup.sh
```

Log out and SSH back in (or run `newgrp docker`) so Docker permissions take effect.
This adds a **2 GB swap file** (essential so a 1 GB RAM instance never runs out of memory during builds or traffic) and installs Docker + Docker Compose.

---

## 3. Configure Production Environment
```bash
cp .env.prod.example .env.prod
nano .env.prod
```

Fill in strong random passwords for `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`, and `OWNER_PASSWORD`, and set `OWNER_NAME` / `OWNER_EMAIL`.

### Option A — Quick Start on EC2 Public IP (HTTP, no domain needed)
In `.env.prod`:
```env
COOKIE_SECURE=false
CORS_ALLOWED_ORIGINS=http://<YOUR_EC2_PUBLIC_IP>
```
Start the stack:
```bash
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
```
Open `http://<YOUR_EC2_PUBLIC_IP>` in your browser.

### Option B — 100% Free HTTPS (Recommended, using DuckDNS + Let's Encrypt)
1. Create a free subdomain at https://www.duckdns.org (e.g., `mypgcrm.duckdns.org`) and point it to your EC2 public IP.
2. In `.env.prod`:
```env
APP_DOMAIN=mypgcrm.duckdns.org
COOKIE_SECURE=true
CORS_ALLOWED_ORIGINS=https://mypgcrm.duckdns.org
```
3. Start with the Caddy HTTPS overlay:
```bash
docker compose --env-file .env.prod -f docker-compose.prod.yml -f docker-compose.https.yml up -d --build
```
Caddy automatically obtains and renews a free Let's Encrypt TLS certificate. Open `https://mypgcrm.duckdns.org`.

---

## 4. Lock Down Seeding After First Login
Once you verify you can sign in with your owner account:
1. Edit `.env.prod` and set `SEED_ENABLED=false`.
2. Restart only the backend:
```bash
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --no-deps server
```

---

## 5. Enable Free Automated Daily Backups
Back up MySQL + uploaded KYC documents nightly (14-day retention):
```bash
crontab -e
```
Add:
```cron
30 2 * * * /home/ubuntu/pg-crm/deploy/backup-db.sh >> /home/ubuntu/pg-crm/backups/backup.log 2>&1
```

---

## 6. Updating After Code Changes
```bash
cd ~/pg-crm
git pull
# HTTP mode:
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
# OR HTTPS mode:
docker compose --env-file .env.prod -f docker-compose.prod.yml -f docker-compose.https.yml up -d --build
```
