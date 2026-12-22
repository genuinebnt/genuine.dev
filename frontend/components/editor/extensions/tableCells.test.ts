// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { DOMParser } from "@tiptap/pm/model";
import { afterEach, describe, expect, it } from "vitest";
import { schemaExtensions } from "../../../lib/editor/schema";
import { h, p, text } from "../../../lib/editor/testing";
import { TableCells } from "./tableCells";

const cell = (type: "tableHeader" | "tableCell", ...words: string[]): JSONContent => ({ type, content: [p(...words.map((word) => text(word)))] });
const TABLE: JSONContent = {
  type: "table",
  content: [
    { type: "tableRow", content: [cell("tableHeader", "Queue"), cell("tableHeader", "Lock")] },
    { type: "tableRow", content: [cell("tableCell"), cell("tableCell", "yes")] },
  ],
};
const DIRECTIVE: JSONContent = { type: "directive", attrs: { name: "chart", source: ":::chart\n:::" } };

const editors: Editor[] = [];
afterEach(() => editors.splice(0).forEach((editor) => editor.destroy()));

/** An editor with a table between two paragraphs and the cursor at the end of `word`, or in the empty cell. */
function inCell(word = ""): Editor {
  const editor = new Editor({ element: document.createElement("div"), extensions: [...schemaExtensions(), TableCells], content: { type: "doc", content: [p(text("before")), TABLE, p(text("after"))] } });
  editors.push(editor);
  let at = 0;
  editor.state.doc.descendants((node, pos) => {
    if (word ? node.text === word : node.type.name === "paragraph" && node.childCount === 0) at = pos + (word ? word.length : 1);
  });
  editor.commands.setTextSelection(at);
  return editor;
}

const blocks = (editor: Editor) => editor.state.doc.content.content.map((node) => node.type.name);
const table = (editor: Editor) => editor.state.doc.child(1).toString();
const typeText = (editor: Editor, typed: string) => {
  const { from, to } = editor.state.selection;
  if (!editor.view.someProp("handleTextInput", (handle) => handle(editor.view, from, to, typed, () => editor.state.tr.insertText(typed, from, to)))) editor.view.dispatch(editor.state.tr.insertText(typed, from, to));
};

describe("a block asked for in a table cell", () => {
  it.each(["Queue", "Lock", "", "yes"])("goes after the table, which stays whole (cursor in “%s”)", (word) => {
    for (const insert of [
      (editor: Editor) => editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
      (editor: Editor) => editor.commands.insertContent([TABLE]),
      (editor: Editor) => editor.commands.insertContent([DIRECTIVE]),
      (editor: Editor) => editor.commands.insertContent([h(2, "Results"), p(text("words"))]),
      (editor: Editor) => editor.commands.setHorizontalRule(),
    ]) {
      const editor = inCell(word);
      const whole = table(editor);
      insert(editor);
      expect(table(editor)).toBe(whole);
      expect(blocks(editor).slice(0, 2)).toEqual(["paragraph", "table"]);
      expect(blocks(editor).at(-1)).toBe("paragraph");
      expect(editor.state.doc.childCount).toBeGreaterThan(3);
      editor.state.doc.check();
    }
  });

  it("puts the cursor in the new table, so the next one is not put in the first", () => {
    const editor = inCell("Queue");
    editor.chain().insertTable().insertTable().run();
    expect(blocks(editor)).toEqual(["paragraph", "table", "table", "table", "paragraph"]);
  });

  it("takes away what was typed to ask for it", () => {
    const editor = inCell("yes");
    editor.commands.insertContent("/table");
    const to = editor.state.selection.from;
    editor.commands.insertContentAt({ from: to - "/table".length, to }, [TABLE]);
    expect(blocks(editor)).toEqual(["paragraph", "table", "table", "paragraph"]);
    expect(editor.state.doc.textContent).not.toContain("/table");
  });

  it("stays in the cell when it is words", () => {
    const editor = inCell("yes");
    editor.commands.insertContent([text(", mostly")]);
    expect(blocks(editor)).toEqual(["paragraph", "table", "paragraph"]);
    expect(table(editor)).toContain("yes, mostly");
  });

  it("leaves lists, headings and quotes out of the cell", () => {
    const editor = inCell("yes");
    const whole = editor.state.doc;
    editor.commands.toggleBulletList();
    editor.commands.setHeading({ level: 2 });
    editor.commands.toggleBlockquote();
    editor.commands.toggleCodeBlock();
    expect(editor.state.doc.eq(whole)).toBe(true);
  });

  it("keeps three typed dashes as dashes", () => {
    const editor = inCell();
    for (const dash of "---") typeText(editor, dash);
    expect(blocks(editor)).toEqual(["paragraph", "table", "paragraph"]);
    expect(table(editor)).toContain('"---"');
  });
});

/** What pasting `html` leaves; the clipboard event itself needs a browser. */
function pasted(editor: Editor, html: string) {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  const slice = DOMParser.fromSchema(editor.schema).parseSlice(holder);
  if (!editor.view.someProp("handlePaste", (handle) => handle(editor.view, { clipboardData: null } as ClipboardEvent, slice))) editor.view.dispatch(editor.state.tr.replaceSelection(slice));
  return editor;
}

describe("a paste in a table cell", () => {
  it("makes a line of each item, heading and line of code", () => {
    const editor = pasted(inCell(), "<h2>Title</h2><ul><li>one</li><li>two</li></ul><pre><code>a\nb</code></pre>");
    expect(table(editor)).toContain('tableCell(paragraph("Title"), paragraph("one"), paragraph("two"), paragraph("a"), paragraph("b"))');
  });

  it("puts a block with no words of its own after the table", () => {
    const editor = pasted(inCell("yes"), "<p>one</p><div data-directive></div>");
    expect(blocks(editor)).toEqual(["paragraph", "table", "paragraph", "directive", "paragraph"]);
  });

  it("fills the cells from copied cells", () => {
    const editor = pasted(inCell(), "<table><tr><td>1</td><td>2</td></tr></table>");
    expect(table(editor)).toContain('tableRow(tableCell(paragraph("1")), tableCell(paragraph("2")))');
  });
});

it("keeps a pasted table whole when its cells hold lists or tables", () => {
  const editor = inCell();
  editor.commands.setTextSelection(1);
  pasted(editor, "<table><tr><td>q<table><tr><td>in</td><td>side</td></tr></table></td><td><ul><li>one</li><li><b>two</b></li></ul></td></tr></table>");
  expect(blocks(editor).filter((name) => name === "table")).toHaveLength(2);
  expect(editor.state.doc.toString()).toContain('tableCell(paragraph("q"), paragraph("in"), paragraph("side")), tableCell(paragraph("one"), paragraph(bold("two")');
});
