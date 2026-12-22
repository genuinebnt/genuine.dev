// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { UndoRedo } from "@tiptap/extensions";
import { afterEach, describe, expect, it } from "vitest";
import { blockRunOf, selectBlocks } from "../../lib/editor/blockRange";
import { schemaExtensions } from "../../lib/editor/schema";
import { p, text } from "../../lib/editor/testing";
import { BlockCommands } from "./extensions/blockCommands";

let editor: Editor | null = null;
afterEach(() => editor?.destroy());

/** An editor holding one paragraph per letter, with the blocks from `first` to `last` selected. */
function open(letters: string, first: number, last: number): Editor {
  editor = new Editor({ extensions: [...schemaExtensions(), BlockCommands, UndoRedo], content: { type: "doc", content: [...letters].map((letter) => p(text(letter))) } });
  editor.view.dispatch(editor.state.tr.setSelection(selectBlocks(editor.state.doc, first, last)));
  return editor;
}
const letters = (e: Editor) => e.state.doc.content.content.map((node) => node.textContent).join("");
const selected = (e: Editor) => {
  const run = blockRunOf(e.state.selection);
  return run && letters(e).slice(run.first, run.last + 1);
};

describe("acting on several blocks at once", () => {
  it("moves them together and keeps them selected, stopping at either end", () => {
    const e = open("abcd", 1, 2);
    e.commands.moveBlock(-1);
    expect([letters(e), selected(e)]).toEqual(["bcad", "bc"]);
    expect(e.commands.moveBlock(-1)).toBe(false);
    e.chain().moveBlock(1).run();
    e.commands.moveBlock(1);
    expect([letters(e), selected(e)]).toEqual(["adbc", "bc"]);
    expect(e.commands.moveBlock(1)).toBe(false);
  });

  it("duplicates them below, in order, and selects the copies", () => {
    const e = open("abc", 0, 1);
    e.commands.duplicateBlock();
    expect([letters(e), selected(e)]).toEqual(["ababc", "ab"]);
    expect(blockRunOf(e.state.selection)?.first).toBe(2);
  });

  it.each([
    ["the block command", (e: Editor) => e.commands.deleteBlock()],
    ["Backspace", (e: Editor) => e.commands.deleteSelection()],
  ])("deletes them all with %s, selects nothing else, and undo brings them back", (_, remove) => {
    const e = open("abcd", 1, 2);
    remove(e);
    expect([letters(e), selected(e)]).toEqual(["ad", null]);
    e.commands.undo();
    expect(letters(e)).toBe("abcd");
  });

  it("leaves an empty page when every block is deleted", () => {
    const e = open("ab", 0, 1);
    e.commands.deleteBlock();
    expect(e.state.doc.childCount).toBe(1);
    expect(letters(e)).toBe("");
  });
});
