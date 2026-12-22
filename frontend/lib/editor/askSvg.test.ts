// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { QUESTION_LIMIT } from "./askFlow";
import { editDrawing, looksLikeBoxes, NUMBER, numberedDrawing, svgEdits, wordsOnPhone, type SvgEdit } from "./askSvg";
import { pictureParts } from "./pictureParts";

const PLOT = `:::diagram "How memory fills"
<svg viewBox="0 0 680 200" xmlns="http://www.w3.org/2000/svg">
  <rect width="680" height="200" fill="var(--bg)"/>
  <rect x="20" y="40" width="200" height="60"/><text x="40" y="75" font-size="12">Buffer</text>
  <g id="node-limit"><path d="M0 1L2 3"/></g>
  <circle cx="400" cy="50" r="9"/>
</svg>
:::`;
const edited = (...edits: SvgEdit[]) => {
  const result = editDrawing(PLOT, [{ words: "x", edits }]);
  return "ok" in result ? result.ok : result.error;
};

describe("changing a drawing by its elements", () => {
  it("changes what is named, keeps every other character, and says what is new by its new number", () => {
    const got = edited({ do: "remove", n: 2 }, { do: "text", n: 4, text: "Write buffer" }, { do: "after", n: 4, svg: '<text x="40" y="95">Full</text>' });
    expect(got).toEqual({ block: PLOT.replace('<rect width="680" height="200" fill="var(--bg)"/>', "").replace("Buffer</text>", 'Write buffer</text><text x="40" y="95">Full</text>'), fresh: [3, 4] });
  });
  it("names a part for the page and for a screen reader", () => {
    expect(edited({ do: "name", n: 7, id: "peak", title: "The peak" })).toMatchObject({ block: expect.stringMatching(/<circle[^>]* id="peak"><title>The peak<\/title><\/circle>/), fresh: [7] });
    expect(edited({ do: "name", n: 7, id: "node-limit", title: "Again" })).toMatch(/used twice/);
  });
  it("refuses an element that is not there, the drawing itself, and SVG that cannot be read", () => {
    expect(edited({ do: "remove", n: 40 })).toMatch(/no element 40/);
    expect(edited({ do: "remove", n: 1 })).toMatch(/drawing itself/);
    expect(edited({ do: "after", n: 7, svg: "<text>open" })).toMatch(/not well-formed/);
    expect(edited({ do: "text", n: 7, text: "x" })).toMatch(/no words/);
  });
  it("leaves room in the instruction for the question", () => {
    expect(svgEdits(PLOT).instruction.length + QUESTION_LIMIT).toBeLessThan(3_950);
    expect(svgEdits(PLOT).text).toContain('<circle cx="400" cy="50" r="9" n="7"/>');
  });
});

describe("the parts of a drawing", () => {
  const parts = (block: string) => {
    const page = document.createElement("div");
    page.innerHTML = numberedDrawing(block);
    return pictureParts(page).map(({ name, line, lines }) => [name, line, lines?.length]);
  };
  it("are its shapes, a box with the words in it, but not its background", () => {
    expect(parts(PLOT)).toEqual([["Buffer", 3, 2], ["limit", 5, 2], ["a circle", 7, 1]]);
  });
  it("are looked for inside a group that holds the whole drawing or a layer of it", () => {
    const inside = '<circle r="1"/><rect width="1" height="1"/>'.repeat(3);
    expect(parts(`:::diagram\n<svg viewBox="0 0 9 9"><g transform="scale(2)"><g>${inside}</g><text>Label</text></g></svg>\n:::`)).toHaveLength(7);
  });
  it("take the dots of a plot as one thing, and the one after them that has a name as another", () => {
    const dots = '<circle r="1"/>'.repeat(30);
    const block = `:::diagram\n<svg viewBox="0 0 9 9"><text>p99</text>${dots}<circle id="worst" r="2"/></svg>\n:::`;
    expect(parts(block)).toEqual([["p99", 2, 1], ["the circles", 3, 30], ["worst", 33, 1]]);
    expect(svgEdits(block).where({ id: "", name: "the circles", line: 3, lines: [3, 4, 5] })).toBe("elements 3 to 5");
    expect(svgEdits(block).where({ id: "", name: "Buffer", line: 3, lines: [3, 9] })).toBe("elements 3, 9");
  });
  it("number nothing in the block itself", () => {
    expect(edited({ do: "text", n: 4, text: "x" })).not.toMatchObject({ block: expect.stringContaining(NUMBER) });
  });
});

describe("what a drawing is", () => {
  it("is boxes and arrows only when it has both", () => {
    expect(looksLikeBoxes(PLOT)).toBe(false);
    expect(looksLikeBoxes(PLOT.replace("<circle", '<text>Worker</text><path marker-end="url(#a)"/><circle'))).toBe(true);
  });
  it("is small on a phone by its smallest words", () => {
    expect(wordsOnPhone(PLOT)).toBeCloseTo(6);
    expect(wordsOnPhone(PLOT.replace(' font-size="12"', ""))).toBeNull();
  });
});
