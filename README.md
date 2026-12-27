# PG CRM — Simple PG & Co-Living Management System (Node.js + Express)

A complete, production-ready multi-tenant web application designed for PG and co-living owners and admins in India — built with React, Node.js, Express, and MySQL 8 under a single root `package.json` and `node_modules`.

## Tech Stack
- **Frontend (`/client`)**: React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Axios, Recharts, Lucide React, Vitest + React Testing Library.
- **Backend (`/server`)**: Node.js 20, Express 4, TypeScript, `mysql2` (connection pool + transactions + `SELECT ... FOR UPDATE` + optional TLS via `DB_SSL`), MySQL-backed HTTP-only session cookies (`PG_CRM_SESSION`) + Double-Submit CSRF (`XSRF-TOKEN` / `X-XSRF-TOKEN`), `bcryptjs`, `helmet`, `multer` (magic-byte file validation), `@aws-sdk/client-s3` (Railway Buckets / AWS S3), `zod`, `node-cron`, advisory-locked SQL migrations (`V1`–`V5`), Vitest + Supertest.
- **Database**: MySQL 8 via Docker Compose (`docker-compose.yml`), Railway MySQL, or AWS RDS MySQL 8.

## Quick Start (Local Development)

### 1. Install Dependencies (Single root `package.json` & `node_modules`)
```bash
npm ci
```

### 2. Start MySQL 8
```bash
docker compose up -d
```

### 3. Run Backend & Frontend
```bash
# Run both server (port 8080) and client (port 5173) together:
npm run dev

# Or run separately:
npm run dev:server
npm run dev:client
```
- Backend API: `http://localhost:8080/api`
- Frontend App: `http://localhost:5173`

## Default Owner Login (Local Development Only)
- **Email**: `owner@pgcrm.local` (override with `OWNER_EMAIL`)
- **Password**: `PgCrm@2026` (override with `OWNER_PASSWORD`)

> In production (`NODE_ENV=production`), development defaults are disabled and the server fails fast unless `SESSION_SECRET`, database credentials, `COOKIE_SECURE=true`, and explicit `SEED_ENABLED=true|false` (with strong `OWNER_*` credentials if `true`) are configured. See `.env.example` for all supported variables.

## Deployment
- **Railway**: Uses `server/Dockerfile` (non-root `node` runtime) and `client/Dockerfile` (Nginx reverse proxy with `/api/*` forwarding, `/healthz`, and SPA fallback) with Railway MySQL and Railway Buckets (`STORAGE_DRIVER=s3`, `S3_FORCE_PATH_STYLE=true`).
- **AWS Free Tier**: Compatible with EC2 (`t2.micro`/`t3.micro`) + RDS MySQL 8 (`DB_SSL=true`) + Amazon S3 (`STORAGE_DRIVER=s3`, `S3_ENDPOINT=https://s3.<region>.amazonaws.com`, `S3_FORCE_PATH_STYLE=false`) + Let's Encrypt HTTPS. See [DEPLOY_AWS_FREE_TIER.md](./DEPLOY_AWS_FREE_TIER.md).

## Automated Tests & Production Build
```bash
# Run all server + client tests
npm test

# Build both server (TypeScript -> server/dist) and client (Vite -> client/dist)
npm run build

# Start production server
npm start
```
