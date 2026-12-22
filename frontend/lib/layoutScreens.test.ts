import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { SCREENS } from "../parity/review/layout-screens.mjs";

/** Pages the layout check cannot open on seeded data: each needs a mailed token, a draft in hand or a print dialog. */
const UNCHECKED = [
  "/comments/confirm/[token]",
  "/comments/stop/[token]",
  "/draft-preview",
  "/newsletter/check",
  "/newsletter/confirm/[token]",
  "/newsletter/digest/[token]/[mode]",
  "/newsletter/topics/[token]/[topic]",
  "/newsletter/unsubscribe/[token]",
  "/r/[token]",
  "/series/[slug]/print",
  "/til/[slug]",
  "/wiki/[book]",
  "/wiki/[book]/[slug]",
];

const app = resolve(__dirname, "../app");
const routes = (directory: string, prefix = ""): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return routes(join(directory, entry.name), `${prefix}/${entry.name}`);
    return entry.name === "page.tsx" ? [prefix || "/"] : [];
  });

const opens = (route: string) => {
  const pattern = new RegExp(`^${route.replace(/\[[^\]]+\]/g, "[^/]+")}$`);
  return SCREENS.some((screen) => pattern.test(screen.route));
};

describe("layout check coverage", () => {
  it("opens every page of the app, or says why not", () => {
    expect(routes(app).filter((route) => !UNCHECKED.includes(route) && !opens(route))).toEqual([]);
  });

  it("lists no exception for a page that is gone", () => {
    const all = routes(app);
    expect(UNCHECKED.filter((route) => !all.includes(route))).toEqual([]);
  });
});
