"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { decideCall } from "../../../lib/agent/client";
import { listInbox, rowsOf, type InboxRow, type Waiting } from "../../../lib/agent/inbox";
import { HeaderPlace } from "../../header/HeaderPlace";

function ago(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} d ago`;
}

/**
 * Changes the assistant has asked you to allow, across every conversation (docs/AGENT-PLAN.md §21, board "Inbox"). Nothing
 * here is applied until you accept it; Accept and Discard answer the same card the chat shows.
 */
export default function Inbox() {
  const [items, setItems] = useState<Waiting[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ call: string; text: string } | null>(null);
  const rows = useMemo<InboxRow[]>(() => rowsOf(items ?? []), [items]);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      setItems(await listInbox(signal));
      setFailed(null);
    } catch (error) {
      if (!signal?.aborted) setFailed(error instanceof Error ? error.message : "The inbox couldn’t be loaded. Try again in a moment.");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const answer = async (row: InboxRow, approve: boolean) => {
    setBusy(row.call);
    setProblem(null);
    try {
      await decideCall(row.run, row.call, approve);
      // The run carries on; give it a moment to record the answer before the list is read again.
      await new Promise((resolve) => setTimeout(resolve, 600));
    } catch (error) {
      setProblem({ call: row.call, text: error instanceof Error ? error.message : "That couldn’t be sent. Try again in a moment." });
    }
    await load();
    setBusy(null);
  };

  return (
    <div className="ag-page ag-inbox">
      <HeaderPlace here="Assistant" />
      <div className="mh">
        <div>
          <h2>Inbox</h2>
          <p>Suggestions waiting for you, across all your conversations. Nothing here is applied until you accept it.</p>
        </div>
        <Link className="k-btn xs" href="/admin/assistant">
          ← Assistant
        </Link>
      </div>
      {failed && (
        <p className="err" role="alert">
          {failed}
        </p>
      )}
      <ul className="list" aria-label="Suggestions">
        {items === null && !failed && <li className="none">Loading…</li>}
        {items?.length === 0 && <li className="none">Nothing is waiting for you. When the assistant suggests a change, it shows here until you answer it.</li>}
        {rows.map((row) => (
          <li key={row.call} className={open === row.call ? "on" : ""}>
            <span className="tp">{row.kind}</span>
            <span className="what">
              <b>{row.words.title}</b>
              {row.subject && <small>{row.subject}</small>}
              <small>asked {ago(row.asked_at)}</small>
              {open === row.call && row.words.detail && <pre>{row.words.detail}</pre>}
              {problem?.call === row.call && <small role="alert">{problem.text}</small>}
            </span>
            <span className="acts">
              <button type="button" className="k-btn xs go" disabled={busy !== null} onClick={() => void answer(row, true)}>
                Accept
              </button>
              <button type="button" className="k-btn xs" aria-expanded={open === row.call} onClick={() => setOpen(open === row.call ? null : row.call)}>
                Review
              </button>
              <button type="button" className="k-btn xs" disabled={busy !== null} onClick={() => void answer(row, false)}>
                Discard
              </button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
