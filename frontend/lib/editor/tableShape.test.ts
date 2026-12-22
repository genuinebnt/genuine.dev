import { EditorState, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { alignColumn, canStep, cellAt, selectedLine, selectLine, stepTable, type Axis, type CellAt, type TableStep } from "./tableShape";
import { p, testDoc, text } from "./testing";

const row = (type: string, words: string[]) => ({ type: "tableRow", content: words.map((word) => ({ type, content: [word ? p(text(word)) : p()] })) });
const open = (alignments: (string | null)[] = []) =>
  EditorState.create({
    doc: testDoc([p(text("Before")), { type: "table", attrs: { alignments }, content: [row("tableHeader", ["A", "B", "C"]), row("tableCell", ["1", "2", "3"]), row("tableCell", ["4", "5", "6"])] }]),
  });
const at = (row: number, column: number): CellAt => ({ table: 8, row, column });
const words = (state: EditorState) => {
  const table = state.doc.child(1);
  return table.content.content.map((line) => line.content.content.map((cell) => cell.textContent || "_").join(""));
};
const after = (cell: CellAt, axis: Axis, step: TableStep, state = open()) => state.apply(stepTable(state, cell, axis, step)!);

describe("rows and columns", () => {
  it.each([
    ["before", ["A_BC", "1_23", "4_56"]],
    ["after", ["AB_C", "12_3", "45_6"]],
    ["duplicate", ["ABBC", "1223", "4556"]],
    ["back", ["BAC", "213", "546"]],
    ["forward", ["ACB", "132", "465"]],
    ["delete", ["AC", "13", "46"]],
  ] as [TableStep, string[]][])("a column: %s", (step, expected) => {
    expect(words(after(at(1, 1), "column", step))).toEqual(expected);
  });

  it.each([
    ["before", ["ABC", "123", "___", "456"]],
    ["duplicate", ["ABC", "123", "456", "456"]],
    ["back", ["ABC", "456", "123"]],
    ["delete", ["ABC", "123"]],
  ] as [TableStep, string[]][])("a row: %s", (step, expected) => {
    expect(words(after(at(2, 0), "row", step))).toEqual(expected);
  });

  it("keeps the header row first and the only one, and one column at least", () => {
    const table = open().doc.child(1);
    expect((["before", "after", "duplicate", "back", "forward", "delete"] as const).filter((step) => canStep(table, "row", 0, step))).toEqual(["after"]);
    expect(canStep(table, "row", 1, "back")).toBe(false);
    const single = after(at(0, 0), "column", "delete", after(at(0, 0), "column", "delete"));
    expect(canStep(single.doc.child(1), "column", 0, "delete")).toBe(false);
  });

  it("gives a new column a header cell, and the caret goes in it", () => {
    const next = after(at(0, 1), "column", "after");
    expect(next.doc.child(1).child(0).child(2).type.name).toBe("tableHeader");
    expect(next.selection).toBeInstanceOf(TextSelection);
    expect(cellAt(next.selection.$from)).toEqual(at(0, 2));
  });
});

describe("a column's side", () => {
  it("travels with the column", () => {
    const sides = (state: EditorState) => state.doc.child(1).attrs.alignments;
    const start = open([null, "right", "center"]);
    expect(sides(after(at(0, 1), "column", "back", start))).toEqual(["right", null, "center"]);
    expect(sides(after(at(0, 0), "column", "delete", start))).toEqual(["right", "center"]);
    expect(sides(after(at(0, 1), "column", "after", start))).toEqual([null, "right", null, "center"]);
    expect(sides(after(at(1, 0), "row", "after", start))).toEqual([null, "right", "center"]);
  });

  it("is set for one column, and nothing is kept once every column is on the left again", () => {
    const start = open();
    const right = start.apply(alignColumn(start, at(0, 2), "right")!);
    expect(right.doc.child(1).attrs.alignments).toEqual([null, null, "right"]);
    expect(right.apply(alignColumn(right, at(0, 2), "left")!).doc.child(1).attrs.alignments).toEqual([]);
  });
});

it("knows a whole row or column that is selected", () => {
  const state = open();
  expect(selectedLine(state)).toBeNull();
  expect(selectedLine(state.apply(selectLine(state.tr, at(1, 2), "column")))).toEqual({ axis: "column", at: at(0, 2) });
  expect(selectedLine(state.apply(selectLine(state.tr, at(1, 2), "row")))).toEqual({ axis: "row", at: at(1, 0) });
});
