# syntax=docker/dockerfile:1

FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY client ./client
RUN npm run build:client

FROM nginx:1.27-alpine AS runtime

ENV PORT=80
ENV BACKEND_UPSTREAM=http://server:8080
ENV NGINX_ENVSUBST_FILTER="^(PORT|BACKEND_UPSTREAM)$"

COPY client/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/client/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" > /dev/null || exit 1
