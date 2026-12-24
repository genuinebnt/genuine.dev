"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { AdminItem } from "../../../lib/admin/types";
import { dropdownKey } from "../../ui/menuKeyboard";
import { MenuRow } from "../../ui/MenuRow";
import { useFloatingMenu } from "../../ui/useFloatingMenu";
import { askAbout } from "../../../lib/agent/askAbout";
import { useAssistantOn } from "../../../lib/agent/available";
import { holdsImportedWords } from "../../../lib/imported";
import RowActions, { type RowHandlers } from "./RowActions";
import SchedulePrompt from "./SchedulePrompt";
import LineIcon from "../../ui/LineIcon";

/** A row's "⋯": the lifecycle moves its state allows, then open, duplicate and delete. */
export default function RowMenu({
  row,
  onLifecycle,
  onDelete,
  onDuplicate,
}: RowHandlers & { row: AdminItem }) {
  const [open, setOpen] = useState<"menu" | "schedule" | null>(null);
  const assistant = useAssistantOn();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuLeave = useLeaveRef(menuRef);
  const close = useCallback((returnFocus = true) => {
    setOpen(null);
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  // On <body>: the table cuts off whatever reaches past its last row.
  const { placement } = useFloatingMenu({ open: open !== null, triggerRef, menuRef, onClose: close, minWidth: open === "schedule" ? 264 : 214, measureKey: open });

  useEffect(() => {
    if (open === "menu") menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
  }, [open]);

  const pick = (run: () => void) => () => {
    close(false);
    run();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="lb-more"
        aria-label={`More for ${row.title}`}
        aria-haspopup="menu"
        aria-expanded={open !== null}
        onClick={() => (open ? close() : setOpen("menu"))}
      >
        <LineIcon name="more" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuLeave}
            className={`k-menu lb-rowmenu${placement?.flipped ? " up" : ""}`}
            style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, width: placement?.width, maxHeight: placement?.maxHeight, visibility: placement ? "visible" : "hidden" }}
            onKeyDown={(event) => open === "menu" && dropdownKey(event, menuRef.current, () => close(false))}
          >
            {open === "menu" ? (
              <div role="menu" aria-label={`Actions for ${row.title}`}>
                <RowActions row={row} onLifecycle={onLifecycle} onDelete={onDelete} onDuplicate={onDuplicate} onSchedule={() => setOpen("schedule")} pick={pick}>
                  {assistant && (
                    <MenuRow icon="star" onClick={pick(() => askAbout({ id: `document:${row.slug}`, label: row.title, text: `The owner asks about the ${row.kind} “${row.title}” (slug: ${row.slug}, ${row.status}).`, outside: holdsImportedWords(row) }, `What should I do next with “${row.title}”?`))}>
                      Ask the assistant
                    </MenuRow>
                  )}
                </RowActions>
              </div>
            ) : (
              <SchedulePrompt
                label={row.title}
                initial={row.scheduled_at}
                onCancel={close}
                onSchedule={(at) => {
                  close();
                  onLifecycle("scheduled", at);
                }}
              />
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
