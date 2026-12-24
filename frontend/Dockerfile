# ---- builder ----
FROM node:24-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# NEXT_PUBLIC_* are inlined at build time. Client calls the API same-origin (Caddy
# proxies /api), so the URL is "" → relative. Site URL feeds canonical/OG/robots.
# No default: a silently wrong canonical URL is worse than a failed build, and CI
# always passes it (.github/workflows/ci.yml).
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_API_URL="" \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
RUN test -n "$NEXT_PUBLIC_SITE_URL" || { echo "build-arg NEXT_PUBLIC_SITE_URL is required" >&2; exit 1; }
RUN npm run build

# ---- runtime (Next.js standalone) ----
FROM node:24-slim AS runtime
WORKDIR /app
# The commit this image was built from, shown in the footer (CI passes it).
ARG BUILD_SHA=""
# Docker sets HOSTNAME to the container id, and the standalone server binds to
# HOSTNAME, so without this it isn't reachable on loopback (the healthcheck).
ENV BUILD_SHA=$BUILD_SHA \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
# `output: standalone` does NOT bundle public/ — copy it explicitly, or /sw.js,
# /icons/* and /fonts/* 404 in prod (breaking PWA install and the custom fonts).
COPY --from=builder /app/public ./public
COPY scripts/serve.mjs scripts/keptBuildFiles.mjs ./scripts/
EXPOSE 3000
CMD ["node", "scripts/serve.mjs"]
