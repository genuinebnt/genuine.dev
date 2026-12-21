import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { MAX_REWRITE_BLOCKS, locateQuote, rewriteTargets } from "./rewriteTargets";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { content: "text*", group: "block" },
    heading: { content: "text*", group: "block" },
    codeBlock: { content: "text*", group: "block" },
    text: {},
  },
});

const doc = (...blocks: [string, string][]) => schema.nodes.doc.create(null, blocks.map(([type, text]) => schema.nodes[type].create(null, text ? schema.text(text) : undefined)));

/** The start of each block's text, in order. */
const starts = (d: ReturnType<typeof doc>) => {
  const found: number[] = [];
  d.forEach((node, offset) => found.push(offset + 1));
  return found;
};

describe("rewriteTargets", () => {
  it("rewrites exactly the selected words when the selection is inside one paragraph", () => {
    const d = doc(["paragraph", "The cache is quite fast."]);
    expect(rewriteTargets(d, 5, 10)).toEqual({ targets: [{ from: 5, to: 10 }], tooMany: false });
  });

  it("gives a selection across blocks one whole-block target each and skips code", () => {
    const d = doc(["paragraph", "One."], ["codeBlock", "let x = 1;"], ["heading", "Two"], ["paragraph", "Three."]);
    const [one] = starts(d);
    const { targets } = rewriteTargets(d, one, d.content.size - 1);
    expect(targets.map((t) => d.textBetween(t.from, t.to))).toEqual(["One.", "Two", "Three."]);
  });

  it("reads a select-all, which sits between blocks, as every prose block", () => {
    const d = doc(["paragraph", "One."], ["paragraph", "Two."]);
    expect(rewriteTargets(d, 0, d.content.size).targets.map((t) => d.textBetween(t.from, t.to))).toEqual(["One.", "Two."]);
  });

  it("leaves a selection inside code alone", () => {
    const d = doc(["codeBlock", "let x = 1;"]);
    expect(rewriteTargets(d, 2, 6).targets).toEqual([]);
  });

  it("caps the blocks of one ask and says so", () => {
    const d = doc(...Array.from({ length: MAX_REWRITE_BLOCKS + 3 }, (_, i): [string, string] => ["paragraph", `Paragraph ${i}.`]));
    const result = rewriteTargets(d, 1, d.content.size - 1);
    expect(result.targets).toHaveLength(MAX_REWRITE_BLOCKS);
    expect(result.tooMany).toBe(true);
  });
});

describe("locateQuote", () => {
  it("keeps the original range while it still reads the same", () => {
    const d = doc(["paragraph", "A recycled address looks identical."]);
    expect(locateQuote(d, "recycled", { from: 3, to: 11 })).toEqual({ from: 3, to: 11 });
  });

  it("finds the quote again when an earlier edit moved it", () => {
    const d = doc(["paragraph", "New first. A recycled address looks identical."]);
    const found = locateQuote(d, "recycled address", { from: 3, to: 19 });
    expect(found && d.textBetween(found.from, found.to)).toBe("recycled address");
  });

  it("does not guess when the quote is gone or is in the text twice", () => {
    const twice = doc(["paragraph", "an address, an address"]);
    expect(locateQuote(twice, "an address", { from: 99, to: 109 })).toBeNull();
    expect(locateQuote(doc(["paragraph", "Nothing here."]), "recycled", { from: 1, to: 9 })).toBeNull();
  });

  it("will not search for a quote that spanned blocks", () => {
    const d = doc(["paragraph", "One."], ["paragraph", "Two."]);
    expect(locateQuote(d, "One.\nTwo.", { from: 9, to: 20 })).toBeNull();
  });
});
