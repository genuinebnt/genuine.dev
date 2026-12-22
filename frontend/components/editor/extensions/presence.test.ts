import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState, type Plugin } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/core";
import { diffWords } from "../../../lib/editor/wordDiff";
import { Presence, presence } from "./presence";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "text*", group: "block" },
    text: {},
  },
});

/** Enough of an editor for the plugin: a state and a dispatch. */
function open(...paragraphs: string[]) {
  const storage = { presses: null };
  const extension = Presence.config.addProseMirrorPlugins!.call({ storage } as never) as Plugin[];
  const doc = schema.nodes.doc.create(null, paragraphs.map((text) => schema.nodes.paragraph.create(null, schema.text(text))));
  const editor = {
    state: EditorState.create({ doc, plugins: extension }),
    isDestroyed: false,
    view: { dispatch: (transaction: never) => (editor.state = editor.state.apply(transaction)) },
  };
  return editor as unknown as Editor;
}

const type = (editor: Editor, at: number) => editor.view.dispatch(editor.state.tr.insertText("x", at));

describe("the assistant's marks", () => {
  it("go from the block the owner edits and stay on the others", () => {
    const editor = open("first paragraph", "second paragraph");
    const second = editor.state.doc.child(0).nodeSize;
    presence.mark(editor, [
      { kind: "words", from: 1, to: 6, step: 0 },
      { kind: "words", from: second + 1, to: second + 7, step: 1 },
    ]);
    type(editor, 10);
    expect(presence.first(editor.state)).toBe(second + 2);
    type(editor, second + 10);
    expect(presence.state(editor.state).marked).toBe(false);
  });

  it("call a waiting change out of date once its block is edited, not when another is", () => {
    const editor = open("first paragraph", "second paragraph");
    const first = editor.state.doc.child(0).nodeSize;
    presence.propose(editor, { id: "c1", from: 0, to: first, ops: diffWords("first paragraph", "first section"), replacement: "first section", number: 1, stale: false, waiting: 1 });
    type(editor, first + 4);
    expect(presence.state(editor.state).proposal?.stale).toBe(false);
    type(editor, 4);
    expect(presence.state(editor.state).proposal?.stale).toBe(true);
  });
});
