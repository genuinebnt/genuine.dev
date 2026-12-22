import { afterEach, describe, expect, it, vi } from "vitest";
import { adminRestoreLifecycle } from "./client";

afterEach(() => vi.unstubAllGlobals());

async function sentFor(before: Parameters<typeof adminRestoreLifecycle>[0]) {
  const fetched = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetched);
  await adminRestoreLifecycle(before);
  return JSON.parse(String(fetched.mock.calls[0][1]?.body));
}

describe("adminRestoreLifecycle", () => {
  it("sends the publish date back, so the server knows it is not a new post", async () => {
    const before = { slug: "queues", status: "published" as const, scheduled_at: null, published_at: "2026-09-08T10:00:00Z" };
    expect(await sentFor(before)).toEqual({ status: "published", published_at: "2026-09-08T10:00:00Z" });
  });

  it("sends a scheduled document its slot back and no publish date", async () => {
    const before = { slug: "queues", status: "scheduled" as const, scheduled_at: "2027-01-04T09:00:00Z", published_at: null };
    expect(await sentFor(before)).toEqual({ status: "scheduled", scheduled_at: "2027-01-04T09:00:00Z" });
  });
});
