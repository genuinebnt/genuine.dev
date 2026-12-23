// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";
import { catchUpWithCursor } from "./cursor";
import { schemaExtensions } from "./schema";
import { p, text } from "./testing";

let editor: Editor;
afterEach(() => editor.destroy());

function open() {
  const manual = { type: "text", text: "the manual", marks: [{ type: "link", attrs: { href: "https://example.com" } }] };
  editor = new Editor({ element: document.body.appendChild(document.createElement("div")), extensions: schemaExtensions(), content: { type: "doc", content: [p(text("Read "), manual, text(" first."))] } });
  editor.commands.setTextSelection(editor.state.doc.content.size - 1);
  return editor;
}

it("a click the editor has not heard of yet moves its cursor", () => {
  const { view } = open();
  getSelection()!.collapse(view.dom.querySelector("a")!.firstChild, 3);
  expect(editor.isActive("link")).toBe(false);
  catchUpWithCursor(view);
  expect(editor.isActive("link")).toBe(true);
  expect(view.state.selection.from).toBe(9);
});

it("a cursor outside the post leaves the editor's where it was", () => {
  const { view } = open();
  const before = view.state.selection;
  const outside = document.body.appendChild(document.createElement("p"));
  outside.textContent = "A note";
  getSelection()!.collapse(outside.firstChild, 2);
  catchUpWithCursor(view);
  expect(view.state.selection.eq(before)).toBe(true);
});
