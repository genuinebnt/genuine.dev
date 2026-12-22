"use client";

import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AskList, type AskTarget } from "./AskList";
import type { EditorSession } from "./useEditorSession";

/** The chip sits this far under the last selected line, clear of the system's own Copy / Look Up menu above it. */
const CHIP_GAP = 12;
const CHIP_INSET = 18;

/** A sheet from the bottom of a phone, over a scrim that closes it. */
export function AskSheet({ session, selection, root, onClose, onAsked }: { session: EditorSession; selection: AskTarget; root: HTMLElement; onClose: () => void; onAsked?: () => void }) {
  return createPortal(
    <>
      <div className="ed-ssc" onClick={onClose} />
      <div className="ed-ssh" role="dialog" aria-label={selection.block ? "Ask about the block" : "Ask about the selection"}>
        <div className="grab" />
        <AskList session={session} selection={selection} onClose={onClose} onAsked={onAsked} />
      </div>
    </>,
    root,
  );
}

/**
 * Asking about selected words or code on a touch screen (board 9, M47): one "✦ Ask about this" chip under the selection,
 * which opens a sheet with the context, a box to say what to change and 48px rows for each action. The long bar of the
 * desktop tooltip would run off a 390px screen and sit under the system's own menu.
 */
export function TouchAsk({
  session,
  column,
  selection,
  sheetOpen,
  onSheet,
}: {
  session: EditorSession;
  column: HTMLElement | null;
  selection: AskTarget;
  sheetOpen: boolean;
  onSheet: (open: boolean) => void;
}) {
  const { editor } = session;
  const [place, setPlace] = useState<{ top: number } | null>(null);
  const { to } = selection;

  useLayoutEffect(() => {
    if (!editor || !column) return setPlace(null);
    const end = editor.view.coordsAtPos(to);
    setPlace({ top: end.bottom - column.getBoundingClientRect().top + CHIP_GAP });
  }, [editor, column, to]);

  if (!editor) return null;
  const root = column?.closest<HTMLElement>(".ed-ws") ?? null;
  // The page keeps the selection while a control is pressed; focus leaving the text would clear it on a phone.
  const keepSelection = (event: React.PointerEvent) => event.preventDefault();

  return (
    <>
      {!sheetOpen && place && (
        <button type="button" className="ed-ask" style={{ top: place.top, left: CHIP_INSET }} onPointerDown={keepSelection} onClick={() => onSheet(true)}>
          ✦ Ask about this
        </button>
      )}
      {sheetOpen && root && <AskSheet session={session} selection={selection} root={root} onClose={() => onSheet(false)} />}
    </>
  );
}
