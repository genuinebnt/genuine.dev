import { afterEach, expect, it, vi } from "vitest";
import { adminOpenDoc } from "./client";

const live = { slug: "wal", status: "published", title: "WAL", body_markdown: "live", version: "200" };

function serverWith(copy: Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => (url.endsWith("/working-copy") ? copy : new Response(JSON.stringify(live)))),
  );
}

afterEach(() => vi.unstubAllGlobals());

it("opens the live text when there are no pending changes", async () => {
  serverWith(new Response("{}", { status: 404 }));
  expect(await adminOpenDoc("wal")).toMatchObject({ body_markdown: "live", version: "200" });
});

it("does not pass off the live text as all there is when the pending changes cannot be read", async () => {
  serverWith(new Response("{}", { status: 503 }));
  await expect(adminOpenDoc("wal")).rejects.toMatchObject({ status: 503 });
});

it("asks for the post and its pending changes in one trip", async () => {
  const asked: string[] = [];
  vi.stubGlobal("fetch", (url: string) => (asked.push(url), new Promise(() => {})));
  void adminOpenDoc("wal");
  await Promise.resolve();
  expect(asked).toHaveLength(2);
});
