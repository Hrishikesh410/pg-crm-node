# AWAAS OS — Simple PG & Co-Living Management System (Node.js + Express)

A complete, production-ready web application designed to be effortless for PG owners and admins in India — migrated from Spring Boot to Node.js & Express with identical functionality, API contract, and MySQL 8 database schema, unified under a single root `package.json` and `node_modules`.

## Tech Stack
- **Frontend (`/client`)**: React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Axios, Recharts, Lucide React, Vitest + React Testing Library.
- **Backend (`/server`)**: Node.js 20, Express 4, TypeScript, `mysql2` (connection pool + transactions + `SELECT ... FOR UPDATE`), HTTP-only session cookies (`PG_CRM_SESSION`) + Double-Submit CSRF (`XSRF-TOKEN` / `X-XSRF-TOKEN`), `bcryptjs`, `helmet`, `multer`, `zod`, `node-cron`, Flyway-compatible SQL migrations (`V1`–`V4`), Vitest + Supertest.
- **Database**: MySQL 8 via Docker Compose (`docker-compose.yml`). Works seamlessly against both fresh databases and existing databases created by the Spring Boot app.

## Quick Start

### 1. Install Dependencies (Single root `package.json` & `node_modules`)
```bash
npm install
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

## Default Owner Login
- **Email**: `owner@pgcrm.local` (override with `OWNER_EMAIL`)
- **Password**: `PgCrm@2026` (override with `OWNER_PASSWORD`)

## Automated Tests & Production Build
```bash
# Run all server + client tests
npm test

# Build both server (TypeScript -> server/dist) and client (Vite -> client/dist)
npm run build

# Start production server
npm start
```
