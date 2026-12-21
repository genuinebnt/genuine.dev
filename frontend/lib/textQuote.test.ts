import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { anchorFor, foldSpaces, locateQuote, similarity, type TextQuote } from "./textQuote";

const blocks = [
  "Intro paragraph about queues.",
  "The counter lives in the spare bits, so a recycled address no longer\nlooks identical to the old one. Hazard pointers are the alternative.",
  "A recycled address can still fool a naive compare. Tagging helps.",
];

describe("anchorFor", () => {
  it("keeps the words folded to single spaces and a little text either side", () => {
    const text = "so a recycled   address\nlooks identical, they say";
    const anchor = anchorFor(text, 5, text.indexOf(","));
    expect(anchor).toEqual({ quote: "recycled address looks identical", prefix: "so a", suffix: ", they say" });
  });

  it("gives nothing for a blank range", () => {
    expect(anchorFor("   word", 0, 3)).toBeNull();
  });
});

describe("locateQuote", () => {
  it("finds the exact words across a line break and reports offsets in the original text", () => {
    const found = locateQuote(blocks, { quote: "a recycled address no longer looks identical to the old one" });
    expect(found).toMatchObject({ block: 1, exact: true });
    expect(blocks[1].slice(found!.start, found!.end)).toBe("a recycled address no longer\nlooks identical to the old one");
  });

  it("uses the text before and after to pick between repeats", () => {
    const repeats = ["First: use a lock here. Done.", "Second: use a lock here. Done."];
    expect(locateQuote(repeats, { quote: "use a lock here", prefix: "Second:" })?.block).toBe(1);
    expect(locateQuote(repeats, { quote: "use a lock here", prefix: "First:" })?.block).toBe(0);
  });

  it("still finds a passage after a typo was fixed in it, and says it was not exact", () => {
    const edited = ["A recyled address looks identical to the old one."];
    const found = locateQuote(edited, { quote: "a recycled address looks identical to the old one" });
    expect(found).toMatchObject({ block: 0, exact: false });
  });

  it("gives up when the sentence was rewritten, so the mark goes instead of landing on something else", () => {
    const rewritten = ["Tags in the pointer rule out most reuse, but not all of it.", "Nothing else here."];
    expect(locateQuote(rewritten, { quote: "a recycled address looks identical to the old one" })).toBeNull();
  });

  it("gives up on a passage deleted from the draft", () => {
    expect(locateQuote(["Only this remains."], { quote: "the counter lives in the spare bits" })).toBeNull();
    expect(locateQuote([], { quote: "anything" })).toBeNull();
  });
});

describe("helpers", () => {
  it("maps folded text back to where it was", () => {
    const { text, origin } = foldSpaces("  a  b\nc ");
    expect(text).toBe("a b c");
    expect(origin.map((at, i) => "  a  b\nc "[at] === (text[i] === " " ? " " : text[i]) || "  a  b\nc "[at] === "\n")).toEqual([true, true, true, true, true]);
  });

  it("scores identical text 1 and unrelated text low", () => {
    expect(similarity("abcdef", "abcdef")).toBe(1);
    expect(similarity("hazard pointers", "queue tagging scheme")).toBeLessThan(0.3);
  });
});

/**
 * The cases `agent-core` (Rust, `anchor.rs`) runs too: the backend finds a reference's sentence with its own port of
 * this algorithm, and the two must agree on every anchor and every offset.
 */
const shared: {
  anchor_for: { name: string; text: string; start: number; end: number; expect: TextQuote | null }[];
  locate: { name: string; blocks: string[]; anchor: TextQuote; expect: { block: number; start: number; end: number; exact: boolean } | null }[];
} = JSON.parse(readFileSync(join(__dirname, "../../backend/crates/agent-core/contract/text-quote-cases.json"), "utf8"));

describe("cases shared with agent-core", () => {
  it.each(shared.anchor_for)("anchor_for $name", ({ text, start, end, expect: expected }) => {
    expect(anchorFor(text, start, end)).toEqual(expected);
  });

  it.each(shared.locate)("locateQuote $name", ({ blocks, anchor, expect: expected }) => {
    expect(locateQuote(blocks, anchor)).toEqual(expected);
  });
});
