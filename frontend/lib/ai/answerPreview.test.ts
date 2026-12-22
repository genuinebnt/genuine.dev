import { describe, expect, it } from "vitest";
import { answerFacts, isShortAnswer, metaLine, previewParts, previewText } from "./answerPreview";

const LONG = [
  "Two posts lost readers **early**:",
  "",
  "- the ABA post, 41% left at the intro",
  "- the lock-free one",
  "",
  "```rust",
  "let tag = ptr >> 48;",
  "let next = tag + 1;",
  "```",
  "",
  ':::callout tip "Warm the cache"',
  "Read the hot keys first.",
  ":::",
  "",
  "| post | left |",
  "| --- | --- |",
  "| ABA | 41% |",
  "",
  "See [§ Why 16 bits] and [ABA](/writing/aba-problem).",
].join("\n");

describe("previewParts", () => {
  it("replaces code, a callout and a table with chips and strips the marks from the words", () => {
    const parts = previewParts(LONG);
    expect(parts).toEqual([
      { text: "Two posts lost readers early: · the ABA post, 41% left at the intro · the lock-free one" },
      { chip: "rust · 2 lines" },
      { chip: "tip" },
      { chip: "table" },
      { text: "See § Why 16 bits and ABA." },
    ]);
  });

  it("never shows markup characters in the text", () => {
    expect(previewText(LONG)).not.toMatch(/\*\*|```|:::|\|/);
  });

  it("names a fence without a language as code", () => {
    expect(previewParts("```\nx\n```")).toEqual([{ chip: "code · 1 line" }]);
  });

  it("draws a half-written fence as a chip counting the lines so far", () => {
    expect(previewParts("```ts\nlet a = 1;\nlet b")).toEqual([{ chip: "ts · 2 lines" }]);
  });
});

describe("isShortAnswer", () => {
  it("keeps one short paragraph whole", () => {
    expect(isShortAnswer("Yes. The tag makes a reused pointer look different, so the compare fails.")).toBe(true);
  });

  it("opens anything with a block, several paragraphs or too many words", () => {
    expect(isShortAnswer("Yes.\n\nBecause of the tag.")).toBe(false);
    expect(isShortAnswer("```rust\nlet x = 1;\n```")).toBe(false);
    expect(isShortAnswer("word ".repeat(60))).toBe(false);
  });
});

describe("answerFacts and metaLine", () => {
  it("counts words, blocks and the distinct sections cited", () => {
    const facts = answerFacts(LONG);
    expect(facts).toMatchObject({ code: 1, callouts: 1, tables: 1, sections: 1 });
    expect(facts.words).toBeGreaterThan(15);
  });

  it("prints only what the answer holds", () => {
    expect(metaLine("Just a few words here.")).toBe("5 words");
    expect(metaLine(LONG)).toMatch(/ · 1 code block · 1 callout · 1 table · 1 section$/);
  });
});

describe("previewParts on a thematic break", () => {
  it("leaves the rule out of the words", () => {
    expect(previewParts("Before.\n\n---\n\nAfter.")).toEqual([{ text: "Before. After." }]);
  });
});
