import { describe, expect, it } from "vitest";
import { slotName } from "./featured";

describe("slotName", () => {
  it("names the lead, the three side cards, then spares", () => {
    expect([0, 1, 3, 4].map(slotName)).toEqual(["Lead", "Side 1", "Side 3", "Spare"]);
  });
});
