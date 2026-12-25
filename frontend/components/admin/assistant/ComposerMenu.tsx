"use client";

import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { menuStep } from "../../../lib/agent/composer";
import { oneLine } from "../../../lib/agent/blockAsk";
import { fieldProps } from "../../../lib/fieldKinds";
import BlockPicture, { SketchPicture, type Sketch } from "./BlockPicture";

export type MenuRow = {
  key: string;
  title: string;
  about?: string;
  /** Shows the small drawing of this kind of block with the words. */
  picture?: string;
  /** Shows this picture that goes along. */
  sketch?: Sketch;
  /** Something typed (`/plan`), set in the code font with what it does after it. */
  typed?: boolean;
  /** The last of the drawings, which only opens the rest of them. */
  more?: boolean;
  /** What is inside, opened with the word at the end of the row or with →. */
  inside?: { said: string; open: () => void };
  choose: () => void;
};

/**
 * What the message box offers over itself, and what it is called: `tiles` with a drawing each, then `rows`. `none` stands in place of them when there are
 * none, `hint` under them.
 */
export type BoxMenu = {
  title: string;
  tiles?: MenuRow[];
  rows: MenuRow[];
  none?: string;
  hint?: string;
  /** Which one is chosen as it opens. */
  start?: number;
  /** A line to paste numbers or rows in, over the choices. */
  paste?: { value: string; change: (text: string) => void };
};

/** Every choice of a menu, in the order the arrow keys go through them. */
export const choicesIn = (menu: BoxMenu): MenuRow[] => [...(menu.tiles ?? []), ...menu.rows];

/** What a key does in an open menu, wherever the focus is. True when it did something. `list` is the element that holds the choices. */
export function menuKey(event: KeyboardEvent, menu: BoxMenu, choice: number, onChoice: (at: number) => void, list: HTMLElement | null): boolean {
  const choices = choicesIn(menu);
  const chosen = choices[choice];
  if (event.nativeEvent.isComposing || !chosen) return false;
  const act = (does: () => void) => {
    event.preventDefault();
    does();
    return true;
  };
  if (event.key === "Enter") return act(chosen.choose);
  if (event.key === "ArrowRight" && chosen.inside) return act(chosen.inside.open);
  const grid = list?.querySelector(".tiles");
  const columns = grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 1;
  const next = menuStep(event.key, choice, { tiles: menu.tiles?.length ?? 0, columns, rows: menu.rows.length });
  return next !== null && act(() => onChoice(next));
}

/** Kept free between the menu and what cuts it off. */
const MARGIN = 10;

/** The room over `box` before something around it would cut the menu off. */
function roomOver(box: HTMLElement): number {
  let edge = 0;
  for (let around = box.parentElement; around; around = around.parentElement) {
    if (getComputedStyle(around).overflowY !== "visible") edge = Math.max(edge, around.getBoundingClientRect().top);
  }
  return box.getBoundingClientRect().top - edge;
}

type Props = { id: string; menu: BoxMenu; choice: number; onChoice: (at: number) => void };

/** The menu over the message box. Opened by typing, the focus stays in the box, whose keys move `choice`. */
export default function ComposerMenu({ id, menu, choice, onChoice, onClose }: Props & { /** Set for the menu of a field, which takes the focus and so its own keys; hears that it was closed or done with. */ onClose?: () => void }) {
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const self = useRef<HTMLDivElement>(null);
  // The box grows with the cards in it, so the room is measured each time the menu is drawn.
  useLayoutEffect(() => {
    const menuNow = self.current;
    if (menuNow?.parentElement) menuNow.style.setProperty("--room", `${Math.round(roomOver(menuNow.parentElement) - 2 * MARGIN)}px`);
  });
  // The arrow keys can walk past the menu's edge; the chosen row stays in view.
  useEffect(() => {
    list.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [choice, menu.title]);
  const takesFocus = onClose !== undefined;
  useEffect(() => {
    if (takesFocus) (field.current ?? list.current)?.focus({ preventScroll: true });
  }, [takesFocus, menu.title]);

  const tiles = menu.tiles ?? [];
  const option = (row: MenuRow, at: number, drawn: boolean) => (
    <button
      key={row.key}
      id={`${id}-${at}`}
      type="button"
      role="option"
      tabIndex={-1}
      aria-selected={at === choice}
      className={`${row.more ? "more" : drawn ? "tile" : "row"}${at === choice ? " on" : ""}${row.typed ? " typed" : ""}`}
      onMouseMove={() => onChoice(at)}
      onClick={row.choose}
    >
      {row.sketch ? <SketchPicture sketch={row.sketch} /> : row.picture && <BlockPicture kind={row.picture} />}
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
  );
  return (
    <div
      ref={self}
      className="cz-menu"
      onMouseDown={(event) => event.target !== field.current && event.preventDefault()}
      onKeyDown={(event) => {
        if (!onClose) return;
        // What is typed or pasted is kept as it is typed, so Enter there is done with it.
        if (event.key === "Escape" || event.key === "Tab" || (event.key === "Enter" && menu.paste?.value.trim() && event.target === field.current)) {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        } else if (event.target !== field.current || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) menuKey(event, menu, choice, onChoice, list.current);
      }}
    >
      <p className="tt">{menu.title}</p>
      {menu.paste && (
        <input
          {...fieldProps("text", { enterKeyHint: "done" })}
          ref={field}
          className="paste"
          aria-label="Paste numbers or rows"
          aria-controls={id}
          aria-activedescendant={`${id}-${choice}`}
          placeholder="Paste numbers: 410, 71, 96"
          value={menu.paste.value}
          onChange={(event) => menu.paste?.change(event.target.value)}
          onPaste={(event) => {
            const pasted = event.clipboardData.getData("text");
            if (!/[\t\n]/.test(pasted.trim())) return;
            event.preventDefault();
            const { value, selectionStart, selectionEnd } = event.currentTarget;
            menu.paste?.change(value.slice(0, selectionStart ?? value.length) + oneLine(pasted) + value.slice(selectionEnd ?? value.length));
          }}
        />
      )}
      {tiles.length + menu.rows.length === 0 && menu.none && (
        <p className="none" role="status">
          {menu.none}
        </p>
      )}
      <div ref={list} id={id} role="listbox" aria-label={menu.title} tabIndex={-1} aria-activedescendant={takesFocus && !menu.paste ? `${id}-${choice}` : undefined}>
        {tiles.length > 0 && (
          <div className="tiles" role="presentation">
            {tiles.map((row, at) => option(row, at, true))}
          </div>
        )}
        {menu.rows.length > 0 && (
          <div className={tiles.length > 0 ? "rows under" : "rows"} role="presentation">
            {menu.rows.map((row, at) => option(row, tiles.length + at, false))}
          </div>
        )}
      </div>
      {menu.hint && <p className="none">{menu.hint}</p>}
    </div>
  );
}
