import { describe, expect, it } from "vitest";
import { codepointOffsetsToUtf16, extractProseWithMap, mapTextOffsetToPos } from "./grammarMap";
import { testSchema } from "./testing";

const schema = testSchema;

function docWith(content: unknown[]) {
  return schema.nodeFromJSON({ type: "doc", content });
}

describe("extractProseWithMap", () => {
  it("extracts a single paragraph's text with a position map back to it", () => {
    const doc = docWith([
      { type: "paragraph", content: [{ type: "text", text: "This is a sentance with a typo." }] },
    ]);
    const { text, segments } = extractProseWithMap(doc);
    expect(text).toBe("This is a sentance with a typo.");
    expect(segments).toHaveLength(1);
    // Paragraph opens at pos 0, so its first character sits at pos 1.
    expect(segments[0]).toEqual({ textFrom: 0, textTo: text.length, pmFrom: 1 });
  });

  it("joins multiple paragraphs with a block separator", () => {
    const doc = docWith([
      { type: "paragraph", content: [{ type: "text", text: "First." }] },
      { type: "paragraph", content: [{ type: "text", text: "Second." }] },
    ]);
    const { text } = extractProseWithMap(doc);
    expect(text).toBe("First.\n\nSecond.");
  });

  it("contributes nothing for a directive atom — its text lives in node attrs", () => {
    const doc = docWith([
      { type: "paragraph", content: [{ type: "text", text: "Before." }] },
      { type: "directive", attrs: { name: "callout", source: ':::callout warn "Heads up"\nBody text.\n:::' } },
    ]);
    const { text } = extractProseWithMap(doc);
    expect(text).toBe("Before.");
  });

  it("skips code block content — identifiers/syntax aren't prose to grammar-check", () => {
    const doc = schema.nodeFromJSON({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Before." }] },
        { type: "codeBlock", content: [{ type: "text", text: "let recieve_count = fn_call();" }] },
        { type: "paragraph", content: [{ type: "text", text: "After." }] },
      ],
    });
    const { text } = extractProseWithMap(doc);
    expect(text).not.toContain("recieve_count");
    expect(text).toBe("Before.\n\nAfter.");
  });

  it("skips inline code marks — a code span isn't prose either, just not a separate node", () => {
    const doc = docWith([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Call " },
          { type: "text", text: "getUserByld", marks: [{ type: "code" }] },
          { type: "text", text: " to fetch it." },
        ],
      },
    ]);
    const { text } = extractProseWithMap(doc);
    expect(text).not.toContain("getUserByld");
    expect(text).toBe("Call  to fetch it.");
  });
});

describe("mapTextOffsetToPos", () => {
  const segments = [
    { textFrom: 0, textTo: 5, pmFrom: 1 },
    { textFrom: 7, textTo: 10, pmFrom: 12 },
  ];

  it("maps an offset inside the first segment", () => {
    expect(mapTextOffsetToPos(segments, 3)).toBe(4);
  });

  it("maps an offset inside a later, non-contiguous segment", () => {
    expect(mapTextOffsetToPos(segments, 8)).toBe(13);
  });

  it("returns null for an offset in the gap between segments", () => {
    expect(mapTextOffsetToPos(segments, 6)).toBeNull();
  });
});

describe("codepointOffsetsToUtf16", () => {
  it("is the identity mapping for BMP-only text", () => {
    expect(codepointOffsetsToUtf16("abc")).toEqual([0, 1, 2, 3]);
  });

  it("accounts for astral-plane characters spanning two UTF-16 units", () => {
    // "😀" is one Unicode scalar value (one harper `char`) but two UTF-16 code units.
    const offsets = codepointOffsetsToUtf16("a😀b");
    expect(offsets).toEqual([0, 1, 3, 4]);
    expect("a😀b".length).toBe(4);
  });
});

