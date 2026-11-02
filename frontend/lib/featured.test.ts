import { describe, expect, it } from "vitest";
import { moveEntry, slotName } from "./featured";

describe("moveEntry", () => {
  it("moves an entry to the front so it becomes the lead", () => {
    expect(moveEntry(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });

  it("returns the same list when the move is outside it", () => {
    const list = ["a", "b"];
    expect(moveEntry(list, 0, 2)).toBe(list);
    expect(moveEntry(list, 1, 1)).toBe(list);
  });
});

describe("slotName", () => {
  it("names the lead, the three side cards, then spares", () => {
    expect([0, 1, 3, 4].map(slotName)).toEqual(["Lead", "Side 1", "Side 3", "Spare"]);
  });
});
