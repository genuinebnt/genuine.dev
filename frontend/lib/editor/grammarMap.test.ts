import { describe, expect, it } from "vitest";
import { codepointOffsetsToUtf16, extractProseWithMap, isPlaceholderArtefact, mapTextOffsetToPos, sentenceAround } from "./grammarMap";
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

  it("puts a formula aside as it does code, but not two prices", () => {
    const { text, segments } = extractProseWithMap(docWith([{ type: "paragraph", content: [{ type: "text", text: "Here $x_i + 1$ grows, from $5 to $10." }] }]));
    expect(text).toBe("Here thing grows, from $5 to $10.");
    expect(mapTextOffsetToPos(segments, text.indexOf("grows"))).toBe(1 + "Here $x_i + 1$ ".length);
  });

  it("keeps the sentences of a block apart from the text and maps them to its source", () => {
    const source = ":::icon-cards\nshield | Safe | Nothing is lossed.\n:::";
    const doc = docWith([
      { type: "paragraph", content: [{ type: "text", text: "Before." }] },
      { type: "directive", attrs: { name: "icon-cards", source } },
      { type: "paragraph", content: [{ type: "text", text: "After." }] },
    ]);
    const words = "Nothing is lossed.";
    const { text, segments, blocks } = extractProseWithMap(doc, () => [
      { text: words, runs: [{ textFrom: 0, textTo: words.length, sourceFrom: source.indexOf(words) }], standIns: [] },
    ]);
    expect(text).toBe("Before.\n\nNothing is lossed.\n\nAfter.");
    expect(segments).toHaveLength(2);
    expect(blocks).toEqual([{ textFrom: 9, textTo: 27, pos: 9, sourceFrom: source.indexOf(words) }]);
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

  it("replaces an inline code span with a noun placeholder instead of leaving a gap", () => {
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
    const { text, placeholders } = extractProseWithMap(doc);
    expect(text).toBe("Call thing to fetch it.");
    expect(placeholders).toEqual([{ from: 5, to: 10 }]);
  });

  it("collapses adjacent code spans into one placeholder", () => {
    const doc = docWith([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "a", marks: [{ type: "code" }] },
          { type: "text", text: " " },
          { type: "text", text: "b", marks: [{ type: "code" }] },
        ],
      },
    ]);
    // The space between them is prose, so they are two placeholders joined by that space.
    expect(extractProseWithMap(doc).text).toBe("thing thing");
    const merged = docWith([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "a", marks: [{ type: "code" }] },
          { type: "text", text: "b", marks: [{ type: "code" }, { type: "bold" }] },
        ],
      },
    ]);
    expect(extractProseWithMap(merged).text).toBe("thing");
  });

  it("removes a footnote reference together with the space before it", () => {
    const doc = docWith([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Done " },
          { type: "footnoteReference", attrs: { label: "1" } },
          { type: "text", text: "." },
        ],
      },
    ]);
    expect(extractProseWithMap(doc).text).toBe("Done.");
  });
});

describe("isPlaceholderArtefact", () => {
  const placeholders = [{ from: 8, to: 13 }];

  it("drops an issue overlapping the placeholder", () => {
    expect(isPlaceholderArtefact({ from: 8, to: 13, kind: "Capitalization" }, placeholders)).toBe(true);
  });

  it("drops an article lint on the word before the placeholder", () => {
    expect(isPlaceholderArtefact({ from: 5, to: 7, kind: "Miscellaneous" }, placeholders)).toBe(true);
  });

  it("keeps a misspelling right next to the placeholder", () => {
    expect(isPlaceholderArtefact({ from: 0, to: 7, kind: "Spelling" }, placeholders)).toBe(false);
  });

  it("keeps an issue far from any placeholder", () => {
    expect(isPlaceholderArtefact({ from: 20, to: 25, kind: "Agreement" }, placeholders)).toBe(false);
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


describe("sentenceAround", () => {
  const text = "First one. Second one is here! Third.\n\nNew paragraph.";

  it("returns the sentence holding the offset", () => {
    expect(sentenceAround(text, text.indexOf("here"))).toBe("Second one is here!");
  });

  it("does not run into the next paragraph", () => {
    expect(sentenceAround(text, text.indexOf("Third"))).toBe("Third.");
  });

  it("returns the first sentence from the start of the text", () => {
    expect(sentenceAround(text, 2)).toBe("First one.");
  });
});
