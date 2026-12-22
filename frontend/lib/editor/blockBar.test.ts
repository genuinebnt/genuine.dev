// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";
import { barTarget } from "./blockBar";
import { schemaExtensions } from "./schema";
import { p, text } from "./testing";

const releases: (() => void)[] = [];
afterEach(() => releases.splice(0).forEach((release) => release()));

function open(...content: JSONContent[]) {
  const editor = new Editor({ element: document.body.appendChild(document.createElement("div")), extensions: schemaExtensions(), content: { type: "doc", content } });
  releases.push(() => editor.destroy());
  return editor;
}

const at = (editor: Editor, selection: (doc: Editor["state"]["doc"]) => TextSelection | NodeSelection) => {
  editor.view.dispatch(editor.state.tr.setSelection(selection(editor.state.doc)));
  return barTarget(editor.state);
};

const directive = { type: "directive", attrs: { name: "grid", source: ":::grid\n:::" } };
const code = { type: "codeBlock", content: [text("let a = 1;")] };

describe("which block gets the bar", () => {
  it("is a block selected whole", () => {
    const editor = open(p(text("one")), directive);
    const second = editor.state.doc.child(0).nodeSize;
    expect(at(editor, (doc) => NodeSelection.create(doc, second))).toMatchObject({ pos: second, what: "directive" });
  });

  it("is a container with the cursor in it, asking about the code inside its fence", () => {
    const editor = open(code);
    expect(at(editor, (doc) => TextSelection.create(doc, 3))).toMatchObject({ pos: 0, what: "code", from: 1, to: editor.state.doc.child(0).nodeSize - 1 });
  });

  it("is nothing while words are selected or the cursor is in a paragraph", () => {
    const editor = open(code, p(text("two")));
    expect(at(editor, (doc) => TextSelection.create(doc, 1, 4))).toBeNull();
    expect(at(editor, (doc) => TextSelection.create(doc, doc.child(0).nodeSize + 1))).toBeNull();
  });
});
