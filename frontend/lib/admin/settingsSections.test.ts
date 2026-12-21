import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SETTINGS_SECTIONS } from "./settingsSections";

describe("settings sections", () => {
  it("lists every settings page, so the rail and ⌘K never miss one", () => {
    const pages = readdirSync(join(__dirname, "..", "..", "app", "admin", "settings"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect(SETTINGS_SECTIONS.map((section) => section.id).sort()).toEqual(pages);
  });
});
