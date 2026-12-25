"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { rewriteTask } from "./talk/itemTasks";
import { useProactiveChip, type ProactiveSelection } from "./useProactiveChip";
import type { EditorSession } from "./useEditorSession";
import CloseIcon from "../ui/CloseIcon";

const GAP = 8;

/**
 * The one quiet chip under a paused selection (EditorAssist board "Proactive chip", AGENT-PLAN §64.1 S11): the likeliest
 * action as a button, "Never suggest this" and a close. Nothing is asked of the assistant until the author clicks it.
 */
export function ProactiveChip({ session, column, selection, ready }: { session: EditorSession; column: HTMLElement | null; selection: ProactiveSelection; ready: boolean }) {
  const { editor } = session;
  const { action, dismiss, never } = useProactiveChip(selection, ready);
  const chipRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);

  const { from, to } = selection;
  useLayoutEffect(() => {
    if (!action || !editor || !column) return setPlace(null);
    const chip = chipRef.current;
    if (!chip) return;
    const end = editor.view.coordsAtPos(to);
    const columnBox = column.getBoundingClientRect();
    const start = editor.view.coordsAtPos(from);
    const left = Math.min(Math.max(start.left - columnBox.left, 0), Math.max(columnBox.width - chip.offsetWidth, 0));
    setPlace({ top: end.bottom - columnBox.top + GAP, left });
  }, [action, editor, column, from, to]);

  if (!action) return null;
  const accept = () => {
    dismiss();
    session.talks.ask(rewriteTask(action), { mode: "replace", from, to });
  };
  const style = { position: "absolute", zIndex: 6, top: place?.top ?? 0, left: place?.left ?? 0, visibility: place ? "visible" : "hidden" } as CSSProperties;
  return (
    <div ref={chipRef} data-tile="editor-proactive-chip" className="ed-pchip" style={style} role="group" aria-label="Suggested action" onMouseDown={(event) => event.preventDefault()}>
      <button type="button" className="go" onClick={accept}>
        {`✦ ${action}?`}
      </button>
      <button type="button" className="x" onClick={never}>
        Never suggest this
      </button>
      <button type="button" className="x" aria-label="Dismiss" onClick={dismiss}>
        <CloseIcon size={14} />
      </button>
    </div>
  );
}
