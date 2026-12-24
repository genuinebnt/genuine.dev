import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";

const SITE = "https://site.test";
type WorkerEvent = { waitUntil: (work: Promise<unknown>) => void; request?: Request; respondWith?: (answer: Promise<Response>) => void };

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
    ask: (path: string) => {
      let answer: Promise<Response> | null = null;
      handlers.get("fetch")!({ waitUntil, request: new Request(`${SITE}${path}`), respondWith: (given) => (answer = given) });
      return answer as Promise<Response> | null;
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
