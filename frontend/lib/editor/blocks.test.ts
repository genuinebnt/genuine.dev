import { describe, expect, it } from "vitest";
import registry from "./directives.generated.json";
import { INSERT_ITEMS } from "./blocks";

describe("INSERT_ITEMS", () => {
  it("offers every content directive in the registry, written with the registry's own example", () => {
    const written = new Set(INSERT_ITEMS.flatMap((item) => (item.insert.kind === "markdown" ? [item.insert.source] : [])));
    // A block that needs a choice first is offered by its own picker, under the directive's name: a recorded run by the
    // list of runs, a code project by its templates.
    const picked = new Set(INSERT_ITEMS.filter((item) => item.insert.kind === "trace" || item.insert.kind === "codebase").map((item) => item.id));
    for (const entry of registry.directives.filter((directive) => directive.content)) {
      expect(written.has(entry.example) || picked.has(entry.name), `${entry.name} is missing from the menu`).toBe(true);
    }
  });

  it("offers a code project once, through its templates", () => {
    expect(INSERT_ITEMS.filter((item) => item.id === "codebase").map((item) => item.insert.kind)).toEqual(["codebase"]);
  });

  it("offers the recorded run once, through its picker and not as an example with a hash of zeros", () => {
    const item = INSERT_ITEMS.filter((one) => one.id === "trace");
    expect(item).toHaveLength(1);
    expect(item[0].insert.kind).toBe("trace");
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
