// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { UndoRedo } from "@tiptap/extensions";
import { afterEach, describe, expect, it } from "vitest";
import { codeWindowAt, openSourceAt, SourceView } from "../../components/editor/extensions/sourceView";
import { codeOf, writeCode } from "./blockCode";
import { schemaExtensions } from "./schema";
import { p, text } from "./testing";

const SOURCE = ":::mermaid\nflowchart LR\n  A --> B\n:::";
const editors: Editor[] = [];
afterEach(() => editors.splice(0).forEach((editor) => editor.destroy()));

/** A paragraph, a diagram and a code block. */
function page() {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...schemaExtensions(), UndoRedo, SourceView],
    content: { type: "doc", content: [p(text("before")), { type: "directive", attrs: { name: "mermaid", source: SOURCE } }, { type: "codeBlock", attrs: { language: "rust" }, content: [text("let a = 1;\nlet b = 2;")] }] },
  });
  editors.push(editor);
  const [diagram, code] = [1, 2].map((index) => editor.state.doc.resolve(0).posAtIndex(index, 0));
  return { editor, diagram, code };
}
const write = (editor: Editor, pos: number, to: string) =>
  editor.commands.command(({ tr }) => {
    writeCode(tr, pos, tr.doc.nodeAt(pos)!, to);
    return true;
  });

describe("writing a block's code", () => {
  it.each([
    ["a word in the middle", "let a = 10;\nlet b = 2;"],
    ["a repeated letter", "let aa = 1;\nlet b = 2;"],
    ["a line taken out", "let b = 2;"],
    ["nothing left", ""],
  ])("holds exactly what was typed: %s", (_case, typed) => {
    const { editor, code } = page();
    write(editor, code, typed);
    expect(codeOf(editor.state.doc.nodeAt(code)!)).toBe(typed);
    expect(editor.state.doc.childCount).toBe(3);
  });

  it("keeps the window open on its block through edits and undo", () => {
    const { editor, diagram } = page();
    editor.commands.openCodeWindow(diagram);
    write(editor, diagram, SOURCE.replace("B", "Bee"));
    expect(codeWindowAt(editor.state)).toBe(diagram);
    editor.commands.undo();
    expect(codeWindowAt(editor.state)).toBe(diagram);
    expect(codeOf(editor.state.doc.nodeAt(diagram)!)).toBe(SOURCE);
  });

  it("is an undo step of its own, apart from what was typed just before the window opened", () => {
    const { editor, code } = page();
    editor.commands.insertContentAt(1, "just ");
    editor.commands.openCodeWindow(code + 5);
    write(editor, code + 5, "changed");
    editor.commands.undo();
    expect(editor.state.doc.firstChild!.textContent).toBe("just before");
  });
});

describe("which block shows its source", () => {
  it("closes the box when something else is selected, but not the window", () => {
    const { editor, diagram } = page();
    editor.commands.openSource(diagram);
    editor.commands.setTextSelection(2);
    expect(openSourceAt(editor.state)).toBeNull();
    editor.commands.openCodeWindow(diagram);
    editor.commands.setTextSelection(2);
    expect(codeWindowAt(editor.state)).toBe(diagram);
  });

  it("closes the window with its block, and follows a block that moves", () => {
    const { editor, diagram } = page();
    editor.commands.openCodeWindow(diagram);
    editor.commands.insertContentAt(1, "well ");
    expect(codeWindowAt(editor.state)).toBe(diagram + 5);
    editor.commands.deleteRange({ from: diagram + 5, to: diagram + 6 });
    expect(codeWindowAt(editor.state)).toBeNull();
  });

  it("leaves the block selected when it closes", () => {
    const { editor, diagram } = page();
    editor.commands.openCodeWindow(diagram);
    editor.commands.closeSource();
    expect(codeWindowAt(editor.state)).toBeNull();
    expect(editor.state.selection instanceof NodeSelection && editor.state.selection.from).toBe(diagram);
  });
});
