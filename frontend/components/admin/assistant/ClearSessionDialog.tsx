"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLayer } from "../../../hooks/useLayer";
import { AgentRefused } from "../../../lib/agent/client";
import { CLEAR_FIRST, clearRows, clearThread, holdsLine, patchThread, threadHolds, type ClearParts, type ThreadHolds } from "../../../lib/agent/threads";
import { showToast } from "../../../lib/toast";
import { Checkbox } from "../../ui/Checkbox";
import { Scrim } from "../../ui/Scrim";
import { useFocusTrap } from "../../ui/useFocusTrap";
import { useAssistantThread } from "./AssistantProvider";
import ErrorNote from "../../ui/ErrorNote";

const why = (error: unknown, otherwise: string) => (error instanceof AgentRefused ? error.message : otherwise);

/**
 * Clears a conversation part by part (board: Agent, "Clear a session"): the messages, the summary it kept, the traces of its runs
 * and what was learned in it, each ticked on its own. Nothing is lost at once: Undo puts it all back, for 30 days.
 */
export default function ClearSessionDialog({ thread, onExport, onClose }: { thread: { id: string; title: string }; onExport: () => void; onClose: () => void }) {
  const { changed, openThread } = useAssistantThread();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [holds, setHolds] = useState<ThreadHolds | null>(null);
  const [parts, setParts] = useState<ClearParts>(CLEAR_FIRST);
  const [clearing, setClearing] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  useFocusTrap(dialogRef);
  useLayer(true, onClose);

  useEffect(() => cancelRef.current?.focus(), []);
  useEffect(() => {
    let gone = false;
    threadHolds(thread.id)
      .then((found) => !gone && setHolds(found))
      .catch((error: unknown) => !gone && setRefused(why(error, "What this conversation holds couldn’t be read. Try again in a moment.")));
    return () => {
      gone = true;
    };
  }, [thread.id]);

  const undo = async () => {
    try {
      await patchThread(thread.id, { deleted: false });
      changed(thread.id, undefined, false);
      if (parts.messages) await openThread(thread.id);
    } catch {
      showToast({ tone: "error", text: "Couldn’t put it back", detail: "It waits in History, under Deleted, for 30 days." });
    }
  };

  const clear = async () => {
    setClearing(true);
    setRefused(null);
    try {
      await clearThread(thread.id, parts);
      changed(thread.id, undefined, parts.messages);
      showToast({ text: "Cleared", detail: parts.messages ? "Restore it from Deleted within 30 days." : "Memories stay in the Trash for 30 days.", action: { label: "Undo", run: () => void undo() } });
      onClose();
    } catch (error) {
      setRefused(why(error, "Nothing was cleared. Try again in a moment."));
      setClearing(false);
    }
  };

  const any = Object.values(parts).some(Boolean);
  return createPortal(
    <Scrim ref={leaveMotion} onClose={() => !clearing && onClose()}>
      <div
        ref={dialogRef}
        className="ed-dialog narrow"
        role="dialog"
        aria-modal="true"
        aria-labelledby="clear-session-title"
        onKeyDown={(event) => {
          if (event.key !== "Escape" || clearing) return;
          // Not for the chat behind it, where Escape stops a run or closes the pane.
          event.stopPropagation();
          onClose();
        }}
      >
        <div className="mh">
          <b id="clear-session-title">Clear a session</b>
        </div>
        <div className="mb ag-clear">
          <p className="k-help">
            “{thread.title}”{holds && ` · ${holdsLine(holds)}`}
          </p>
          {holds &&
            clearRows(holds).map((row) => (
              <Checkbox key={row.part} checked={parts[row.part]} disabled={clearing} onChange={(on) => setParts((now) => ({ ...now, [row.part]: on }))}>
                <span>
                  <b>{row.title}</b>
                  <small>{row.detail}</small>
                </span>
              </Checkbox>
            ))}
          {refused && (
            <ErrorNote>
              {refused}
            </ErrorNote>
          )}
          <p className="k-help">
            {parts.messages
              ? "Restore the conversation from Deleted within 30 days and all of it comes back. After that it is deleted for good."
              : "Undo puts it back right after. Memories stay in the Trash for 30 days."}
          </p>
        </div>
        <div className="mf">
          <button type="button" className="k-btn sm ghost" style={{ marginInlineEnd: "auto" }} onClick={onExport}>
            Export first
          </button>
          <button ref={cancelRef} type="button" className="k-btn sm ghost" onClick={onClose} disabled={clearing}>
            Cancel
          </button>
          <button type="button" className="k-btn sm go" onClick={() => void clear()} disabled={!holds || !any || clearing}>
            {clearing ? "Clearing…" : "Clear selected"}
          </button>
        </div>
      </div>
    </Scrim>,
    document.body,
  );
}
