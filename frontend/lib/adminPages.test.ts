import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ADMIN_PAGES, isAdminPage } from "./adminPages";

const ADMIN_DIR = path.resolve(__dirname, "../app/admin");

/** The addresses the router serves under /admin, with a `[slug]` folder written `{slug}`. Sign-in is not a place to send the owner. */
function routes(): string[] {
  return (readdirSync(ADMIN_DIR, { recursive: true }) as string[])
    .filter((file) => path.basename(file) === "page.tsx")
    .map((file) => path.posix.join("/admin", path.dirname(file).split(path.sep).join("/")).replace(/\[(\w+)\]/g, "{$1}"))
    .filter((route) => route !== "/admin/login")
    .sort();
}

describe("the admin pages the assistant is told about", () => {
  it("are exactly the pages the app serves", () => {
    expect(ADMIN_PAGES.map((page) => page.path).sort()).toEqual(routes());
  });
});

describe("isAdminPage", () => {
  it("accepts a page, with a query, an anchor, a trailing slash or a slug filled in", () => {
    for (const good of ["/admin", "/admin/", "/admin/calendar", "/admin/new?series=raft", "/admin/settings/ai#models", "/admin/edit/my-post"]) {
      expect(isAdminPage(good), good).toBe(true);
    }
  });

  it("refuses an address no page answers, and anything that leaves the admin", () => {
    for (const bad of ["/admin/ideas", "/admin/library", "/admin/edit", "/admin/edit/a/b", "/", "/writing", "https://evil.example/admin", "//evil.example", "/admin/../login", "/admin/edit/..", "/administrator", "/admin\\x", 7, null]) {
      expect(isAdminPage(bad), String(bad)).toBe(false);
    }
  });
});
