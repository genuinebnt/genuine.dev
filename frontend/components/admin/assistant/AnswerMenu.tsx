"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLeaveRef } from "../../../lib/leaveMotion";
import type { MenuIconName } from "../../ui/menuIcons";
import { dropdownKey } from "../../ui/menuKeyboard";
import { MenuRow } from "../../ui/MenuRow";
import { useFloatingMenu } from "../../ui/useFloatingMenu";

/** Holds the longest choice beside its note, so the menu is placed by the width it really takes and stays on a phone's screen. */
const WIDTH = 330;

export type AnswerChoice = { label: string; icon: MenuIconName; about: string; run: () => void | Promise<void> };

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
            className={`k-menu${placement?.flipped ? " up" : ""}`}
            role="menu"
            aria-label="More for this answer"
            style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, width: placement?.width, visibility: placement ? "visible" : "hidden" }}
            onKeyDown={(event) => dropdownKey(event, menuRef.current, () => close(false))}
          >
            {choices.map((choice) => (
              <MenuRow
                key={choice.label}
                icon={choice.icon}
                note={choice.about}
                // The menu's own Back step on a phone goes first: a choice that opens a page would be undone by it.
                onClick={() => {
                  void leave().then(choice.run);
                  close();
                }}
              >
                {choice.label}
              </MenuRow>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
