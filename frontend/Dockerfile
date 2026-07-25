# ---- builder ----
FROM node:24-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# NEXT_PUBLIC_* are inlined at build time. Client calls the API same-origin (Caddy
# proxies /api), so the URL is "" → relative. Site URL feeds canonical/OG/robots.
ARG NEXT_PUBLIC_SITE_URL=https://genuine.dev
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_API_URL="" \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
RUN npm run build

# ---- runtime (Next.js standalone) ----
FROM node:24-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
# `output: standalone` does NOT bundle public/ — copy it explicitly, or /sw.js,
# /icons/* and /fonts/* 404 in prod (breaking PWA install and the custom fonts).
COPY --from=builder /app/public ./public
EXPOSE 3000
CMD ["node", "server.js"]
