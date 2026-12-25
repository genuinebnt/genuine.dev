"use client";

import { Fragment, useEffect, useLayoutEffect, useState, type CSSProperties } from "react";
import { useEditorState } from "@tiptap/react";
import { MenuDivider, MenuGroup, MenuRow } from "../ui/MenuRow";
import type { MenuIconName } from "../ui/menuIcons";
import { runAction } from "../../lib/actions/registry";
import { canStep, cellAt, columnsOf, selectLine, sideOf, type Axis, type CellAt, type Side, type TableStep } from "../../lib/editor/tableShape";
import Sheet from "../ui/Sheet";
import { Popover } from "./Popover";
import { usePhoneEditor } from "./usePhoneEditor";
import type { EditorSession } from "./useEditorSession";
import LineIcon from "../ui/LineIcon";

type Editor = NonNullable<EditorSession["editor"]>;

const SIDES: { side: Side; label: string }[] = [
  { side: "left", label: "Left" },
  { side: "center", label: "Centre" },
  { side: "right", label: "Right" },
];

const STEPS: Record<Axis, { step: TableStep; label: string; icon: MenuIconName; keys?: string }[]> = {
  column: [
    { step: "before", label: "Add column before", icon: "plus" },
    { step: "after", label: "Add column after", icon: "plus" },
    { step: "duplicate", label: "Duplicate", icon: "duplicate" },
    { step: "back", label: "Move left", icon: "left", keys: "⌥←" },
    { step: "forward", label: "Move right", icon: "right", keys: "⌥→" },
    { step: "delete", label: "Delete column", icon: "bin" },
  ],
  row: [
    { step: "before", label: "Add row above", icon: "plus" },
    { step: "after", label: "Add row below", icon: "plus" },
    { step: "duplicate", label: "Duplicate", icon: "duplicate" },
    { step: "back", label: "Move up", icon: "up", keys: "⌥↑" },
    { step: "forward", label: "Move down", icon: "down", keys: "⌥↓" },
    { step: "delete", label: "Delete row", icon: "bin" },
  ],
};

const tableDom = (editor: Editor, table: number): HTMLElement | null => {
  const dom = editor.view.nodeDOM(table);
  return dom instanceof HTMLElement ? dom : null;
};

/** The cell an element of the page belongs to. */
function cellUnder(editor: Editor, target: EventTarget | null): CellAt | null {
  const cell = target instanceof Element ? target.closest("td, th") : null;
  if (!cell || !editor.view.dom.contains(cell)) return null;
  return cellAt(editor.state.doc.resolve(editor.view.posAtDOM(cell, 0)));
}

type Frame = Record<"left" | "top" | "width" | "height" | "x" | "y", number>;

/** Where the table stands in the column, and the middle of the cell's column and row on its edges, inside what a sideways scroll leaves in sight. */
function frameOf(editor: Editor, at: CellAt, column: HTMLElement): Frame | null {
  const wrapper = tableDom(editor, at.table);
  const cell = wrapper?.querySelectorAll("tr")[at.row]?.children[at.column];
  if (!wrapper || !cell) return null;
  const [origin, table, box] = [column, wrapper, cell].map((element) => element.getBoundingClientRect());
  const [from, to] = [Math.max(box.left, table.left), Math.min(box.right, table.right)];
  return {
    left: table.left - origin.left,
    top: table.top - origin.top,
    width: table.width,
    height: table.height,
    x: Math.min(Math.max((from + to) / 2, table.left), table.right) - table.left,
    y: (box.top + box.bottom) / 2 - table.top,
  };
}

const sameCell = (a: CellAt | null, b: CellAt | null) => a?.table === b?.table && a?.row === b?.row && a?.column === b?.column;

/**
 * A handle on the row and on the column of the cell under the pointer, or of the cursor's cell, and a button to add one at
 * each end (EditorParts, "Table · handles"). A handle selects its row or column and opens what can be done with it.
 */
export function TableHandles({ session, column }: { session: EditorSession; column: HTMLElement | null }) {
  const { editor } = session;
  const phone = usePhoneEditor();
  const caret = useEditorState({ editor, selector: ({ editor: e }) => (e ? cellAt(e.state.selection.$from) : null), equalityFn: sameCell });
  const [hovered, setHovered] = useState<CellAt | null>(null);
  const [open, setOpen] = useState<{ axis: Axis; at: CellAt; anchor: HTMLElement } | null>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const at = open?.at ?? hovered ?? caret;

  useEffect(() => {
    if (!editor || !column) return;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch" || (event.target as Element).closest(".ed-tbl")) return;
      const cell = cellUnder(editor, event.target);
      setHovered((now) => (sameCell(now, cell) ? now : cell));
    };
    const leave = () => setHovered(null);
    // An edit can move the cell or take it away, and typing is done at the cursor.
    const onUpdate = () => {
      setHovered(null);
      setOpen(null);
    };
    column.addEventListener("pointermove", onMove);
    column.addEventListener("pointerleave", leave);
    editor.on("update", onUpdate);
    return () => {
      column.removeEventListener("pointermove", onMove);
      column.removeEventListener("pointerleave", leave);
      editor.off("update", onUpdate);
    };
  }, [editor, column]);

  const { table, row, column: across } = at ?? { table: -1, row: 0, column: 0 };
  useLayoutEffect(() => {
    const dom = editor && table >= 0 ? tableDom(editor, table) : null;
    if (!editor || !column || !dom) return setFrame(null);
    const place = () => setFrame(frameOf(editor, { table, row, column: across }, column));
    place();
    // A line that wraps, a new row or a block above that grows moves the table without moving the cell.
    const moved = new ResizeObserver(place);
    for (const element of [dom, column, ...dom.querySelectorAll("tr")]) moved.observe(element);
    dom.addEventListener("scroll", place);
    return () => {
      moved.disconnect();
      dom.removeEventListener("scroll", place);
    };
  }, [editor, column, table, row, across]);

  if (!editor || !at || !frame) return null;
  const node = editor.state.doc.nodeAt(at.table);
  if (node?.type.name !== "table") return null;

  const openLine = (axis: Axis) => (event: React.MouseEvent<HTMLButtonElement>) => {
    if (open?.axis === axis) return setOpen(null);
    editor.view.focus();
    editor.view.dispatch(selectLine(editor.state.tr, at, axis));
    setOpen({ axis, at, anchor: event.currentTarget });
  };
  const run = (axis: Axis, line: CellAt, step: TableStep) => {
    setOpen(null);
    runAction("editor.changeTable", { at: line, axis, step });
  };
  const addAtEnd = (axis: Axis) => run(axis, axis === "row" ? { ...at, row: node.childCount - 1 } : { ...at, column: columnsOf(node) - 1 }, "after");
  // The press must not take the focus from the text, or a phone's keyboard would close and open again.
  const keepFocus = (event: React.PointerEvent) => event.preventDefault();

  const name = open?.axis === "row" ? (open.at.row === 0 ? "Header row" : `Row · ${node.maybeChild(open.at.row)?.firstChild?.textContent.trim() || open.at.row}`) : `Column · ${node.child(0).maybeChild(open?.at.column ?? 0)?.textContent.trim() || (open?.at.column ?? 0) + 1}`;
  const menu = open && (
    <LineMenu
      axis={open.axis}
      name={phone ? null : name}
      side={open.axis === "column" ? sideOf(node, open.at.column) : null}
      steps={STEPS[open.axis].filter(({ step }) => canStep(node, open.axis, open.at[open.axis], step))}
      onStep={(step) => run(open.axis, open.at, step)}
      onSide={(side) => {
        setOpen(null);
        runAction("editor.changeTable", { at: open.at, side });
      }}
    />
  );

  return (
    <div className="ed-tbl" style={{ insetInlineStart: frame.left, insetBlockStart: frame.top, inlineSize: frame.width, blockSize: frame.height, "--x": `${frame.x}px`, "--y": `${frame.y}px` } as CSSProperties} onPointerDown={keepFocus}>
      <button type="button" className={`ed-tblh col${open?.axis === "column" ? " on" : ""}`} aria-label="Column menu" aria-haspopup="menu" aria-expanded={open?.axis === "column"} onClick={openLine("column")}>
        <LineIcon name="more" />
      </button>
      <button type="button" className={`ed-tblh row${open?.axis === "row" ? " on" : ""}`} aria-label="Row menu" aria-haspopup="menu" aria-expanded={open?.axis === "row"} onClick={openLine("row")}>
        <LineIcon name="moreDown" />
      </button>
      <div className="ed-tbl-acts">
        <button type="button" className="ed-add" aria-label="Add a row" onClick={() => addAtEnd("row")}>
          <LineIcon name="plus" size={12} /><span>row</span>
        </button>
        <button type="button" className="ed-add" aria-label="Add a column" onClick={() => addAtEnd("column")}>
          <LineIcon name="plus" size={12} /><span>column</span>
        </button>
      </div>
      {phone ? (
        <Sheet open={open !== null} onClose={() => setOpen(null)} title={name}>
          <div className="ed-sheet-rows" role="menu" aria-label={name}>
            {menu}
          </div>
        </Sheet>
      ) : (
        open && (
          <Popover anchor={open.anchor} onClose={() => setOpen(null)} className="ed-list ed-blockmenu" menu={`${name} menu`}>
            {menu}
          </Popover>
        )
      )}
    </div>
  );
}

/** What can be done with a whole row or column. */
function LineMenu({ axis, name, side, steps, onStep, onSide }: { axis: Axis; name: string | null; side: Side | null; steps: (typeof STEPS)[Axis]; onStep: (step: TableStep) => void; onSide: (side: Side) => void }) {
  return (
    <>
      {name && <MenuGroup>{name}</MenuGroup>}
      {side && (
        <div className="k-seg mono wide" role="group" aria-label="Which side the column stands on">
          {SIDES.map((each) => (
            <button key={each.side} type="button" role="menuitemradio" aria-checked={side === each.side} className={side === each.side ? "on" : undefined} onClick={() => onSide(each.side)}>
              {each.label}
            </button>
          ))}
        </div>
      )}
      {steps.map(({ step, label, icon, keys }) => (
        <Fragment key={step}>
          {step === "delete" && <MenuDivider />}
          <MenuRow icon={icon} keys={keys} bad={step === "delete"} data-axis={axis} onClick={() => onStep(step)}>
            {label}
          </MenuRow>
        </Fragment>
      ))}
    </>
  );
}
