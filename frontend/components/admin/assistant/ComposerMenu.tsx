"use client";

import { useEffect, useRef } from "react";
import BlockPicture from "./BlockPicture";

export type MenuRow = {
  key: string;
  title: string;
  about?: string;
  /** Shows the small drawing of this kind of block before the words. */
  picture?: string;
  /** Something typed (`/plan`), set in the code font with what it does after it. */
  typed?: boolean;
  /** What is inside, opened with the word at the end of the row or with →. */
  inside?: { said: string; open: () => void };
  choose: () => void;
};

/** What the message box offers over itself, and what it is called. `none` stands in place of the rows when there are none. */
export type BoxMenu = { title: string; rows: MenuRow[]; none?: string };

/** The menu over the message box. The focus stays in the box, whose keys move `choice`. */
export default function ComposerMenu({ id, menu, choice, onChoice }: { id: string; menu: BoxMenu; choice: number; onChoice: (at: number) => void }) {
  // The arrow keys can walk past the menu's edge; the chosen row stays in view.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [choice, menu]);
  return (
    <div className="cz-menu" onMouseDown={(event) => event.preventDefault()}>
      <p className="tt">{menu.title}</p>
      {menu.rows.length === 0 && menu.none && (
        <p className="none" role="status">
          {menu.none}
        </p>
      )}
      <div ref={list} id={id} role="listbox" aria-label={menu.title}>
        {menu.rows.map((row, at) => (
          <button key={row.key} id={`${id}-${at}`} type="button" role="option" aria-selected={at === choice} className={`${at === choice ? "on" : ""}${row.typed ? " typed" : ""}`} onMouseMove={() => onChoice(at)} onClick={row.choose}>
            {row.picture && <BlockPicture kind={row.picture} />}
            <span className="tx">
              <b>{row.title}</b>
              {row.about && <small>{row.about}</small>}
            </span>
            {row.inside && (
              <span
                className="in"
                onClick={(event) => {
                  event.stopPropagation();
                  row.inside?.open();
                }}
              >
                {row.inside.said} ›
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
