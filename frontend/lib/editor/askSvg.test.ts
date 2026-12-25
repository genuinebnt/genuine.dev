// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { QUESTION_LIMIT } from "./askFlow";
import { editDrawing, looksLikeBoxes, NUMBER, numberedDrawing, svgEdits, wordsOnPhone, type SvgEdit } from "./askSvg";
import { pictureParts } from "./pictureParts";
import { INSTRUCTION_ROOM } from "./repairLoop";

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
    expect(svgEdits(PLOT).instruction.length + QUESTION_LIMIT).toBeLessThan(INSTRUCTION_ROOM);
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
    const bars = PLOT.replace("<circle", `${'<rect x="1"/>'.repeat(4)}<text>Worker</text><path marker-end="url(#a)"/><circle`);
    expect(looksLikeBoxes(bars)).toBe(false);
  });
  it("is small on a phone by its smallest words", () => {
    expect(wordsOnPhone(PLOT)).toBeCloseTo(6);
    expect(wordsOnPhone(PLOT.replace(' font-size="12"', ""))).toBeNull();
  });
});

describe("the drawings of a sequence", () => {
  const step = (caption: string, words: string, between = "") => `:::step "${caption}"\n${between}<svg viewBox="0 0 400 100"><rect width="9" height="9"/><text x="4">${words}</text></svg>\n:::`;
  const SEQUENCE = `:::step-by-step\n${step("It asks", "SYN")}\n${step("It answers", "SYN-ACK")}\n:::`;
  const edit = (block: string, ...edits: SvgEdit[]) => editDrawing(block, [{ words: "", edits }]);

  it("are numbered across the steps, and written back as they were", () => {
    const { text } = svgEdits(SEQUENCE);
    expect(text).toContain("Step 2: “It answers”");
    expect(text).toMatch(/<svg[^>]*n="4"/);
    expect(edit(SEQUENCE)).toEqual({ ok: { block: SEQUENCE.replaceAll("/>", "/>"), fresh: [] } });
  });
  it("are changed in the step an element is in", () => {
    expect(edit(SEQUENCE, { do: "text", n: 6, text: "ACK" })).toMatchObject({ ok: { block: SEQUENCE.replace("SYN-ACK", "ACK"), fresh: [6] } });
  });
  it("get a missing step as a copy of the one before, changed by that one's numbers and leaving it alone", () => {
    const got = edit(SEQUENCE, { do: "step", after: 1, caption: 'It "waits"', edits: [{ do: "text", n: 3, text: "queued" }, { do: "after", n: 3, svg: '<circle r="2"/>' }] });
    if ("error" in got) throw new Error(got.error);
    expect(got.ok.block).toBe(`:::step-by-step\n${step("It asks", "SYN")}\n${step("It 'waits'", 'queued</text><circle r="2"/><text x="4">').replace('<text x="4"></text>', "")}\n${step("It answers", "SYN-ACK")}\n:::`);
    expect(got.ok.fresh).toEqual([6, 7]);
    expect(edit(SEQUENCE, { do: "step", after: 1, caption: "x", edits: [{ do: "remove", n: 6 }] })).toMatchObject({ error: expect.stringContaining("not in step 1") });
  });
  it("lose a step with its caption, the first one too", () => {
    expect(edit(SEQUENCE, { do: "drop", step: 1 })).toMatchObject({ ok: { block: `:::step-by-step\n${step("It answers", "SYN-ACK")}\n:::` } });
    expect(edit(SEQUENCE, { do: "drop", step: 2 })).toMatchObject({ ok: { block: `:::step-by-step\n${step("It asks", "SYN")}\n:::` } });
    expect(edit(SEQUENCE, { do: "drop", step: 1 }, { do: "drop", step: 2 })).toMatchObject({ error: "a sequence keeps at least one step" });
  });
  it("change with their layout for a phone, which a new step gets as well", () => {
    const phone = (words: string) => `<svg data-for="phone" viewBox="0 0 90 90"><text x="4">${words}</text></svg>`;
    const both = SEQUENCE.replaceAll(/<\/svg>/g, "</svg>\n@").replace("@", phone("SYN")).replace("@", phone("SYN-ACK"));
    expect(svgEdits(both).instruction).toContain("laid out for a phone");
    expect(edit(both, { do: "text", n: 10, text: "ACK" })).toMatchObject({ ok: { block: both.replace(phone("SYN-ACK"), phone("ACK")) } });
    const got = edit(both, { do: "step", after: 1, caption: "It waits", edits: [{ do: "text", n: 3, text: "queued" }, { do: "text", n: 5, text: "queued" }] });
    expect("ok" in got && got.ok.block.split(":::step ")[2]).toContain(phone("queued"));
    expect("ok" in got && got.ok.block.match(/data-for="phone"/g)).toHaveLength(3);
  });
  it("say which step there is not, and that one drawing has none", () => {
    expect(edit(SEQUENCE, { do: "caption", step: 3, text: "x" })).toMatchObject({ error: expect.stringContaining("no step 3") });
    expect(edit(':::diagram\n<svg viewBox="0 0 1 1"></svg>\n:::', { do: "caption", step: 1, text: "x" })).toMatchObject({ error: "this drawing has no steps" });
  });
});
