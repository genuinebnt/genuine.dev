import { describe, expect, it } from "vitest";
import { cursorAt, indentEdit, newlineEdit } from "./cursor";

describe("cursorAt", () => {
  it("counts lines and columns from 1", () => {
    expect(cursorAt("ab\ncde", 0, 0)).toMatchObject({ line: 1, col: 1 });
    expect(cursorAt("ab\ncde", 5, 5)).toMatchObject({ line: 2, col: 3 });
  });

  it("reports the lines a selection covers, leaving out a line it only reaches the start of", () => {
    expect(cursorAt("a\nb\nc", 0, 2)).toMatchObject({ fromLine: 1, toLine: 1 });
    expect(cursorAt("a\nb\nc", 0, 3)).toMatchObject({ fromLine: 1, toLine: 2 });
    expect(cursorAt("a\nb\nc", 0, 4)).toMatchObject({ fromLine: 1, toLine: 2 });
  });
});

describe("indentEdit", () => {
  it("moves a bare cursor to the next stop", () => {
    expect(indentEdit("ab", 2, 2, false)).toEqual({ text: "ab  ", from: 4, to: 4 });
  });

  it("indents every non-empty line of a selection and keeps it selected", () => {
    const edit = indentEdit("a\n\nb", 0, 4, false);
    expect(edit.text).toBe("    a\n\n    b");
    expect(edit.from).toBe(4);
  });

  it("outdents one level, never past the line start", () => {
    expect(indentEdit("    a\n  b", 0, 9, true).text).toBe("a\nb");
    expect(indentEdit("  b", 1, 1, true)).toEqual({ text: "b", from: 0, to: 0 });
  });
});

describe("newlineEdit", () => {
  it("keeps the indentation", () => {
    expect(newlineEdit("  let a = 1;", 12, 12).text).toBe("  let a = 1;\n  ");
  });

  it("goes one level deeper after an opening brace", () => {
    expect(newlineEdit("fn x() {", 8, 8)).toEqual({ text: "fn x() {\n    ", from: 13, to: 13 });
  });

  it("opens a block between a pair, with the closer on its own line", () => {
    const edit = newlineEdit("f({})", 3, 3);
    expect(edit.text).toBe("f({\n    \n})");
    expect(edit.from).toBe(8);
  });
});
