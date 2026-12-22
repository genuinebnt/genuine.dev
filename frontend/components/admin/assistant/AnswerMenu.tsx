"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLeaveRef } from "../../../lib/leaveMotion";
import { moveMenuFocus } from "../../ui/menuKeyboard";
import { useFloatingMenu } from "../../ui/useFloatingMenu";

/** Holds the longest choice beside its note, so the menu is placed by the width it really takes and stays on a phone's screen. */
const WIDTH = 290;

export type AnswerChoice = { label: string; about: string; run: () => void | Promise<void> };

/** What else an answer can become, under one "More" so the row under it stays short. */
export default function AnswerMenu({ choices, disabled }: { choices: AnswerChoice[]; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuLeave = useLeaveRef(menuRef);
  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const { placement, leave } = useFloatingMenu({ open, triggerRef, menuRef, onClose: close, minWidth: WIDTH });
  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
  }, [open]);
  return (
    <>
      <button ref={triggerRef} className="k-btn xs ghost" type="button" disabled={disabled} aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        More
      </button>
      {open &&
        createPortal(
          <div
            ref={menuLeave}
            className={`k-menu ins-menu${placement?.flipped ? " up" : ""}`}
            role="menu"
            aria-label="More for this answer"
            style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, width: placement?.width, visibility: placement ? "visible" : "hidden" }}
            onKeyDown={(event) => {
              if (event.key === "Tab") close(false);
              else if (menuRef.current) moveMenuFocus(event, menuRef.current, "[role=menuitem]");
            }}
          >
            {choices.map((choice) => (
              <button
                key={choice.label}
                type="button"
                role="menuitem"
                // The menu's own Back step on a phone goes first: a choice that opens a page would be undone by it.
                onClick={() => {
                  void leave().then(choice.run);
                  close();
                }}
              >
                {choice.label}
                <span>{choice.about}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
