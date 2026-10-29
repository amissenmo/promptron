# =============================================================================
# Stage 1: Dependencies & Production Frontend Asset Builder
# =============================================================================
FROM node:22-alpine AS builder

WORKDIR /app

# Install build dependencies
COPY package.json package-lock.json* ./
RUN npm ci

# Copy application source and compile Vite production bundle
COPY . .
RUN npm run build

# =============================================================================
# Stage 2: Lightweight Production Runtime (Ubuntu VPS / Hetzner Ready)
# =============================================================================
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV PROMPTRON_DATA_DIR=/app/.data
ENV DB_MIGRATION_STRATEGY=safe-up-only
ENV DB_ALLOW_DESTRUCTIVE_SYNC=false

# Ensure persistent data directory exists and is declared as a mount volume
RUN mkdir -p /app/.data
VOLUME ["/app/.data"]

# Copy package manifests and install production + tsx runtime dependencies
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev && npm install tsx

# Copy compiled frontend assets and backend server runtime (never copy local .data)
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/src ./src
COPY --from=builder /app/index.html ./index.html
COPY --from=builder /app/firebase-applet-config.json ./firebase-applet-config.json

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/jobs/stats || exit 1

CMD ["npx", "tsx", "server.ts"]
