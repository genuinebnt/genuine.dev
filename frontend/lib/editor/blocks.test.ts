import { describe, expect, it } from "vitest";
import registry from "./directives.generated.json";
import { captionOf, INSERT_ITEMS, insertMatches } from "./blocks";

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

  it("keeps the board's Media order: image, what is written straight in, code block, then the pickers", () => {
    expect(INSERT_ITEMS.filter((item) => item.group === "Media").map((item) => item.label)).toEqual(["Image", "Equation", "Link card", "Video", "Code block", "Recorded run", "Code project"]);
  });

  it("never offers a page-only directive", () => {
    const pageOnly = registry.directives.filter((entry) => !entry.content).map((entry) => entry.example);
    expect(INSERT_ITEMS.some((item) => item.insert.kind === "markdown" && pageOnly.includes(item.insert.source))).toBe(false);
  });
});

describe("insertMatches", () => {
  const labels = (query: string) => insertMatches(query).map((match) => match.item.label);

  it("finds a block by a keyword its name does not hold", () => {
    expect(labels("spoiler")).toContain("Details / spoiler");
    expect(labels("dates")).toEqual(["Timeline"]);
  });

  it("lists every block in the order the columns are read when nothing is typed", () => {
    expect(labels("")).toHaveLength(INSERT_ITEMS.length);
    expect(labels("")[0]).toBe("Callout");
    expect(labels("").at(-1)).toBe("Code project");
  });

  it("is empty for a query no block answers", () => {
    expect(labels("zzz")).toEqual([]);
  });
});

describe("captionOf", () => {
  it("keeps a pasted caption on one line, as a Markdown title must be", () => {
    expect(captionOf("Half the keys \n  stay left")).toBe("Half the keys stay left");
  });

  it("removes the caption once it is emptied", () => {
    expect(captionOf("")).toBeNull();
  });
});
