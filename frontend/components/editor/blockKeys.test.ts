// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";
import { selectBlocks } from "../../lib/editor/blockRange";
import { schemaExtensions } from "../../lib/editor/schema";
import { h, p, text } from "../../lib/editor/testing";
import { BlockEscape, BlockKeys } from "./extensions/blockKeys";
import { lineHint } from "./extensions/lineHint";
import { WritingKeys } from "./extensions/writingKeys";

let editor: Editor | null = null;
afterEach(() => editor?.destroy());

function open(...content: JSONContent[]): Editor {
  editor = new Editor({ element: document.body.appendChild(document.createElement("div")), extensions: [...schemaExtensions(), BlockKeys, BlockEscape, WritingKeys], content: { type: "doc", content } });
  return editor;
}
const press = (e: Editor, key: string, modifiers: KeyboardEventInit = {}) => e.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...modifiers }));
/** What the browser's own text input asks ProseMirror; without a taker the words go over the selection. */
const type = (e: Editor, words: string) => {
  const { from, to } = e.state.selection;
  const taken = e.view.someProp("handleTextInput", (handler) => handler(e.view, from, to, words, () => e.state.tr.insertText(words)) || undefined);
  if (!taken) e.view.dispatch(e.state.tr.insertText(words));
};
const blocks = (e: Editor) => e.state.doc.content.content.map((node) => (node.isAtom ? node.type.name : node.textContent));
const CHART: JSONContent = { type: "directive", attrs: { name: "chart", source: ":::chart\n:::" } };

describe("typing on blocks selected whole", () => {
  it("writes below a diagram instead of over it", () => {
    const e = open(p(text("one")), CHART, p(text("two")));
    e.view.dispatch(e.state.tr.setSelection(NodeSelection.create(e.state.doc, 5)));
    type(e, "x");
    expect(blocks(e)).toEqual(["one", "directive", "x", "two"]);
  });

  it("writes below several blocks, and a space does nothing", () => {
    const e = open(p(text("one")), p(text("two")), p(text("three")));
    e.view.dispatch(e.state.tr.setSelection(selectBlocks(e.state.doc, 0, 1)));
    type(e, " ");
    type(e, "x");
    expect(blocks(e)).toEqual(["one", "two", "x", "three"]);
  });

  it("still types over selected words", () => {
    const e = open(p(text("one")));
    e.commands.setTextSelection({ from: 1, to: 4 });
    type(e, "x");
    expect(blocks(e)).toEqual(["x"]);
  });
});

it("⌘A takes the words of the block, then the whole page", () => {
  const e = open(p(text("one")), p(text("two")));
  e.commands.setTextSelection(2);
  press(e, "a", { ctrlKey: true });
  expect([e.state.selection.from, e.state.selection.to]).toEqual([1, 4]);
  press(e, "a", { ctrlKey: true });
  expect(e.state.selection.to).toBe(e.state.doc.content.size);
});

it("Backspace at the start of a heading makes it plain text before it joins the line above", () => {
  const e = open(p(text("one")), h(2, "Two"));
  e.commands.setTextSelection(6);
  press(e, "Backspace");
  expect(e.state.doc.child(1).type.name).toBe("paragraph");
  expect(blocks(e)).toEqual(["one", "Two"]);
});

it("⌘↵ ticks the to-do the caret is in and not the one around it", () => {
  const task = (words: string, ...inside: JSONContent[]): JSONContent => ({ type: "taskItem", attrs: { checked: false }, content: [p(text(words)), ...inside] });
  const e = open({ type: "taskList", content: [task("aa", { type: "taskList", content: [task("bb")] })] });
  e.commands.setTextSelection(9);
  press(e, "Enter", { ctrlKey: true });
  const ticks: unknown[] = [];
  e.state.doc.descendants((node) => void (node.type.name === "taskItem" && ticks.push(node.attrs.checked)));
  expect(ticks).toEqual([false, true]);
});

it("says what an empty line is, and nothing once it has words", () => {
  const e = open({ type: "heading", attrs: { level: 2 } }, { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph" }] }] }, p(text("one")));
  const hintAt = (pos: number) => (e.commands.setTextSelection(pos), lineHint(e.state));
  expect([hintAt(1), hintAt(5), hintAt(10)]).toEqual(["Heading 2", "List item", null]);
});
