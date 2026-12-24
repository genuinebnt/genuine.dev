# ---- dependencies first (cargo-chef) ----
# The recipe lists only the dependency graph, so the `cook` layer is reused (from the CI layer
# cache) until Cargo.toml or Cargo.lock change; a code-only change compiles just this crate.
FROM rust:1-bookworm AS chef
RUN cargo install cargo-chef --locked --quiet && rustup target add wasm32-unknown-unknown \
 && apt-get update && apt-get install -y --no-install-recommends brotli && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM chef AS plan
COPY . .
RUN cargo chef prepare --recipe-path recipe.json

FROM chef AS builder
# Server-side deploys pass 1 so the build leaves a core for the sites on the box; CI keeps every core.
ARG CARGO_BUILD_JOBS=default
ENV CARGO_BUILD_JOBS=$CARGO_BUILD_JOBS
COPY --from=plan /app/recipe.json recipe.json
RUN cargo chef cook --release --locked --recipe-path recipe.json
COPY . .
# Server binary runs the app; `seed` is an operator-triggered CLI for demo/
# placeholder content (see backend/src/bin/seed.rs) — not run automatically;
# `healthcheck` is the compose health probe (the runtime image has no curl).
RUN cargo build --release --locked --bin genuine-dev --bin seed --bin reset-password --bin healthcheck && mkdir /gateway-notes
# The admin editor's renderer: the same crate, as WASM, served by the API (/api/editor/render.wasm).
# `gzip -c` because cargo hard-links the artifact into deps/, and gzip refuses to compress a file with links.
# Brotli takes seconds at its best level, so it is done here and not per request: it is a quarter smaller than gzip.
RUN cargo build --profile wasm --locked -p genuine-render-wasm --target wasm32-unknown-unknown \
 && cd target/wasm32-unknown-unknown/wasm \
 && gzip -9 -c genuine_render_wasm.wasm > genuine_render_wasm.wasm.gz \
 && brotli --best --lgwin=24 -c genuine_render_wasm.wasm > genuine_render_wasm.wasm.br

# ---- runtime ----
# Distroless: glibc + ca-certificates, no shell or package manager — tiny (~25 MB
# base) and low attack surface. `nonroot` runs as uid/gid 65532, so the host uploads
# dir must be chowned to 65532 (see the runbook) to stay writable across redeploys.
FROM gcr.io/distroless/cc-debian12:nonroot AS runtime
WORKDIR /app
# A new volume takes over the owner of the folder it is mounted on, and this server writes there as `nonroot`.
COPY --from=builder --chown=65532:65532 /gateway-notes /gateway-notes
COPY --from=builder /app/target/release/genuine-dev /app/genuine-dev
COPY --from=builder /app/target/release/seed /app/seed
COPY --from=builder /app/target/release/reset-password /app/reset-password
COPY --from=builder /app/target/release/healthcheck /app/healthcheck
COPY --from=builder /app/target/wasm32-unknown-unknown/wasm/genuine_render_wasm.wasm /app/render.wasm
COPY --from=builder /app/target/wasm32-unknown-unknown/wasm/genuine_render_wasm.wasm.gz /app/render.wasm.gz
COPY --from=builder /app/target/wasm32-unknown-unknown/wasm/genuine_render_wasm.wasm.br /app/render.wasm.br
# The commit this image was built from, reported by /api/status (CI passes it).
ARG BUILD_SHA=""
ENV BUILD_SHA=$BUILD_SHA \
    BIND_ADDR=0.0.0.0:3001 \
    RUST_LOG=info \
    UPLOAD_DIR=/app/uploads \
    RENDER_WASM_PATH=/app/render.wasm
EXPOSE 3001
CMD ["/app/genuine-dev"]
