/**
 * Adding, copying, moving and removing whole rows and columns, and which side a column is set to. A changed table is
 * described by the old row and column numbers in their new order, so the cells and the column's side always travel together.
 */
import type { Node, ResolvedPos } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { CellSelection } from "@tiptap/pm/tables";

export type Axis = "row" | "column";
export type Side = "left" | "center" | "right";
export type TableStep = "before" | "after" | "duplicate" | "back" | "forward" | "delete";
/** One cell of a table, by its row and column. */
export type CellAt = { table: number; row: number; column: number };

/** An old row or column number, or null for a new, empty one. */
type Order = (number | null)[];

const HEADER = 0;

export const columnsOf = (table: Node): number => table.child(HEADER).childCount;
const countOf = (table: Node, axis: Axis) => (axis === "row" ? table.childCount : columnsOf(table));
const orderOf = (count: number): Order => Array.from({ length: count }, (_, index) => index);

/** The cell that holds `$pos`, or null outside a table. */
export function cellAt($pos: ResolvedPos): CellAt | null {
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    if ($pos.node(depth).type.name !== "table") continue;
    return { table: $pos.before(depth), row: $pos.index(depth), column: $pos.depth > depth ? $pos.index(depth + 1) : 0 };
  }
  return null;
}

/** Whether a step makes sense there. A Markdown table begins with its header row, so that row stays the first and the only one of its kind. */
export function canStep(table: Node, axis: Axis, index: number, step: TableStep): boolean {
  const last = countOf(table, axis) - 1;
  if (axis === "row" && index === HEADER) return step === "after";
  if (step === "back") return index > (axis === "row" ? HEADER + 1 : 0);
  if (step === "forward") return index < last;
  if (step === "delete") return axis === "row" || last > 0;
  return true;
}

function stepped(count: number, index: number, step: TableStep): { order: Order; index: number } {
  const order = orderOf(count);
  switch (step) {
    case "before":
      return { order: order.toSpliced(index, 0, null), index };
    case "after":
      return { order: order.toSpliced(index + 1, 0, null), index: index + 1 };
    case "duplicate":
      return { order: order.toSpliced(index + 1, 0, index), index: index + 1 };
    case "delete":
      return { order: order.toSpliced(index, 1), index: Math.min(index, count - 2) };
    case "back":
    case "forward": {
      const to = step === "back" ? index - 1 : index + 1;
      return { order: order.toSpliced(index, 1).toSpliced(to, 0, index), index: to };
    }
  }
}

function rebuilt(table: Node, rows: Order, columns: Order): Node {
  const { tableRow, tableCell, tableHeader } = table.type.schema.nodes;
  const blank = (row: number) => (row === HEADER ? tableHeader : tableCell).createAndFill() as Node;
  const sides = table.attrs.alignments as (Side | null)[];
  return table.type.create(
    { ...table.attrs, alignments: sides.length === 0 ? sides : columns.map((column) => (column === null ? null : (sides[column] ?? null))) },
    rows.map((from, row) => {
      const old = from === null ? null : table.child(from);
      return tableRow.create(
        old?.attrs,
        columns.map((column) => (old && column !== null && old.maybeChild(column)) || blank(row)),
      );
    }),
  );
}

function cellPos(tr: Transaction, { table, row, column }: CellAt): number {
  const node = tr.doc.nodeAt(table) as Node;
  let pos = table + 1;
  for (let index = 0; index < row; index += 1) pos += node.child(index).nodeSize;
  pos += 1;
  for (let index = 0; index < column; index += 1) pos += node.child(row).child(index).nodeSize;
  return pos;
}

/** Selects the whole row or column a cell is in. */
export function selectLine(tr: Transaction, at: CellAt, axis: Axis): Transaction {
  const node = tr.doc.nodeAt(at.table) as Node;
  const [first, last] = axis === "row" ? [{ ...at, column: 0 }, { ...at, column: columnsOf(node) - 1 }] : [{ ...at, row: 0 }, { ...at, row: node.childCount - 1 }];
  return tr.setSelection(CellSelection.create(tr.doc, cellPos(tr, first), cellPos(tr, last)));
}

/** Does the step on the row or column of a cell. A new line gets the caret; one that moved or was copied stays selected. */
export function stepTable(state: EditorState, at: CellAt, axis: Axis, step: TableStep): Transaction | null {
  const table = state.doc.nodeAt(at.table);
  if (table?.type.name !== "table" || !canStep(table, axis, at[axis], step)) return null;
  const { order, index } = stepped(countOf(table, axis), at[axis], step);
  const next = axis === "row" ? rebuilt(table, order, orderOf(columnsOf(table))) : rebuilt(table, orderOf(table.childCount), order);
  const tr = state.tr.replaceWith(at.table, at.table + table.nodeSize, next);
  const now = { ...at, [axis]: index };
  if (step === "before" || step === "after" || step === "delete") return tr.setSelection(TextSelection.near(tr.doc.resolve(cellPos(tr, now) + 1))).scrollIntoView();
  return selectLine(tr, now, axis);
}

export function sideOf(table: Node, column: number): Side {
  return (table.attrs.alignments as (Side | null)[])[column] ?? "left";
}

/** Sets a column to one side. Left is how a table reads anyway, so it is kept as nothing at all. */
export function alignColumn(state: EditorState, at: CellAt, side: Side): Transaction | null {
  const table = state.doc.nodeAt(at.table);
  if (table?.type.name !== "table") return null;
  const sides = orderOf(columnsOf(table)).map((_, column) => {
    const chosen = column === at.column ? side : sideOf(table, column);
    return chosen === "left" ? null : chosen;
  });
  return state.tr.setNodeAttribute(at.table, "alignments", sides.every((each) => each === null) ? [] : sides);
}

/** The row or column that is selected as a whole, for the keys that move it. */
export function selectedLine(state: EditorState): { at: CellAt; axis: Axis } | null {
  const { selection } = state;
  if (!(selection instanceof CellSelection)) return null;
  const from = cellAt(state.doc.resolve(selection.$anchorCell.pos + 1));
  const to = cellAt(state.doc.resolve(selection.$headCell.pos + 1));
  if (!from || !to) return null;
  if (from.column === to.column && selection.isColSelection()) return { at: from, axis: "column" };
  if (from.row === to.row && selection.isRowSelection()) return { at: from, axis: "row" };
  return null;
}
