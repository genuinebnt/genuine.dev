/**
 * Liveness probe for the compose healthcheck (`docker compose up --wait`).
 * Deliberately touches neither the API nor rendering, so a slow backend can't
 * mark the frontend unhealthy. Not public: Caddy sends `/healthz` to the backend.
 */
export const dynamic = "force-static";

export function GET() {
  return new Response("ok", { headers: { "Cache-Control": "no-store" } });
}
