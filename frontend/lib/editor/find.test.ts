import { describe, expect, it } from "vitest";
import { currentAfterReplace, findMatches, groupBySection, patternProblem, replaceMatches } from "./find";
import { h, p, testDoc, text } from "./testing";
import { EditorState } from "@tiptap/pm/state";

const options = { query: "relaxed", caseSensitive: false, wholeWord: false, regex: false };
const doc = testDoc([
  p(text("Relaxed loads first.")),
  h(2, "The textbook shape"),
  p(text("Load the tail with Relaxed, then Relaxed again.")),
  h(2, "Benchmarks"),
  p(text("Relaxed wins here.")),
]);

describe("findMatches sections", () => {
  it("names the heading each match sits under, and none before the first", () => {
    expect(findMatches(doc, options).matches.map((match) => match.section)).toEqual(["", "The textbook shape", "The textbook shape", "Benchmarks"]);
  });

  it("counts a match in a heading as that heading's", () => {
    const withHeading = testDoc([h(2, "Relaxed ordering"), p(text("body"))]);
    expect(findMatches(withHeading, options).matches[0].section).toBe("Relaxed ordering");
  });
});

describe("groupBySection", () => {
  it("keeps document order and each match's place in the list", () => {
    const groups = groupBySection(findMatches(doc, options).matches);
    expect(groups.map((group) => [group.section, group.items.map((item) => item.index)])).toEqual([
      ["", [0]],
      ["The textbook shape", [1, 2]],
      ["Benchmarks", [3]],
    ]);
  });
});

describe("replaceMatches", () => {
  it("replaces every match in one transaction", () => {
    const state = EditorState.create({ doc });
    const next = state.apply(replaceMatches(state.tr, findMatches(doc, options).matches, options, "Acquire"));
    expect(next.doc.textContent).not.toMatch(/relaxed/i);
    expect(next.doc.textContent.match(/Acquire/g)).toHaveLength(4);
  });
});

describe("currentAfterReplace", () => {
  it("stays in place when the next match moves up into the replaced one's place", () => {
    expect(currentAfterReplace(1, 4, 3)).toBe(1);
  });

  it("moves on when the replacement still matches, and wraps round the end", () => {
    expect(currentAfterReplace(1, 4, 4)).toBe(2);
    expect(currentAfterReplace(3, 4, 4)).toBe(0);
  });

  it("rests at the start when nothing is left, or the last one was replaced", () => {
    expect(currentAfterReplace(0, 1, 0)).toBe(0);
    expect(currentAfterReplace(2, 3, 2)).toBe(0);
  });
});

describe("patternProblem", () => {
  it("drops the engine's repeat of the pattern", () => {
    expect(patternProblem("Invalid regular expression: /(/giu: Unterminated group")).toBe("Not a valid pattern: Unterminated group");
  });
});
