import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { diffWords } from "../../../lib/editor/wordDiff";
import { diffDecorations, type Rewrite } from "./aiSuggestion";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "text*", group: "block" },
    text: {},
  },
  marks: { strong: {} },
});

/** A paragraph "The cache is [quite a bit] faster" with the middle bold, so its text is split across nodes. */
const stateWithSplitText = () => {
  const strong = schema.marks.strong.create();
  const paragraph = schema.nodes.paragraph.create(null, [
    schema.text("The cache is "),
    schema.text("quite a bit", [strong]),
    schema.text(" faster than disk."),
  ]);
  return EditorState.create({ doc: schema.nodes.doc.create(null, [paragraph]), schema });
};

describe("diffDecorations", () => {
  it("strikes only the changed words and puts the new ones right after them, across split text nodes", () => {
    const state = stateWithSplitText();
    const from = 1;
    const to = state.doc.content.size - 1;
    const original = state.doc.textBetween(from, to);
    const text = "The cache is far faster than disk.";
    const rewrite: Rewrite = { from, to, content: [], text, action: "Shorten", ops: diffWords(original, text) };

    const decorations = diffDecorations(state, rewrite, rewrite.ops ?? []);
    const struck = decorations.filter((d) => d.from !== d.to);
    expect(struck).toHaveLength(1);
    expect(state.doc.textBetween(struck[0].from, struck[0].to)).toBe("quite a bit ");
    const inserted = decorations.find((d) => d.from === d.to);
    expect(inserted?.from).toBe(struck[0].to);
  });

  it("puts an insertion at the start of the range before any text", () => {
    const state = stateWithSplitText();
    const from = 1;
    const to = state.doc.content.size - 1;
    const original = state.doc.textBetween(from, to);
    const text = `Honestly ${original}`;
    const decorations = diffDecorations(state, { from, to, content: [], text, action: "Expand" }, diffWords(original, text));
    expect(decorations).toHaveLength(1);
    expect(decorations[0].from).toBe(from);
  });
});
