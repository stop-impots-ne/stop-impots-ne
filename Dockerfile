# =============================================================================
# Stage 1 — Build static Astro site
# =============================================================================
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run check && npm run build

# =============================================================================
# Stage 2 — Hardened non-root Nginx Alpine runtime (port 8080 for Azure)
# =============================================================================
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1

USER 101
CMD ["nginx", "-g", "daemon off;"]
