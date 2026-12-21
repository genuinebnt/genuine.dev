import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { draftBlockTexts, draftParagraphs, tieFromQuote, tieFromSelection, tieState } from "./referenceTies";

const schema = new Schema({
  nodes: { doc: { content: "block+" }, paragraph: { content: "text*", group: "block" }, text: {} },
});
const doc = (...paragraphs: string[]) => schema.nodes.doc.create(null, paragraphs.map((text) => schema.nodes.paragraph.create(null, schema.text(text))));
const d = doc("Intro line.", "A recycled address looks identical to the old one. Tags help.");

describe("tieState", () => {
  it("names the paragraph the sentence is in now", () => {
    expect(tieState(draftBlockTexts(d), { quote: "a recycled address looks identical to the old one" })).toEqual({ state: "found", paragraph: 2 });
  });

  it("says gone once the sentence was rewritten, so the row can say it is no longer in the text", () => {
    const rewritten = doc("Intro line.", "Pointer tags rule out most reuse.");
    expect(tieState(draftBlockTexts(rewritten), { quote: "a recycled address looks identical to the old one" })).toEqual({ state: "gone" });
  });
});

describe("tieFromSelection", () => {
  it("makes an anchor from words selected inside one block", () => {
    // Block 2 starts after block 1 (nodeSize 13) plus its opening token.
    const from = 13 + 1 + "A recycled address ".length;
    const result = tieFromSelection(d, from, from + "looks identical".length);
    expect(result).toEqual({ paragraph: 2, cite: { quote: "looks identical", prefix: "A recycled address", suffix: "to the old one. Tags help." } });
  });

  it("refuses a selection that runs across blocks or is empty", () => {
    expect(tieFromSelection(d, 3, 20)).toBeNull();
    expect(tieFromSelection(d, 5, 5)).toBeNull();
  });
});

describe("tieFromQuote", () => {
  it("anchors a quote the model gave, only when the paragraph really contains it", () => {
    const blocks = draftBlockTexts(d);
    expect(tieFromQuote(blocks, 2, "looks  identical")?.quote).toBe("looks identical");
    expect(tieFromQuote(blocks, 1, "looks identical")).toBeNull();
    expect(tieFromQuote(blocks, 9, "x")).toBeNull();
  });
});

describe("draftParagraphs", () => {
  it("numbers blocks as ¶ and leaves out empty ones, so a number means the same in every card", () => {
    const withEmpty = schema.nodes.doc.create(null, [
      schema.nodes.paragraph.create(null, schema.text("First.")),
      schema.nodes.paragraph.create(),
      schema.nodes.paragraph.create(null, schema.text("Third.")),
    ]);
    expect(draftParagraphs(withEmpty)).toEqual([{ n: 1, text: "First." }, { n: 3, text: "Third." }]);
  });
});
