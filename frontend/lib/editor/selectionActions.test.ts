import { describe, expect, it } from "vitest";
import { NodeSelection, TextSelection, type Selection } from "@tiptap/pm/state";
import { CellSelection } from "@tiptap/pm/tables";
import type { JSONContent } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { runnableIndex, selectionInfo } from "./selectionActions";
import { h, p, testDoc, text } from "./testing";

const code: JSONContent = { type: "codeBlock", attrs: { language: "rust" }, content: [text("let head = 1;")] };
const image: JSONContent = { type: "paragraph", content: [{ type: "image", attrs: { src: "/a.png", alt: "" } }] };
const cell = (type: "tableHeader" | "tableCell", value: string): JSONContent => ({ type, content: [p(text(value))] });
const table: JSONContent = {
  type: "table",
  content: [
    { type: "tableRow", content: [cell("tableHeader", "Queue"), cell("tableHeader", "Lock")] },
    { type: "tableRow", content: [cell("tableCell", "Mutex"), cell("tableCell", "yes")] },
  ],
};
const callout: JSONContent = { type: "callout", attrs: { variant: "warn", title: "Heads up" }, content: [p(text("Careful."))] };
const directive: JSONContent = { type: "directive", attrs: { name: "matrix", source: ":::matrix\n:::" } };

const doc = testDoc([p(text("A recycled address.")), h(2, "Heading"), code, image, table, callout, directive]);

/** The position of the first node of `type`. */
function posOf(d: Node, type: string): number {
  let found = -1;
  d.descendants((node, pos) => {
    if (found < 0 && node.type.name === type) found = pos;
    return found < 0;
  });
  return found;
}

describe("selectionInfo", () => {
  const cases: [string, () => Selection, string | null][] = [
    ["words in a paragraph", () => TextSelection.create(doc, 3, 12), "text"],
    ["a caret", () => TextSelection.create(doc, 3), null],
    ["words in a heading", () => TextSelection.create(doc, doc.child(0).nodeSize + 2, doc.child(0).nodeSize + 6), "text"],
    ["words in a code block", () => TextSelection.create(doc, posOf(doc, "codeBlock") + 2, posOf(doc, "codeBlock") + 6), "code"],
    ["a whole code block", () => NodeSelection.create(doc, posOf(doc, "codeBlock")), "code"],
    ["an image", () => NodeSelection.create(doc, posOf(doc, "image")), "image"],
    ["a whole table", () => NodeSelection.create(doc, posOf(doc, "table")), "table"],
    ["a range of cells", () => CellSelection.create(doc, posOf(doc, "tableHeader"), posOf(doc, "tableCell")), "table"],
    ["words in one cell", () => TextSelection.create(doc, posOf(doc, "tableHeader") + 2, posOf(doc, "tableHeader") + 5), "text"],
    ["a callout selected as a block", () => NodeSelection.create(doc, posOf(doc, "callout")), "directive"],
    ["a directive block", () => NodeSelection.create(doc, posOf(doc, "directive")), "directive"],
  ];

  it.each(cases)("reads %s", (_name, make, expected) => {
    expect(selectionInfo(doc, make())?.kind ?? null).toBe(expected);
  });

  it("gives a selected code block's text as the range, not its own brackets", () => {
    const at = posOf(doc, "codeBlock");
    const block = doc.nodeAt(at) as Node;
    expect(selectionInfo(doc, NodeSelection.create(doc, at))).toEqual({ kind: "code", from: at + 1, to: at + block.nodeSize - 1 });
  });

  it("gives a cell selection the whole table as its range", () => {
    const at = posOf(doc, "table");
    const info = selectionInfo(doc, CellSelection.create(doc, posOf(doc, "tableHeader"), posOf(doc, "tableCell")));
    expect(info).toEqual({ kind: "table", from: at, to: at + (doc.nodeAt(at) as Node).nodeSize });
  });
});

describe("runnableIndex", () => {
  const run = (value: string, runnable: boolean): JSONContent => ({ type: "codeBlock", attrs: { language: "rust", runnable }, content: [text(value)] });
  const d = testDoc([p(text("Intro.")), run("one", true), run("not run", false), run("three", true)]);

  it("counts only the blocks the reader can run, in order", () => {
    const at = (name: string) => {
      let found = -1;
      d.descendants((node, pos) => {
        if (node.textContent === name && node.type.name === "codeBlock") found = pos;
      });
      return found;
    };
    expect(runnableIndex(d, at("one"))).toBe(0);
    expect(runnableIndex(d, at("three"))).toBe(1);
    expect(runnableIndex(d, at("not run"))).toBeNull();
  });

  it("is null where there is no code block", () => {
    expect(runnableIndex(d, 0)).toBeNull();
  });
});
