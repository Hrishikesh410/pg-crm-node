# syntax=docker/dockerfile:1

FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY server ./server
RUN npm run build:server \
  && find server/dist -type f \( -name '*.map' -o -name '*.test.js' -o -name '*.test.d.ts' \) -delete

FROM node:20-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Keep compiled application code and migration SQL readable by non-root user, not writable
COPY --from=build /app/server/dist ./server/dist

# Ensure upload directories exist and are writable by the non-root node user
RUN mkdir -p /app/uploads/resident-docs /app/uploads/branding-logos \
             /app/server/uploads/resident-docs /app/server/uploads/branding-logos \
  && chown -R node:node /app/uploads /app/server/uploads \
  && chmod -R 750 /app/uploads /app/server/uploads

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-8080}/api/health" > /dev/null || exit 1

CMD ["node", "server/dist/index.js"]
