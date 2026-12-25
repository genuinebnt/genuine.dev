import { describe, expect, it } from "vitest";
import { SLASH_ITEMS } from "../../lib/editor/blocks";
import { BLOCK_ICONS } from "./BlockIcon";

describe("the marks of the insert lists", () => {
  it("has a drawing for every block that is not known by its letters", () => {
    expect(SLASH_ITEMS.map((item) => item.id).filter((id) => !(id in BLOCK_ICONS))).toEqual(["h1", "h2", "h3", "numbers"]);
  });
});
