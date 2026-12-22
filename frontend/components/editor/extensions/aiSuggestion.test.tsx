import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState, type Plugin, type Transaction } from "@tiptap/pm/state";
import { diffWords } from "../../../lib/editor/wordDiff";
import { AiSuggestion, aiSuggestion, aiSuggestionKey, carried, createRewrite, diffDecorations, type AiSuggestionState, type Rewrite } from "./aiSuggestion";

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

  it.each([
    ["selecting all and deleting", (state: EditorState) => state.tr.delete(0, state.doc.content.size)],
    ["refilling the whole draft", (state: EditorState) => state.tr.replaceWith(0, state.doc.content.size, schema.nodes.paragraph.create(null, schema.text("Other.")))],
  ])("drops the proposal after %s, which leaves no block to hold its card", (_, replace) => {
    const { state, rewrite } = proposal();
    expect(carried(rewrite, replace(state))).toBeNull();
  });

  it("drops the proposal when the block's text is deleted", () => {
    const { state, rewrite } = proposal();
    expect(carried(rewrite, state.tr.delete(rewrite.from, rewrite.to))).toBeNull();
  });
});

/**
 * The plugin's state machine with several blocks at once: `put`, `remove`, `layout`, `ghost` as transaction
 * metas, and document edits carrying every proposal along. Driven without a view, the way ProseMirror applies it.
 */
describe("the block diff state machine", () => {
  const LINES = ["First block of the post.", "Second block of the post.", "Third block of the post."];
  const plugin = AiSuggestion.config.addProseMirrorPlugins?.call({} as never)[0] as Plugin<AiSuggestionState>;

  const threeBlocks = () => {
    const paragraphs = LINES.map((line) => schema.nodes.paragraph.create(null, schema.text(line)));
    const state = EditorState.create({ doc: schema.nodes.doc.create(null, paragraphs), schema, plugins: [plugin] });
    const rewrites = LINES.map((line, index) => {
      const from = paragraphs.slice(0, index).reduce((at, paragraph) => at + paragraph.nodeSize, 1);
      return { ...createRewrite(state.doc, { from, to: from + line.length, content: [{ type: "text", text: line.replace("block", "part") }], kind: "Rewrite" }) };
    });
    return { state, rewrites };
  };
  const meta = (state: EditorState, value: object) => state.apply(state.tr.setMeta(aiSuggestionKey, value));
  const ids = (state: EditorState) => aiSuggestion(state).rewrites.map((rewrite) => rewrite.id);
  const staleOnes = (state: EditorState) => aiSuggestion(state).rewrites.filter((rewrite) => rewrite.stale).map((rewrite) => rewrite.id);
  const shown = (rewrites: Rewrite[]) => (state: EditorState) => meta(state, { put: rewrites });

  it.each([
    {
      name: "showing three proposals keeps them in the order given",
      steps: (r: Rewrite[]) => [shown(r)],
      shown: (r: Rewrite[]) => [r[0].id, r[1].id, r[2].id],
      stale: () => [] as string[],
    },
    {
      name: "removing the middle proposal leaves the other two",
      steps: (r: Rewrite[]) => [shown(r), (state: EditorState) => meta(state, { remove: [r[1].id] })],
      shown: (r: Rewrite[]) => [r[0].id, r[2].id],
      stale: () => [],
    },
    {
      name: "putting a proposal again replaces it instead of adding a second",
      steps: (r: Rewrite[]) => [shown(r), (state: EditorState) => meta(state, { put: [{ ...r[1], tweaks: ["shorter"] }] })],
      shown: (r: Rewrite[]) => [r[0].id, r[1].id, r[2].id],
      stale: () => [],
    },
    {
      name: "proposing for one block keeps what waits on the others",
      steps: (r: Rewrite[]) => [shown([r[0], r[2]]), shown([r[1]])],
      shown: (r: Rewrite[]) => [r[0].id, r[1].id, r[2].id],
      stale: () => [],
    },
    {
      name: "a newer proposal over the same words takes the older one's place",
      steps: (r: Rewrite[]) => [shown(r), shown([{ ...r[1], id: "newer" }])],
      shown: (r: Rewrite[]) => [r[0].id, "newer", r[2].id],
      stale: () => [],
    },
    {
      name: "typing in the second block marks only the second out of date",
      steps: (r: Rewrite[]) => [shown(r), (state: EditorState) => state.apply(state.tr.insertText("very ", r[1].from + 7))],
      shown: (r: Rewrite[]) => [r[0].id, r[1].id, r[2].id],
      stale: (r: Rewrite[]) => [r[1].id],
    },
    {
      name: "deleting the third block's text drops only its proposal",
      steps: (r: Rewrite[]) => [shown(r), (state: EditorState) => state.apply(state.tr.delete(r[2].from, r[2].to))],
      shown: (r: Rewrite[]) => [r[0].id, r[1].id],
      stale: () => [],
    },
    {
      name: "a new paragraph at the top moves every proposal and ages none",
      steps: (r: Rewrite[]) => [shown(r), (state: EditorState) => state.apply(state.tr.insert(0, schema.nodes.paragraph.create(null, schema.text("Intro."))))],
      shown: (r: Rewrite[]) => [r[0].id, r[1].id, r[2].id],
      stale: () => [],
    },
    {
      name: "dismissing everything empties the list",
      steps: (r: Rewrite[]) => [shown(r), (state: EditorState) => meta(state, { remove: r.map((rewrite) => rewrite.id) })],
      shown: () => [],
      stale: () => [],
    },
  ])("$name", ({ steps, shown: expectedShown, stale }) => {
    const { state, rewrites } = threeBlocks();
    const final = steps(rewrites).reduce((current, step) => step(current), state);
    expect(ids(final)).toEqual(expectedShown(rewrites));
    expect(staleOnes(final)).toEqual(stale(rewrites));
  });

  it("follows each block's range after an edit above it", () => {
    const { state, rewrites } = threeBlocks();
    const edited = shown(rewrites)(state);
    const next = edited.apply(edited.tr.insert(0, schema.nodes.paragraph.create(null, schema.text("Intro."))));
    const shift = "Intro.".length + 2;
    expect(aiSuggestion(next).rewrites.map((rewrite) => rewrite.from)).toEqual(rewrites.map((rewrite) => rewrite.from + shift));
  });

  it("accepting from the last block backwards leaves each earlier range where it was", () => {
    const { state, rewrites } = threeBlocks();
    let current = shown(rewrites)(state);
    for (const rewrite of [...rewrites].reverse()) {
      const tr: Transaction = current.tr.replaceWith(rewrite.from, rewrite.to, schema.text(rewrite.text));
      current = current.apply(tr.setMeta(aiSuggestionKey, { remove: [rewrite.id] }));
      const earlier = aiSuggestion(current).rewrites;
      expect(earlier.every((other) => !other.stale)).toBe(true);
    }
    expect(aiSuggestion(current).rewrites).toEqual([]);
    expect(current.doc.textContent).toBe(LINES.map((line) => line.replace("block", "part")).join(""));
  });

  it("keeps the diff layout across edits, and ghost text leaves the proposals waiting", () => {
    const { state, rewrites } = threeBlocks();
    const side = meta(shown(rewrites)(state), { layout: "side" });
    const typed = side.apply(side.tr.insertText("x", rewrites[0].from));
    expect(aiSuggestion(typed).layout).toBe("side");
    const ghosted = meta(typed, { ghost: { pos: 3, content: [{ type: "text", text: " and more" }] } });
    expect(ids(ghosted)).toEqual(ids(typed));
    expect(aiSuggestion(ghosted).ghost).not.toBeNull();
    expect(aiSuggestion(ghosted.apply(ghosted.tr.insertText("y", 3))).ghost).toBeNull();
  });
});
