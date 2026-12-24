import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";

const SITE = "https://site.test";
type WorkerEvent = { waitUntil: (work: Promise<unknown>) => void; request?: Request; data?: unknown; respondWith?: (answer: Promise<Response>) => void };

/** Runs `public/sw.js` against `fetchFile`, with caches that hold `kept` to begin with. */
async function worker(fetchFile: (address: string) => Promise<Response>, kept: Record<string, string[]> = {}) {
  const stores = new Map(Object.entries(kept).map(([name, files]) => [name, new Set(files)]));
  const store = (name: string) => stores.get(name) ?? stores.set(name, new Set()).get(name)!;
  const full = (address: string | Request) => new URL(typeof address === "string" ? address : address.url, SITE).href;
  const caches = {
    open: async (name: string) => ({
      keys: async () => [...store(name)].map((url) => ({ url })),
      add: async (address: string) => void ((await fetchFile(full(address))).ok && store(name).add(full(address))),
      addAll: async (addresses: string[]) => addresses.forEach((address) => store(name).add(full(address))),
      put: async (address: string | Request) => void store(name).add(full(address)),
    }),
    delete: async (name: string) => stores.delete(name),
    match: async (address: string | Request) => ([...stores.values()].some((files) => files.has(full(address))) ? new Response("kept") : undefined),
  };
  const handlers = new Map<string, (event: WorkerEvent) => void>();
  const self = { addEventListener: (type: string, handler: (event: WorkerEvent) => void) => handlers.set(type, handler), skipWaiting: async () => undefined, location: { origin: SITE } };
  const source = readFileSync(join(__dirname, "../public/sw.js"), "utf8");
  new Function("self", "caches", "fetch", source)(self, caches, (address: string | Request) => fetchFile(full(address)));
  await new Promise((resolve) => setTimeout(resolve));

  const work: Promise<unknown>[] = [];
  const waitUntil = (promise: Promise<unknown>) => void work.push(promise);
  return {
    install: async () => {
      handlers.get("install")!({ waitUntil });
      await Promise.all(work);
    },
    /** What the page is answered, or `null` where the browser gets the file itself. */
    ask: (path: string, mode?: "navigate") => {
      let answer: Promise<Response> | null = null;
      // A script cannot make a request that navigates, so the worker is told that this is one.
      const request = Object.defineProperty(new Request(`${SITE}${path}`), "mode", { value: mode ?? "no-cors" });
      handlers.get("fetch")!({ waitUntil, request, respondWith: (given) => (answer = given) });
      return answer as Promise<Response> | null;
    },
    tell: async (data: unknown) => {
      handlers.get("message")!({ waitUntil, data });
      await Promise.all(work);
    },
    done: () => Promise.all(work),
    files: (name: string) => [...store(name)].map((url) => url.slice(SITE.length)),
  };
}

it("saves the offline page with the files named in its tags and in its inline page data", async () => {
  const html = '<link href="/_next/static/a.css"><script src="/_next/static/b.js"></script><script>push([1,"[\\"/_next/static/c.js\\",\\"/_next/static/b.js\\"]"])</script>';
  const site = await worker(async () => new Response(html));

  await site.install();

  expect(site.files("pages-v1")).toEqual(["/offline"]);
  expect(site.files("assets-v1")).toEqual(["/_next/static/a.css", "/_next/static/b.js", "/_next/static/c.js"]);
});

it("leaves a file it does not have to the browser, so a page never waits for the worker", async () => {
  const site = await worker(() => new Promise(() => undefined));

  expect(site.ask("/_next/static/new.js")).toBeNull();
});

it("keeps a copy of a new file and answers with it the next time", async () => {
  const fetchFile = vi.fn(async () => new Response("new"));
  const site = await worker(fetchFile);
  site.ask("/_next/static/new.js");
  await site.done();

  expect(await (await site.ask("/_next/static/new.js"))?.text()).toBe("kept");
  expect(fetchFile).toHaveBeenCalledOnce();
});

it("answers with what an earlier visit kept", async () => {
  const site = await worker(async () => new Response("new"), { "assets-v1": [`${SITE}/_next/static/old.js`] });

  expect(await (await site.ask("/_next/static/old.js"))?.text()).toBe("kept");
});

const away = (status: number, state?: string) => new Response("away", { status, headers: state ? { "X-Site-State": state } : {} });
const READ = `${SITE}/writing/wal`;

it.each([
  ["the gateway's page where nothing was saved", away(503, "away"), "/writing/new", "away"],
  ["the saved article where there is one", away(503, "away"), "/writing/wal", "kept"],
  ["the saved article while the site is closed", away(503, "closed"), "/writing/wal", "kept"],
  ["the maintenance page and not a saved Home while the site is closed", away(503, "closed"), "/", "away"],
  ["the kept page in place of Cloudflare's when the whole server is gone", away(522), "/writing/new", "kept"],
  ["the site's own error page as it is", away(500), "/writing/wal", "away"],
])("gives a reader %s", async (_, answer, path, expected) => {
  const site = await worker(async () => answer, { "pages-v1": [READ, `${SITE}/`], "backup-v1": [`${SITE}/unavailable`] });

  expect(await (await site.ask(path, "navigate"))?.text()).toBe(expected);
});

it("keeps the page for a gone server with the drawing of the theme that is on, and nothing of an older one", async () => {
  const files = JSON.stringify({ christmas: ["scene.js", "christmas-1.js"] });
  const site = await worker(async (address) => new Response(address.endsWith("files.json") ? files : "x"), { "backup-v1": [`${SITE}/_next/static/backup/autumn-1.js`] });

  await site.tell({ type: "keep-pages", files: [], theme: "christmas" });

  expect(site.files("backup-v1")).toEqual(["/unavailable", "/_next/static/backup/scene.js", "/_next/static/backup/christmas-1.js"]);
});

it("saves the offline page anew with the drawings a page says it needs", async () => {
  const site = await worker(async () => new Response('<script src="/_next/static/page-2.js"></script>'), { "pages-v1": [`${SITE}/offline`] });

  await site.tell({ type: "keep-pages", theme: null, files: [`${SITE}/_next/static/christmas-2.js`] });

  expect(site.files("assets-v1")).toEqual(["/_next/static/page-2.js", "/_next/static/christmas-2.js"]);
});

it("keeps the copy it has when the new one cannot be fetched whole", async () => {
  const site = await worker(async (address) => new Response("[]", { status: address.endsWith("/unavailable") ? 503 : 200 }), { "backup-v1": [`${SITE}/unavailable`] });

  await site.tell({ type: "keep-pages", files: [], theme: null });

  expect(site.files("backup-v1")).toEqual(["/unavailable"]);
});
