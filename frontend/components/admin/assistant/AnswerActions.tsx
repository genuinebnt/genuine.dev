"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState } from "react";
import { exportRun, traceDirective } from "../../../lib/agent/client";
import { addMemory } from "../../../lib/agent/memory";
import { Checkbox } from "../../ui/Checkbox";
import { useAssistantThread } from "./AssistantProvider";
import type { Turn } from "./useAssistant";

type BotTurn = Extract<Turn, { role: "bot" }>;

/**
 * What the owner can do with a finished answer (board 30), the same in the Assistant page and the floating pane: Copy it, ask again,
 * edit the question and resend, pin the conversation, or say "This was wrong". The last two answers a question about the thread, not
 * about one message, so Regenerate and Edit show on the last answer only.
 */
export default function AnswerActions({ turn, last, busy, onRegenerate, onEdit }: { turn: BotTurn; last: boolean; busy: boolean; onRegenerate: () => void; onEdit?: () => void }) {
  const { thread, togglePin, markWrong } = useAssistantThread();
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [remember, setRemember] = useState(false);
  const [failed, setFailed] = useState(false);
  const [exported, setExported] = useState<string | null>(null);
  const [exportFailed, setExportFailed] = useState(false);
  const [lineCopied, setLineCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const field = useRef<HTMLInputElement>(null);
  const flagged = turn.view.flag !== undefined;

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (asking) field.current?.focus();
  }, [asking]);

  const copy = () => {
    void navigator.clipboard.writeText(turn.view.text).then(() => {
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    });
  };

  const exportForPost = async () => {
    if (!turn.view.runId) return;
    setExportFailed(false);
    try {
      const { hash } = await exportRun(turn.view.runId);
      setExported(traceDirective(hash, turn.prompt));
    } catch {
      setExportFailed(true);
    }
  };

  const copyLine = () => {
    if (exported === null) return;
    void navigator.clipboard.writeText(exported).then(() => {
      setLineCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setLineCopied(false), 1600);
    });
  };

  const sendFlag = async () => {
    const said = note.trim();
    markWrong(turn.id, said);
    setAsking(false);
    setFailed(false);
    // A correction the owner asks to keep goes where every later run reads it, as their own note.
    if (said && remember) await addMemory(`Correction: ${said}`, false).catch(() => setFailed(true));
    setNote("");
    setRemember(false);
  };

  return (
    <>
      <div className="acts">
        <button className="k-btn xs ghost" type="button" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
        {last && (
          <button className="k-btn xs ghost" type="button" disabled={busy} onClick={onRegenerate}>
            Regenerate
          </button>
        )}
        {last && onEdit && (
          <button className="k-btn xs ghost" type="button" disabled={busy} onClick={onEdit}>
            Edit and resend
          </button>
        )}
        {thread && (
          <button className="k-btn xs ghost" type="button" aria-pressed={thread.pinned} onClick={togglePin}>
            {thread.pinned ? "Pinned" : "Pin"}
          </button>
        )}
        {flagged ? (
          <button className="k-btn xs ghost on" type="button" aria-pressed="true" data-tip="Take the mark back" onClick={() => markWrong(turn.id, null)}>
            Marked wrong
          </button>
        ) : (
          <button className="k-btn xs ghost" type="button" aria-expanded={asking} onClick={() => setAsking(!asking)}>
            This was wrong
          </button>
        )}
        {turn.view.runId && (
          <button className="k-btn xs ghost" type="button" aria-expanded={exported !== null} data-tip="Make a copy of this run to show in a post" onClick={() => void exportForPost()}>
            Export for a post
          </button>
        )}
        {failed && <span className="ag-cnt">The note could not be kept.</span>}
        {exportFailed && <span className="ag-cnt">The run could not be exported.</span>}
      </div>
      {exported !== null && (
        <div className="exported">
          <span className="ag-cnt">Copy this into a post. The copy is named by its content, so the post can only ever show what you exported.</span>
          <pre className="exported-line">{exported}</pre>
          <button className="k-btn xs go" type="button" onClick={copyLine}>
            {lineCopied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
      {asking && (
        <form
          className="wrong"
          onSubmit={(event) => {
            event.preventDefault();
            void sendFlag();
          }}
        >
          <input {...fieldProps("text")} ref={field} aria-label="What was wrong" placeholder="What was wrong? (optional)" value={note} onChange={(event) => setNote(event.target.value)} onKeyDown={(event) => event.key === "Escape" && setAsking(false)} />
          {note.trim() && <Checkbox checked={remember} onChange={setRemember}>Remember this correction</Checkbox>}
          <button className="k-btn xs go" type="submit">
            Mark wrong
          </button>
        </form>
      )}
    </>
  );
}
