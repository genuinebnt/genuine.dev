import { describe, expect, it } from "vitest";
import type { Check } from "./checks";
import { FRESH_PASSES, groupByTitle, kindOf, openItems, parsePassState, passItems, passOf, passReducer, passStatuses } from "./passes";

const check = (id: string, pos: number | null = null): Check => ({ id, area: "prose", pos, severity: "note", title: id, detail: "", action: null });

describe("passes", () => {
  it("reads the kind of a check from its id", () => {
    expect(kindOf("wall-12")).toBe("wall");
    expect(kindOf("claim-12-c3")).toBe("claim");
    expect(kindOf("no-headings")).toBe("no-headings");
    expect(kindOf("summary")).toBe("summary");
  });

  it("puts each check in the pass an editor would take it in", () => {
    expect(passOf("heading-4")).toBe("structure");
    expect(passOf("mismatch-9-name")).toBe("facts");
    expect(passOf("wall-3")).toBe("clarity");
    expect(passOf("drift-5")).toBe("style");
    expect(passOf("alt-8")).toBe("publish");
    expect(passOf("title")).toBe("publish");
  });

  it("orders by pass, then by place in the draft", () => {
    const items = passItems([check("alt-30", 30), check("wall-20", 20), check("wall-5", 5), check("heading-9", 9)]);
    expect(items.map((item) => item.id)).toEqual(["heading-9", "wall-5", "wall-20", "alt-30"]);
  });

  it("opens the first pass that has something left and moves on when it is emptied", () => {
    const items = passItems([check("wall-5", 5), check("alt-30", 30)]);
    expect(passStatuses(items, FRESH_PASSES).map((status) => status.state)).toEqual(["done", "done", "on", "done", "todo"]);
    const ignored = passReducer(FRESH_PASSES, { type: "ignoreKind", kind: "wall" });
    expect(passStatuses(items, ignored).find((status) => status.state === "on")?.id).toBe("publish");
  });

  it("skips a pass without losing its count, and picking it again brings it back", () => {
    const items = passItems([check("wall-5", 5), check("alt-30", 30)]);
    const skipped = passReducer(FRESH_PASSES, { type: "skip", pass: "clarity" });
    const status = passStatuses(items, skipped);
    expect(status.find((entry) => entry.id === "clarity")).toMatchObject({ state: "skipped", left: 1 });
    expect(passStatuses(items, passReducer(skipped, { type: "pick", pass: "clarity" })).find((entry) => entry.id === "clarity")?.state).toBe("on");
  });

  it("brings ignored kinds back when asked", () => {
    const items = passItems([check("wall-5", 5)]);
    const ignored = passReducer(FRESH_PASSES, { type: "ignoreKind", kind: "wall" });
    expect(openItems(items, ignored).clarity).toEqual([]);
    expect(openItems(items, passReducer(ignored, { type: "showIgnored" })).clarity).toHaveLength(1);
  });

  it("says a repeated title once, with its places in order", () => {
    const items = passItems([
      { ...check("wall-9", 9), title: "Wall of text" },
      { ...check("sentence-7", 7), title: "Very long sentence" },
      { ...check("wall-5", 5), title: "Wall of text" },
    ]);
    expect(groupByTitle(items).map((group) => [group.title, group.items.map((item) => item.id)])).toEqual([
      ["Wall of text", ["wall-5", "wall-9"]],
      ["Very long sentence", ["sentence-7"]],
    ]);
  });

  it("starts over when the saved state is not what it wrote", () => {
    expect(parsePassState("{not json")).toEqual(FRESH_PASSES);
    expect(parsePassState(JSON.stringify({ picked: "nonsense", skipped: ["style", 4], ignoredKinds: ["wall"], cursor: 3 }))).toEqual({ ...FRESH_PASSES, skipped: ["style"], ignoredKinds: ["wall"] });
  });
});
