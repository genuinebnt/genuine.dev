import { describe, expect, it } from "vitest";
import registry from "./directives.generated.json";
import { INSERT_ITEMS } from "./blocks";

describe("INSERT_ITEMS", () => {
  it("offers every content directive in the registry, written with the registry's own example", () => {
    const written = new Set(INSERT_ITEMS.flatMap((item) => (item.insert.kind === "markdown" ? [item.insert.source] : [])));
    for (const entry of registry.directives.filter((directive) => directive.content)) {
      expect(written.has(entry.example), `${entry.name} is missing from the menu`).toBe(true);
    }
  });

  it("lists a directive the menu never drew (icon cards) from its summary, once", () => {
    const item = INSERT_ITEMS.filter((one) => one.id === "icon-cards");
    expect(item).toHaveLength(1);
    expect(item[0].label).toBe("Icon cards");
    expect(item[0].hint).toBe(registry.directives.find((entry) => entry.name === "icon-cards")?.summary);
  });

  it("never offers a page-only directive", () => {
    const pageOnly = registry.directives.filter((entry) => !entry.content).map((entry) => entry.example);
    expect(INSERT_ITEMS.some((item) => item.insert.kind === "markdown" && pageOnly.includes(item.insert.source))).toBe(false);
  });
});
