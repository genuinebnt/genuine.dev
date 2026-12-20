import { describe, expect, it } from "vitest";
import { parseSlugList, RECENT_LIMIT, togglePin, touchRecent } from "./recents";

describe("togglePin", () => {
  it("pins at the top and unpins on a second press", () => {
    expect(togglePin(["a"], "b")).toEqual(["b", "a"]);
    expect(togglePin(["b", "a"], "b")).toEqual(["a"]);
  });
});

describe("touchRecent", () => {
  it("moves an opened document to the front without listing it twice", () => {
    expect(touchRecent(["a", "b", "c"], "c")).toEqual(["c", "a", "b"]);
  });

  it("forgets the oldest once the list is full", () => {
    const full = Array.from({ length: RECENT_LIMIT }, (_, index) => `d${index}`);
    const next = touchRecent(full, "new");
    expect(next).toHaveLength(RECENT_LIMIT);
    expect(next[0]).toBe("new");
    expect(next).not.toContain(`d${RECENT_LIMIT - 1}`);
  });
});

describe("parseSlugList", () => {
  it("reads strings only and survives bad storage", () => {
    expect(parseSlugList(JSON.stringify(["a", 3, null, "b"]))).toEqual(["a", "b"]);
    expect(parseSlugList("{")).toEqual([]);
    expect(parseSlugList(null)).toEqual([]);
  });
});
