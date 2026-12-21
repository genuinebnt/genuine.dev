import { describe, expect, it } from "vitest";
import { blockSpans, mapSelection, splice } from "./markdownSelection";

const TEXT = ["# Title", "", "The 16 spare bits hold a counter.", "", "```rust", "let x = 1;", "```", "", ":::callout warn", "Mind this.", ":::"].join("\n");
const BLOCKS = [
  { source: "# Title", kind: "heading" },
  { source: "The 16 spare bits hold a counter.", kind: "paragraph" },
  { source: "```rust\nlet x = 1;\n```", kind: "codeBlock" },
  { source: ":::callout warn\nMind this.\n:::", kind: "callout" },
];
const spans = blockSpans(TEXT, BLOCKS) ?? [];
const at = (needle: string) => TEXT.indexOf(needle);

describe("blockSpans", () => {
  it("finds each block in order", () => {
    expect(spans.map((span) => TEXT.slice(span.from, span.to))).toEqual(BLOCKS.map((block) => block.source));
  });

  it("gives up when the codec wrote a block the text does not hold", () => {
    expect(blockSpans(TEXT, [...BLOCKS.slice(0, 2), { source: "* rewritten", kind: "bulletList" }])).toBeNull();
  });

  it("does not match a block earlier than the one before it", () => {
    expect(blockSpans("a\n\nb\n\na", [{ source: "a", kind: "paragraph" }, { source: "b", kind: "paragraph" }, { source: "a", kind: "paragraph" }])?.map((span) => span.from)).toEqual([0, 3, 6]);
  });
});

describe("mapSelection", () => {
  it.each([
    ["words inside a paragraph stay exact", at("spare bits"), at("spare bits") + 10, { from: at("spare bits"), to: at("spare bits") + 10, whole: false }],
    ["trailing space is not part of the words", at("spare bits"), at("spare bits") + 11, { from: at("spare bits"), to: at("spare bits") + 10, whole: false }],
    ["part of a fence widens to the whole fence", at("let x"), at("let x") + 3, { from: at("```rust"), to: at("```rust") + "```rust\nlet x = 1;\n```".length, whole: true }],
    ["part of a directive widens to the whole directive", at("Mind"), at("Mind") + 4, { from: at(":::callout"), to: TEXT.length, whole: true }],
  ])("%s", (_name, start, end, expected) => {
    expect(mapSelection(TEXT, spans, start, end)).toEqual(expected);
  });

  it("widens a selection across blocks to both whole blocks", () => {
    const mapped = mapSelection(TEXT, spans, at("Title"), at("spare"));
    expect(mapped?.whole).toBe(true);
    expect(TEXT.slice(mapped?.from, mapped?.to)).toBe("# Title\n\nThe 16 spare bits hold a counter.");
  });

  it("works backwards, as a selection dragged leftwards", () => {
    expect(mapSelection(TEXT, spans, at("spare bits") + 10, at("spare bits"))).toEqual({ from: at("spare bits"), to: at("spare bits") + 10, whole: false });
  });

  it("offers nothing for a caret or the blank lines between blocks", () => {
    expect(mapSelection(TEXT, spans, 5, 5)).toBeNull();
    expect(mapSelection(TEXT, spans, at("# Title") + 7, at("# Title") + 9)).toBeNull();
  });
});

describe("splice", () => {
  it("replaces only the range", () => {
    expect(splice("abcdef", 2, 4, "XY!")).toBe("abXY!ef");
  });
});
