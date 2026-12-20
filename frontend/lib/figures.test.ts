import { describe, expect, it } from "vitest";
import { figureId, splitFigureRefs } from "./figures";

describe("splitFigureRefs", () => {
  it("marks a mention of an existing figure and keeps the words around it", () => {
    expect(splitFigureRefs("As Figure 3 shows, it retries.", 3)).toEqual([
      { text: "As " },
      { text: "Figure 3", figure: 3 },
      { text: " shows, it retries." },
    ]);
  });

  it("leaves a number that has no figure as plain text", () => {
    expect(splitFigureRefs("See Figure 7.", 3)).toEqual([{ text: "See Figure 7." }]);
  });

  it("finds several mentions in one sentence", () => {
    const parts = splitFigureRefs("Figure 1 then Figure 2", 2);
    expect(parts.filter((p) => p.figure).map((p) => p.figure)).toEqual([1, 2]);
  });
});

describe("figureId", () => {
  it("names the nth figure", () => expect(figureId(3)).toBe("figure-3"));
});
