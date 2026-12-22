import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/** Runs `public/sw.js` against a site that answers every address, and returns what each cache holds after install. */
async function install(offlineHtml: string): Promise<Map<string, string[]>> {
  const saved = new Map<string, string[]>();
  const add = (cache: string, urls: string[]) => saved.set(cache, [...(saved.get(cache) ?? []), ...urls]);
  const caches = { open: async (name: string) => ({ addAll: async (urls: string[]) => add(name, urls), put: async (url: string) => add(name, [url]) }) };
  let installed: Promise<unknown> = Promise.reject(new Error("no install handler"));
  installed.catch(() => undefined);
  const self = {
    addEventListener: (type: string, handler: (event: { waitUntil: (work: Promise<unknown>) => void }) => void) => {
      if (type === "install") handler({ waitUntil: (work) => (installed = work) });
    },
    skipWaiting: async () => undefined,
  };
  const source = readFileSync(join(__dirname, "../public/sw.js"), "utf8");
  new Function("self", "caches", "fetch", source)(self, caches, async () => new Response(offlineHtml));
  await installed;
  return saved;
}

it("saves the offline page with the files named in its tags and in its inline page data", async () => {
  const saved = await install('<link href="/_next/static/a.css"><script src="/_next/static/b.js"></script><script>push([1,"[\\"/_next/static/c.js\\",\\"/_next/static/b.js\\"]"])</script>');
  expect(saved.get("pages-v1")).toEqual(["/offline"]);
  expect(saved.get("assets-v1")).toEqual(["/_next/static/a.css", "/_next/static/b.js", "/_next/static/c.js"]);
});
