import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

import { Directive } from "../../components/editor/Directive";
import {
  buildGrammarCheckPayload,
  codepointOffsetsToUtf16,
  extractProseWithMap,
  isFragmentInappropriate,
  mapTextOffsetToPos,
} from "./grammarMap";

const schema = getSchema([StarterKit.configure({ codeBlock: false }), Directive]);
// The real editor swaps StarterKit's codeBlock for CodeBlockMeta (RichEditor.tsx),
// but the node type name stays "codeBlock" either way — plain StarterKit's default
// is enough to test that grammarMap skips it, without pulling in lowlight here.
const schemaWithCodeBlock = getSchema([StarterKit, Directive]);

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
    const doc = schemaWithCodeBlock.nodeFromJSON({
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

describe("buildGrammarCheckPayload", () => {
  it("appends each directive's prose after the main prose text", () => {
    const doc = docWith([
      { type: "paragraph", content: [{ type: "text", text: "Intro sentance." }] },
      { type: "directive", attrs: { name: "callout", source: ':::callout warn "A Titel"\nSome body prose.\n:::' } },
    ]);
    const payload = buildGrammarCheckPayload(doc);
    expect(payload.text.startsWith("Intro sentance.")).toBe(true);
    expect(payload.proseLength).toBe("Intro sentance.".length);
    expect(payload.directiveSegments).toHaveLength(1);
    const seg = payload.directiveSegments[0];
    expect(seg.name).toBe("callout");
    expect(seg.occurrence).toBe(0);
    expect(payload.text.slice(seg.textFrom, seg.textTo)).toContain("Some body prose.");
    expect(payload.text.slice(seg.textFrom, seg.textTo)).toContain("A Titel");
  });

  it("counts repeated directives of the same name as increasing occurrences", () => {
    const doc = docWith([
      { type: "directive", attrs: { name: "aside", source: ':::aside 💡 "One"\nFirst body.\n:::' } },
      { type: "directive", attrs: { name: "aside", source: ':::aside 💡 "Two"\nSecond body.\n:::' } },
    ]);
    const payload = buildGrammarCheckPayload(doc);
    expect(payload.directiveSegments.map((s) => s.occurrence)).toEqual([0, 1]);
  });

  it("skips a directive with no prose fields at all", () => {
    const doc = docWith([
      { type: "paragraph", content: [{ type: "text", text: "Only prose." }] },
      { type: "directive", attrs: { name: "divider", source: ":::divider\n:::" } },
    ]);
    const payload = buildGrammarCheckPayload(doc);
    expect(payload.directiveSegments).toHaveLength(0);
    expect(payload.text).toBe("Only prose.");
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

describe("isFragmentInappropriate", () => {
  it("flags the sentence-capitalization message", () => {
    expect(isFragmentInappropriate("This sentence does not start with a capital letter.")).toBe(true);
  });

  it("flags the sentence-length message", () => {
    expect(isFragmentInappropriate("This sentence is 48 words long.")).toBe(true);
  });

  it("does not flag an unrelated message (e.g. spelling)", () => {
    expect(isFragmentInappropriate('Did you mean to spell "sentance" this way?')).toBe(false);
  });
});
