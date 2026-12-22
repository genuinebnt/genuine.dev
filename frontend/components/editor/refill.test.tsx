import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { refill } from "./refill";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "text*" },
    quote: { group: "block", content: "block+" },
    text: {},
  },
});
const paragraph = (text: string) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] });
const quote = (...texts: string[]) => ({ type: "quote", content: texts.map(paragraph) });
const doc = (...content: object[]) => ({ type: "doc", content });

describe("refill", () => {
  it.each([
    ["a repeated word added", doc(paragraph("very good")), doc(paragraph("very very good"))],
    ["a repeated block removed", doc(paragraph("a"), paragraph("a"), paragraph("b")), doc(paragraph("a"), paragraph("b"))],
    ["a block wrapped", doc(paragraph("a"), paragraph("b")), doc(quote("a"), paragraph("b"))],
    ["a block moved out of a quote", doc(quote("a", "b")), doc(quote("a"), paragraph("b"))],
    ["everything changed", doc(paragraph("a")), doc(quote("z"))],
  ])("ends with exactly the new content: %s", (_, before, after) => {
    const state = EditorState.create({ doc: schema.nodeFromJSON(before) });
    expect(state.apply(refill(state, after)).doc.eq(schema.nodeFromJSON(after))).toBe(true);
  });

  it("changes nothing when the content is the same", () => {
    const state = EditorState.create({ doc: schema.nodeFromJSON(doc(paragraph("a"))) });
    expect(refill(state, doc(paragraph("a"))).docChanged).toBe(false);
  });
});
