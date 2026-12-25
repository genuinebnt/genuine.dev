import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import { fencedCode, linePart, lineOf } from "./askCode";
import { blockBody } from "./askLines";

const schema = new Schema({
  nodes: { doc: { content: "codeBlock+" }, codeBlock: { content: "text*", attrs: { language: { default: null }, filename: { default: null } } }, text: {} },
});
const code = (text: string, attrs = {}) => schema.node("codeBlock", attrs, text ? [schema.text(text)] : []);

describe("a code block that is asked about", () => {
  it("keeps code that has a fence of its own whole", () => {
    const text = "# Usage\n```sh\nrun\n```";
    const block = fencedCode(code(text, { language: "md", filename: "README.md" }));
    expect(block.split("\n")[0]).toBe('````md filename="README.md"');
    expect(blockBody(block)).toBe(text);
  });

  it("points at the line of the Markdown that a code line is on", () => {
    const block = fencedCode(code("let a = 1;\nlet b = 2;", { language: "rust" }));
    expect(block.split("\n")[linePart(2).line - 1]).toBe("let b = 2;");
  });

  it("forgets a line the code no longer has", () => {
    expect(lineOf("line-3", 3)).toBe(3);
    expect(lineOf("line-3", 2)).toBeNull();
    expect(lineOf(null, 2)).toBeNull();
  });
});
