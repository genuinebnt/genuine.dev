import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { blocksOf, findPassage, wordsChanged } from "./blocks";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { content: "inline*", group: "block" },
    callout: { content: "paragraph+", group: "block" },
    hardBreak: { inline: true, group: "inline" },
    text: { group: "inline" },
  },
});
const p = (...content: (string | "br")[]) => schema.nodes.paragraph.create(null, content.map((part) => (part === "br" ? schema.nodes.hardBreak.create() : schema.text(part))));

describe("the draft's blocks", () => {
  const doc = schema.nodes.doc.create(null, [p("The queue is two atomics."), schema.nodes.callout.create(null, [p("5-level paging"), p("uses 57 bits.")])]);

  it("read a container's inner blocks as lines", () => {
    expect(blocksOf(doc)[1].text).toBe("5-level paging\nuses 57 bits.");
  });

  it("finds the block a passage starts in and the one it ends in", () => {
    expect(findPassage(blocksOf(doc), ["two atomics", "uses 57 bits."])).toEqual({ first: 0, last: 1 });
    expect(findPassage(blocksOf(doc), ["no such words"])).toBeNull();
  });

  it("shows a rewrite as words only where the block is plain text", () => {
    expect(wordsChanged(doc.child(0), ["two atomics"], ["one atomic"])?.some((op) => op.op === "ins")).toBe(true);
    expect(wordsChanged(p("a", "br", "b"), ["a"], ["c"])).toBeNull();
  });
});
