import { describe, expect, it } from "vitest";
import { MIN_PART_WORDS, boundary, defaultSeriesName, fallbackTitle, planSplit, wordsIn, type SplitBlock, type SplitPart } from "./split";

const prose = (words: number): SplitBlock => ({ markdown: Array.from({ length: words }, (_, n) => `w${n}`).join(" "), heading: null });
const heading = (text: string, level = 2): SplitBlock => ({ markdown: `${"#".repeat(level)} ${text}`, heading: { level, text } });
/** A heading ("## Name" is two words) and `words` words under it. */
const section = (text: string, words: number, level = 2): SplitBlock[] => [heading(text, level), prose(words)];

const partsOf = (blocks: SplitBlock[]): SplitPart[] => {
  const plan = planSplit(blocks);
  if (plan.kind !== "parts") throw new Error(plan.reason);
  return plan.parts;
};

describe("planSplit", () => {
  it("cuts a long post at its headings into parts that keep every word and tile the blocks", () => {
    const blocks = [prose(300), ...section("Mutex", 1400), ...section("Atomics", 1500), ...section("Channels", 1000)];
    const parts = partsOf(blocks);
    expect(parts.map((part) => [part.heading, part.words])).toEqual([
      [null, 1702],
      ["Atomics", 1502],
      ["Channels", 1002],
    ]);
    expect(parts.reduce((sum, part) => sum + part.words, 0)).toBe(wordsIn(blocks.map((block) => block.markdown).join("\n\n")));
    expect(parts.map((part) => [part.from, part.to])).toEqual([
      [0, 3],
      [3, 5],
      [5, 7],
    ]);
  });

  it("picks the cuts that leave the parts closest in length, not the first headings that fit", () => {
    // Cutting at Short would also leave long-enough parts (650, 1952, 1302); cutting at Mid and End leaves 1302 each.
    const parts = partsOf([prose(650), ...section("Short", 650), ...section("Mid", 1300), ...section("End", 1300)]);
    expect(parts.map((part) => [part.heading, part.words])).toEqual([
      [null, 1302],
      ["Mid", 1302],
      ["End", 1302],
    ]);
  });

  it("never leaves a part under the minimum length", () => {
    for (const part of partsOf([...section("A", 700), ...section("B", 700), ...section("C", 1400), ...section("D", 1400)])) {
      expect(part.words).toBeGreaterThanOrEqual(MIN_PART_WORDS);
    }
  });

  it("says it is too short when two parts of the minimum length are not there, with the numbers", () => {
    const plan = planSplit([...section("One", 450), ...section("Two", 450)]);
    expect(plan).toMatchObject({ kind: "too-short", words: 904, headings: 1 });
    if (plan.kind === "too-short") expect(plan.reason).toBe("This post is 904 words and has 1 heading. A series needs at least two parts of about 600 words; nothing was proposed.");
  });

  it("does not cut a long post that has no headings to cut at", () => {
    const plan = planSplit([prose(1500), prose(1500)]);
    expect(plan).toMatchObject({ kind: "too-short", words: 3000, headings: 0 });
    if (plan.kind === "too-short") expect(plan.reason).toContain("has 0 headings. No two of its headings leave parts of 600 words");
  });

  it("does not cut where the second part would be left too short", () => {
    // The only heading sits 200 words from the end.
    expect(planSplit([prose(1500), ...section("Late", 200)]).kind).toBe("too-short");
  });

  it("falls back to deeper headings when the main ones leave too few parts", () => {
    const parts = partsOf([...section("Main", 3000), heading("First", 3), prose(1400), heading("Second", 3), prose(1400)]);
    expect(parts.map((part) => part.heading)).toEqual(["Main", "First", "Second"]);
  });

  it("starts each part's Markdown at its heading and joins its blocks with a blank line", () => {
    const parts = partsOf([prose(100), ...section("Mutex", 1500), ...section("Atomics", 1500)]);
    expect(parts[1].markdown.startsWith("## Atomics\n\nw0 w1")).toBe(true);
    expect(parts[0].markdown).toContain("## Mutex\n\nw0");
  });
});

describe("the card's lines", () => {
  const parts = partsOf([prose(100), ...section("Mutex", 1500), ...section("Atomics", 1500)]);

  it("names where each part starts and ends in the post's own headings", () => {
    expect(boundary(parts, 0)).toBe("from the start · to “Atomics”");
    expect(boundary(parts, 1)).toBe("from “Atomics” · to the end");
  });

  it("falls back to the post's title for an untitled part and to a part number without one", () => {
    expect(fallbackTitle(parts[1], "Locks", 1)).toBe("Atomics");
    expect(fallbackTitle(parts[0], "  Locks ", 0)).toBe("Locks");
    expect(fallbackTitle(parts[0], " ", 0)).toBe("Part 1");
    expect(defaultSeriesName("")).toBe("Untitled series");
  });

  it("counts words the way the card shows them", () => {
    expect(wordsIn("one two\n\nthree")).toBe(3);
  });
});
