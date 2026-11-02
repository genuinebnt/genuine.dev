import { describe, expect, it } from "vitest";
import { fuzzyMatch, highlightRuns } from "./fuzzy";

describe("fuzzyMatch", () => {
  it("finds word initials across words", () => {
    expect(fuzzyMatch("tt", "Toggle theme")?.at).toEqual([0, 7]);
  });

  it("ranks a prefix above a match buried mid-word", () => {
    const prefix = fuzzyMatch("go", "Go to Graph")!;
    const buried = fuzzyMatch("go", "Mongo tools")!;
    expect(prefix.score).toBeGreaterThan(buried.score);
  });

  it("rejects a query whose letters are not all there in order", () => {
    expect(fuzzyMatch("zx", "Toggle theme")).toBeNull();
  });

  it("rejects letters strewn mid-word that no boundary anchors", () => {
    expect(fuzzyMatch("rep", "Forget clipboard")).toBeNull();
  });
});

describe("highlightRuns", () => {
  it("joins neighbouring matches into one run", () => {
    expect(highlightRuns("Graph", [0, 1])).toEqual([
      { text: "Gr", hit: true },
      { text: "aph", hit: false },
    ]);
  });
});
