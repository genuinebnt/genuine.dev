import { describe, expect, it } from "vitest";
import { figureId, figureToPin, splitFigureRefs } from "./figures";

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

describe("figureToPin", () => {
  const figures = [
    { n: 1, top: -900, bottom: -600 },
    { n: 2, top: 300, bottom: 500 },
  ];

  it("pins the figure a paragraph in the reading zone names when it is out of view", () => {
    expect(figureToPin([{ n: 1, top: 200 }], figures, 800, 100, 500)).toBe(1);
  });

  it("does not pin a figure that is already on screen", () => {
    expect(figureToPin([{ n: 2, top: 200 }], figures, 800, 100, 500)).toBeNull();
  });

  it("ignores mentions above the reading line or far below it", () => {
    expect(figureToPin([{ n: 1, top: -300 }, { n: 1, top: 700 }], figures, 800, 100, 500)).toBeNull();
  });
});
