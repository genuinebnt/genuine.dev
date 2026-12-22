"use client";

import type { CSSProperties, KeyboardEventHandler, Ref } from "react";
import { BLOCK_ACTION_LABELS, variantsOf } from "../../lib/editor/blockActions";
import { MAKE_BLOCK_OPTIONS, makeBlockInstruction } from "../../lib/editor/compose";
import { toolById } from "../../lib/editor/tools";
import { captionImage, fixDirectiveArguments, setVariant, sortTable, tableColumns } from "./blockAssist";
import { ConvertField, convertibleFrom } from "./ConvertField";
import { useMenuFocus } from "./menuKeys";
import { runTool } from "./runTool";
import type { EditorSession } from "./useEditorSession";

/** The tooltip modes the block actions own; the tooltip passes them through. */
export type BlockMode = "variant" | "turn" | "sort" | "tableTurn" | "column";

type Props = {
  session: EditorSession;
  kind: "image" | "table" | "directive";
  /** The block, from before it to after it. */
  range: { from: number; to: number };
  mode: string;
  /** Opens a menu, or closes it when it is the one open. */
  toggle: (mode: BlockMode) => void;
  /** Back to the bar. */
  close: () => void;
  /** Opens the one-line input for "Add a column". */
  openInput: (mode: "column") => void;
};

/**
 * What the tooltip shows over a selected image, table or directive block (board "Editor · select anything": Alt text,
 * Caption, Describe for a screen reader; Summarise, Add a column, Sort, Turn into; Change variant, Turn into, Fix its
 * arguments). Every result is a card or a deterministic change the author picked; nothing a model wrote is applied unseen.
 */
export function BlockActions({ session, kind, range, mode, toggle, close, openInput }: Props) {
  const { editor, imageAssist } = session;
  const { opening, takeFocus, onKeyDown } = useMenuFocus();
  const node = editor?.state.doc.nodeAt(range.from) ?? null;
  if (!editor || !node) return null;
  /** A button that opens a menu; `why` says what is missing when it cannot. */
  const menu = (id: BlockMode, label: string, why?: string) => (
    <button
      type="button"
      className={mode === id ? "on" : undefined}
      aria-haspopup="menu"
      aria-expanded={mode === id}
      disabled={why !== undefined}
      data-tip={why}
      onClick={(event) => {
        opening(event);
        toggle(id);
      }}
    >
      {label} ▾
    </button>
  );

  if (kind === "image") {
    const [alt, caption, describe] = BLOCK_ACTION_LABELS.image;
    return (
      <>
        <button type="button" onClick={() => void imageAssist.run(range.from, "alt")}>{alt}</button>
        <button type="button" onClick={() => captionImage(session, range.from)}>{caption}</button>
        <button type="button" onClick={() => void imageAssist.run(range.from, "describe")}>{describe}</button>
      </>
    );
  }

  if (kind === "table") {
    const [summarise, addColumn, sort, turnInto] = BLOCK_ACTION_LABELS.table;
    const summary = toolById("table-summary");
    const columns = tableColumns(node);
    return (
      <>
        <button type="button" disabled={!summary} onClick={() => summary && runTool(session, summary, range)}>{summarise}</button>
        <button type="button" onClick={() => openInput("column")}>{addColumn}</button>
        {menu("sort", sort, node.childCount < 3 ? "Sorting needs two rows under the header" : undefined)}
        {menu("tableTurn", turnInto)}
        {mode === "sort" && (
          <div ref={takeFocus} onKeyDown={onKeyDown} className="ag-menu mk" role="menu" aria-label="Sort the table by a column">
            {columns.map((name, column) =>
              (["ascending", "descending"] as const).map((direction) => (
                <button
                  key={`${column}${direction}`}
                  type="button"
                  role="menuitem"
                  className="mi"
                  onClick={() => {
                    close();
                    if (!sortTable(session, range.from, column, direction)) session.notify({ icon: "✓", tone: "var(--dim)", text: "Already in that order" });
                  }}
                >
                  <i>{direction === "ascending" ? "↑" : "↓"}</i>
                  <span>{name}</span>
                  <small>{direction === "ascending" ? "A to Z, small to large" : "Z to A, large to small"}</small>
                </button>
              )),
            )}
          </div>
        )}
        {mode === "tableTurn" && <MakeBlockMenu menuRef={takeFocus} onKeyDown={onKeyDown} session={session} range={range} close={close} label="Turn the table into another block" />}
      </>
    );
  }

  const [changeVariant, turnInto, fixArguments] = BLOCK_ACTION_LABELS.directive;
  const variants = variantsOf(node.type.name);
  const current = String(node.attrs.variant ?? "");
  return (
    <>
      {menu("variant", changeVariant, variants.length === 0 ? "This block has one look" : undefined)}
      {menu("turn", turnInto)}
      <button type="button" onClick={() => fixDirectiveArguments(session, range.from)}>{fixArguments}</button>
      {mode === "variant" && (
        <div ref={takeFocus} onKeyDown={onKeyDown} className="ag-menu mk" role="menu" aria-label="Change the variant">
          {variants.map((variant) => (
            <button
              key={variant}
              type="button"
              role="menuitemradio"
              aria-checked={variant === current}
              className="mi"
              onClick={() => {
                close();
                setVariant(session, range.from, variant);
              }}
            >
              <i>{variant === current ? "●" : "○"}</i>
              <span>{variant}</span>
              <small />
            </button>
          ))}
        </div>
      )}
      {mode === "turn" &&
        (convertibleFrom(session, node) ? (
          <div ref={takeFocus} onKeyDown={onKeyDown} className="ag-menu mk">
            <ConvertField session={session} pos={range.from} node={node} />
          </div>
        ) : (
          <MakeBlockMenu menuRef={takeFocus} onKeyDown={onKeyDown} session={session} range={range} close={close} label="Turn the block into another block" />
        ))}
    </>
  );
}

/** The blocks the assistant can rewrite a block as (the same list as "Make block"), keeping its words. */
function MakeBlockMenu({ session, range, close, label, menuRef, onKeyDown }: { session: EditorSession; range: { from: number; to: number }; close: () => void; label: string; menuRef: Ref<HTMLDivElement>; onKeyDown: KeyboardEventHandler<HTMLDivElement> }) {
  const target = { mode: "replace" as const, ...range };
  return (
    <div ref={menuRef} onKeyDown={onKeyDown} className="ag-menu mk" role="menu" aria-label={label}>
      {MAKE_BLOCK_OPTIONS.map((option, index) => (
        <div key={option.item.id}>
          {(index === 0 || MAKE_BLOCK_OPTIONS[index - 1].item.group !== option.item.group) && <div className="mg">{option.item.group}</div>}
          <button
            type="button"
            role="menuitem"
            className="mi"
            onClick={() => {
              close();
              void session.composer.run(makeBlockInstruction(option), target, { keepsWords: true, block: option.directive });
            }}
          >
            <i style={{ "--c": option.item.tone ?? "var(--vio)" } as CSSProperties}>{option.item.icon}</i>
            <span>{option.item.label}</span>
            <small>{option.item.hint.split(",")[0]}</small>
          </button>
        </div>
      ))}
    </div>
  );
}
