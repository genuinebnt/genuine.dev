// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { createPlacements, parseSaved } from "./placements";

const box = { x: 10, y: 80, w: 400, h: 500 };

describe("placements", () => {
  beforeEach(() => localStorage.clear());

  it("starts a kind of page where the pane was last left, until it is placed there", () => {
    const placements = createPlacements("test");
    placements.place("editor", { box });
    expect(placements.get("library")?.box).toEqual(box);
    placements.place("library", { box: { ...box, x: 700 } });
    expect(placements.get("editor")?.box.x).toBe(10);
  });

  it("restores what an earlier visit saved", () => {
    createPlacements("test").place("editor", { box, compact: { ...box, w: 320 } });
    const later = createPlacements("test");
    later.restore();
    expect(later.get("editor")).toEqual({ box, compact: { ...box, w: 320 } });
  });

  it("starts over when storage holds something that is not a place", () => {
    expect(parseSaved("not json")).toEqual({ last: null, scopes: {} });
    expect(parseSaved(JSON.stringify({ last: { box: { x: "1" } }, scopes: { a: { box } , b: 3 } }))).toEqual({ last: null, scopes: { a: { box, compact: undefined } } });
  });
});
