import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_BRAND, pageTitle, titleTemplate } from "./pageTitle";
import { DEFAULT_SITE_PROFILE } from "./siteProfile";

describe("pageTitle", () => {
  it("falls back to the default brand, never the hostname", () => {
    expect(pageTitle("404")).toBe("404 · Genuine's blog");
  });

  it("uses a configured brand when given", () => {
    expect(pageTitle("Offline", "Basil")).toBe("Offline · Basil");
  });

  it("keeps the site profile default in step with the tab-title default", () => {
    expect(DEFAULT_SITE_PROFILE.brand).toBe(DEFAULT_BRAND);
  });
});

describe("titleTemplate", () => {
  it("shows the bare brand on a page with no title and brands every other title", () => {
    const { default: fallback, template } = titleTemplate(DEFAULT_SITE_PROFILE.brand);
    expect(fallback).toBe("Genuine's blog");
    expect(template.replace("%s", "Wiki")).toBe("Wiki · Genuine's blog");
  });
});

describe("route titles", () => {
  const appDir = join(__dirname, "..", "app");
  const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? sources(join(dir, entry.name)) : /\.tsx?$/.test(entry.name) ? [join(dir, entry.name)] : [],
    );

  it("never hardcodes the hostname or the old brand into a title", () => {
    const offenders = sources(appDir).filter((file) =>
      /(title\s*[:=]|document\.title\s*=)[^\n]*(genuine\.dev|genuinebasil)/.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("sets the tab title through pageTitle on every client-rendered state page", () => {
    for (const file of ["error.tsx", "not-found.tsx", "offline/page.tsx"]) {
      expect(readFileSync(join(appDir, file), "utf8")).toContain("pageTitle(");
    }
    expect(readFileSync(join(appDir, "..", "components/status/SlowDown.tsx"), "utf8")).toContain("pageTitle(");
  });
});
