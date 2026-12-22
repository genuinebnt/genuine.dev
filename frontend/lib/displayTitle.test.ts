import { expect, it } from "vitest";
import { displayTitle } from "./displayTitle";

it("keeps a part and its number on one line, and touches nothing else", () => {
  expect(displayTitle("Crafting a parser, part 3: designing the AST")).toBe("Crafting a parser, part\u00a03: designing the AST");
  expect(displayTitle("Part 12 of the counterpart 4 story")).toBe("Part\u00a012 of the counterpart 4 story");
  expect(displayTitle("The hard part is naming")).toBe("The hard part is naming");
});
