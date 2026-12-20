import { describe, expect, it } from "vitest";
import { findMatches, groupBySection, replaceMatches } from "./find";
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
