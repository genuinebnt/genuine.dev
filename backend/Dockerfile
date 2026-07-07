# ---- builder ----
FROM rust:1-bookworm AS builder
WORKDIR /app
COPY . .
# Only the server binary is needed at runtime (it self-migrates/seeds on start).
RUN cargo build --release --bin genuine-dev

# ---- runtime ----
# Distroless: glibc + ca-certificates, no shell or package manager — tiny (~25 MB
# base) and low attack surface. `nonroot` runs as uid/gid 65532, so the host uploads
# dir must be chowned to 65532 (see the runbook) to stay writable across redeploys.
FROM gcr.io/distroless/cc-debian12:nonroot AS runtime
WORKDIR /app
COPY --from=builder /app/target/release/genuine-dev /app/genuine-dev
ENV BIND_ADDR=0.0.0.0:3001 \
    RUST_LOG=info \
    UPLOAD_DIR=/app/uploads
EXPOSE 3001
CMD ["/app/genuine-dev"]
