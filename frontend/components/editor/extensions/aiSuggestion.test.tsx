import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { diffWords } from "../../../lib/editor/wordDiff";
import { carried, createRewrite, diffDecorations } from "./aiSuggestion";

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
    const ops = diffWords(original, text);

    const decorations = diffDecorations(state, { from, to }, ops);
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
    const decorations = diffDecorations(state, { from, to }, diffWords(original, text));
    expect(decorations).toHaveLength(1);
    expect(decorations[0].from).toBe(from);
  });
});

describe("carried", () => {
  const proposal = () => {
    const state = stateWithSplitText();
    const rewrite = createRewrite(state.doc, { from: 1, to: state.doc.content.size - 1, content: [{ type: "text", text: "The cache is far faster than disk." }], kind: "Shorten" });
    return { state, rewrite };
  };

  it("follows an edit before the block without marking it out of date", () => {
    const { state, rewrite } = proposal();
    const tr = state.tr.insert(0, schema.nodes.paragraph.create(null, schema.text("A new first paragraph.")));
    const next = carried(rewrite, tr);
    expect(next?.stale).toBe(false);
    expect(next?.from).toBe(rewrite.from + 24);
  });

  it("marks a block edited inside it out of date and diffs against what is there now", () => {
    const { state, rewrite } = proposal();
    const tr = state.tr.insertText("really ", 8);
    const next = carried(rewrite, tr);
    expect(next?.stale).toBe(true);
    expect(next?.ops.some((op) => op.op === "del" && op.text.includes("really"))).toBe(true);
  });

  it("is up to date again when the edit is undone by hand", () => {
    const { state, rewrite } = proposal();
    const edited = state.tr.insertText("x", 8);
    const stale = carried(rewrite, edited);
    expect(stale?.stale).toBe(true);
    const restored = stale ? carried(stale, state.apply(edited).tr.delete(8, 9)) : null;
    expect(restored?.stale).toBe(false);
  });

  it("drops the proposal when the block's text is deleted", () => {
    const { state, rewrite } = proposal();
    expect(carried(rewrite, state.tr.delete(rewrite.from, rewrite.to))).toBeNull();
  });
});
