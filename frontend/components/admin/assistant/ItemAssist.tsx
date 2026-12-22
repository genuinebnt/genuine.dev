"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { cancelRun } from "../../../lib/agent/client";
import { editedLine } from "../../../lib/agent/edited";
import { refreshEdited, useEdited } from "../../../lib/agent/editedStore";
import { progressText, share, workOn, type ItemRef } from "../../../lib/agent/jobs";
import { refreshJobs, useJobs } from "../../../lib/agent/jobsStore";
import { labelOf, undoChange, type JournalEntry } from "../../../lib/agent/journal";
import { askAssistant } from "../../../lib/agent/ask";
import { openAssistant } from "../../../lib/agent/dock";
import { useAssistantOn } from "../../../lib/agent/available";
import AgentMark from "../../ui/AgentMark";
import AnswerSlot from "../../ai/AnswerSlot";
import { failureWords } from "../../../lib/failureWords";

/**
 * What the assistant is doing to an item, and what it did (board 28, M277 and M281), under that item's own card or row: a strip
 * while a run is working on it ("Tightening the intro · 2 of 5 · Stop"), and after a run changed it a small badge that opens
 * the change with Undo. It also holds the ✦ that asks a question about the item in place (M282). It draws nothing for an item
 * the assistant has not touched, and nothing at all when the assistant is off.
 */
export default function ItemAssist({ item, title, ask = true }: { item: ItemRef; title: string; ask?: boolean }) {
  const on = useAssistantOn();
  if (!on) return null;
  return (
    <div className="ag-ia">
      <Working item={item} />
      <Edited item={item} />
      {ask && <AskHere item={item} title={title} />}
    </div>
  );
}

function Working({ item }: { item: ItemRef }) {
  const { jobs } = useJobs();
  const job = workOn(jobs.running, item);
  const wasWorking = useRef(false);
  useEffect(() => {
    if (wasWorking.current && !job) refreshEdited();
    wasWorking.current = job !== null;
  }, [job]);
  if (!job) return null;
  const done = share(job);
  return (
    <div className="ag-ia-strip" role="status" aria-label={`The assistant is working on this: ${job.title}`}>
      <div className="top">
        <AgentMark state={job.paused ? "idle" : "thinking"} />
        <span className="t">{job.note ?? job.title}</span>
        <button type="button" className="k-btn xs" onClick={() => void cancelRun(job.run).finally(refreshJobs)}>
          Stop
        </button>
      </div>
      <div className="prog">
        {done !== null && (
          <span className="track" aria-hidden="true">
            <i style={{ "--w": done } as CSSProperties} />
          </span>
        )}
        <small>{progressText(job)}</small>
      </div>
    </div>
  );
}

function entryWords(entry: JournalEntry): { was: string; now: string } | null {
  const was = entry.before.text;
  const now = entry.after.text;
  return typeof was === "string" && typeof now === "string" ? { was, now } : null;
}

function Edited({ item }: { item: ItemRef }) {
  const edited = useEdited(item.kind, item.id);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const key = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  if (!edited) return null;
  const undo = async (entry: JournalEntry) => {
    setBusy(entry.id);
    setProblem(null);
    try {
      await undoChange(entry.id);
      refreshEdited();
    } catch (error) {
      setProblem(failureWords(error, "That couldn’t be undone. Try again in a moment."));
    }
    setBusy(null);
  };
  return (
    <div className="ag-ia-ed" ref={box}>
      <button type="button" className="ag-ia-badge" aria-expanded={open} onClick={() => setOpen(!open)}>
        ✦ {editedLine(edited)}
      </button>
      {open && (
        <div ref={leaveMotion} className="ag-ia-pop" role="dialog" aria-label="What the assistant changed">
          {edited.entries.map((entry) => {
            const words = entryWords(entry);
            return (
              <div className="e" key={entry.id}>
                {words ? (
                  <>
                    <span className="old">{words.was}</span>
                    <span className="new">{words.now}</span>
                  </>
                ) : (
                  <span className="new">{labelOf(entry)}</span>
                )}
                <button type="button" className="k-btn xs" disabled={busy !== null} onClick={() => void undo(entry)}>
                  Undo
                </button>
              </div>
            );
          })}
          {edited.changes > edited.entries.length && <span className="more">+{edited.changes - edited.entries.length} more</span>}
          {problem && <span className="err" role="alert">{problem}</span>}
        </div>
      )}
    </div>
  );
}

function AskHere({ item, title }: { item: ItemRef; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="ag-ia-ask">
      <button type="button" className="ag-ia-corner" data-tip={`Ask about “${title}”`} aria-label={`Ask the assistant about ${title}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        ✦
      </button>
      <AskAbout item={item} title={title} open={open} />
    </div>
  );
}

/** The question about one item and its answer (M282). It takes the focus when it opens, and closed it keeps what was asked and answered. */
export function AskAbout({ item, title, open = true }: { item: ItemRef; title: string; open?: boolean }) {
  const [question, setQuestion] = useState("");
  const [state, setState] = useState<{ phase: "idle" } | { phase: "waiting" } | { phase: "done"; text: string; thread: string | null } | { phase: "failed"; message: string }>({ phase: "idle" });
  const [asked, setAsked] = useState("");
  const slotId = useId();
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);
  const send = async (text = question) => {
    const next = text.trim();
    if (!next || state.phase === "waiting") return;
    setAsked(next);
    setState({ phase: "waiting" });
    const what = item.kind === "series" ? "series" : item.kind === "idea" ? "idea" : "post";
    try {
      const answer = await askAssistant(next, { thread: null, context: { text: `The owner asks about the ${what} “${title}” (${item.kind === "idea" ? "id" : "slug"}: ${item.id}). Answer about that ${what}; read it first if you need to.`, outside: false } });
      setState({ phase: "done", text: answer.text, thread: answer.thread });
    } catch (error) {
      setState({ phase: "failed", message: failureWords(error, "The assistant did not answer. Try again.") });
    }
  };
  if (!open) return null;
  return (
    <>
      <form
        className="ag-ia-q"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <input {...fieldProps("chat")} ref={field} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about this…" aria-label={`Your question about ${title}`} maxLength={600} />
        <button type="submit" disabled={!question.trim() || state.phase === "waiting"}>
          Ask
        </button>
      </form>
      {(state.phase === "waiting" || state.phase === "done") && (
        <AnswerSlot
          id={slotId}
          about={title}
          question={asked}
          answer={state.phase === "waiting" ? { phase: "waiting", label: "Answer" } : { phase: "done", label: "Answer", text: state.text }}
          links="anywhere"
          tone="vio"
          follow={(text) => void send(text)}
          stop={() => undefined}
          clear={() => setState({ phase: "idle" })}
          openWith={state.phase === "done" && state.thread ? () => openAssistant({ thread: state.thread as string }) : undefined}
        />
      )}
      {state.phase === "failed" && <p className="err" role="alert">{state.message}</p>}
    </>
  );
}
