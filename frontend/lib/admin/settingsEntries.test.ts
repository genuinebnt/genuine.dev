import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findSettings, SETTING_ENTRIES } from "./settingsEntries";

const ROOT = join(__dirname, "..", "..");

/** The section's page and the settings panels it draws, as source. */
function sourceOf(section: string): string {
  const page = readFileSync(join(ROOT, "app", "admin", "settings", section, "page.tsx"), "utf8");
  const panels = [...page.matchAll(/components\/admin\/settings\/([\w/]+)"/g)].map(([, name]) => join(ROOT, "components", "admin", "settings", `${name}.tsx`));
  return [page, ...panels.filter(existsSync).map((path) => readFileSync(path, "utf8"))].join("\n");
}

describe("finding one setting", () => {
  it("only names rows and panels their section draws, so a result never opens a page without it", () => {
    // A row is named by its id; a panel carries the whole anchor.
    const missing = SETTING_ENTRIES.filter(({ section, id }) => ![`id="${id}"`, `id="set-${id}"`].some((anchor) => sourceOf(section).includes(anchor)));
    expect(missing).toEqual([]);
  });

  it("matches every typed word in any order", () => {
    expect(findSettings("quotes smart").map((entry) => entry.id)).toEqual(["writing-smart-quotes"]);
    expect(findSettings("  ")).toEqual([]);
  });
});
