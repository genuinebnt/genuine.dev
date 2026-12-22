"use client";

import { rowsOf, toggled, totalChars, totalSize } from "../../../lib/agent/given";
import { usePhone } from "../../../lib/phone";
import Sheet from "../../ui/Sheet";
import { useAssistantThread } from "./AssistantProvider";

/**
 * What the model was given with the last message (docs/redesign/Agent.dc.html, "Assistant page · chat"): each kind with its size,
 * and Remove to leave it out from the next message on. What was removed stays in the list, so it can be put back.
 */
export default function ContextDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const phone = usePhone();
  if (phone) {
    return (
      <Sheet open={open} onClose={onClose} title="Context" className="ag-ctx-sheet">
        <Rows />
      </Sheet>
    );
  }
  if (!open) return null;
  return (
    <aside className="ag-ctx" aria-label="Context">
      <b>Context</b>
      <Rows />
    </aside>
  );
}

function Rows() {
  const { turns, thread, leaveOut } = useAssistantThread();
  const last = turns.findLast((turn) => turn.role === "bot" && turn.given !== undefined);
  const given = (last?.role === "bot" && last.given) || [];
  const leftOut = thread?.leftOut ?? [];
  const rows = rowsOf(given, leftOut);
  const total = totalChars(given);
  const limit = thread?.contextLimit || 0;
  if (!thread || rows.length === 0) return <p className="ag-cnt">{thread ? "Nothing besides your message." : "Send a message, and what the model is given with it shows here."}</p>;
  return (
    <>
      <span className="ag-cnt">
        what the model was given · {totalSize(total, limit)}
        {given.some((one) => one.kind === "files") && ", plus files"}
      </span>
      {limit > 0 && (
        <div className="ag-bar" aria-hidden="true">
          <i style={{ ["--w" as string]: Math.min(1, total / limit) }} />
        </div>
      )}
      <ul>
        {rows.map((row) => (
          <li key={row.kind} data-out={row.out || undefined}>
            <span>
              <b>{row.label}</b>
              <small>{row.out ? "left out from your next message" : [row.size, row.about].filter(Boolean).join(" · ")}</small>
              {row.names.length > 0 && !row.out && (
                <details>
                  <summary>Show</summary>
                  {row.names.map((name, index) => (
                    <small key={index}>{name}</small>
                  ))}
                </details>
              )}
            </span>
            {row.removable && (
              <button className="k-btn xs ghost" type="button" aria-label={`${row.out ? "Put back" : "Remove"} ${row.label}`} onClick={() => leaveOut(toggled(leftOut, row.kind))}>
                {row.out ? "Put back" : "Remove"}
              </button>
            )}
          </li>
        ))}
      </ul>
      <span className="ag-cnt">Older turns are summarised when this fills.</span>
    </>
  );
}
