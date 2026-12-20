import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { blockAtLine } from "./blockLines";

const schema = new Schema({
  nodes: { doc: { content: "block+" }, paragraph: { content: "text*", group: "block" }, text: {} },
});
const doc = (...paragraphs: string[]) => schema.nodes.doc.create(null, paragraphs.map((text) => schema.nodes.paragraph.create(null, schema.text(text))));
const serialize = (block: import("@tiptap/pm/model").Node) => block.textContent;

describe("blockAtLine", () => {
  const markdown = "First.\n\nSecond block\nover two lines.\n\nThird.\n";
  const d = doc("First.", "Second block\nover two lines.", "Third.");

  it("finds the block a Markdown line falls in, including a later line of a multi-line block", () => {
    expect(blockAtLine(d, markdown, 4, serialize)).toEqual({ from: 8, to: 8 + d.child(1).nodeSize });
    expect(blockAtLine(d, markdown, 6, serialize)).toEqual({ from: 8 + d.child(1).nodeSize, to: d.content.size });
  });

  it("finds nothing for a blank line between blocks", () => {
    expect(blockAtLine(d, markdown, 2, serialize)).toBeNull();
  });

  it("gives up when a block no longer appears as written, rather than guess", () => {
    expect(blockAtLine(d, "First.\n\nSomething else\n", 3, serialize)).toBeNull();
  });
});
