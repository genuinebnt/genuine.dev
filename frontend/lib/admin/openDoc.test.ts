import { afterEach, expect, it, vi } from "vitest";
import { adminOpenDoc } from "./client";

afterEach(() => vi.unstubAllGlobals());

it("opens a post with one question to the server, its pending changes included", async () => {
  const asked: string[] = [];
  const open = { slug: "wal", body_markdown: "pending", version: "200", pending: { version: "300", saved_at: 1, by_assistant: true, writer: null } };
  vi.stubGlobal("fetch", async (url: string) => (asked.push(url), new Response(JSON.stringify(open))));

  expect(await adminOpenDoc("wal")).toMatchObject(open);
  expect(asked).toHaveLength(1);
  expect(asked[0]).toContain("/api/admin/docs/wal/open");
});

it("fails when the pending changes cannot be read, and does not pass off the live text as all there is", async () => {
  vi.stubGlobal("fetch", async () => new Response("{}", { status: 503 }));
  await expect(adminOpenDoc("wal")).rejects.toMatchObject({ status: 503 });
});
