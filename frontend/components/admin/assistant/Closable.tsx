"use client";

import { useRef, type ReactNode } from "react";
import { closeCard, reopenCard, useClosedCards } from "../../../lib/agent/closed";
import Chevron from "./Chevron";
import { Icon } from "./icons";

/**
 * A card of the assistant with a cross. Closing one answers nothing and applies nothing. `folded` is the small line that stays where
 * the card was and opens it again; without it the card is gone, and a toast offers Undo.
 */
export default function Closable({ name, folded, over = false, children }: { /** The same for the same card after a reload, and never for another. */ name: string; folded?: string; /** It no longer matters, so it is closed until it is asked for. */ over?: boolean; children: ReactNode }) {
  const standing = useClosedCards().get(name);
  /** Pressed here, so the focus goes to what took the button's place and not to the top of the page. */
  const pressed = useRef(false);
  const focus = (element: HTMLElement | null) => {
    if (!element || !pressed.current) return;
    pressed.current = false;
    element.focus();
  };

  if (standing === "closed" || (over && standing !== "open")) {
    return folded ? (
      <button
        type="button"
        className="ag-folded"
        ref={focus}
        aria-expanded={false}
        onClick={() => {
          pressed.current = true;
          reopenCard(name);
        }}
      >
        <span>{folded}</span>
        <Chevron />
      </button>
    ) : null;
  }
  return (
    <div className="ag-closable">
      {children}
      <button
        type="button"
        className="ag-ibx"
        ref={focus}
        aria-label="Close"
        data-tip="Close"
        onClick={() => {
          pressed.current = true;
          closeCard(name, { leavesLine: Boolean(folded) });
        }}
      >
        <Icon name="close" size={13} />
      </button>
    </div>
  );
}
