"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOptimisticAction } from "../../../hooks/useOptimisticAction";
import { listStaged } from "../../../lib/agent/staged";
import { listInbox, rowsOf, sourceWords, type InboxRow, type Waiting } from "../../../lib/agent/inbox";
import { readWords } from "../../../lib/agent/basedOn";
import { HeaderPlace } from "../../header/HeaderPlace";
import { ago } from "../../../lib/agent/time";
import { openAssistant } from "../../../lib/agent/dock";
import { answerWaiting, onAnswered, useJobs } from "../../../lib/agent/jobsStore";
import { deckCardOf } from "../../ai/deckCard";
import ReviewDeck from "../../ai/ReviewDeck";
import BasedOn from "./BasedOn";
import AnswerAll from "./AnswerAll";
import { ReadTogether } from "./WaitingCards";
import { groupByPost } from "../../../lib/agent/finished/read";
import Changes from "./Changes";
import PullToRefresh from "../../ui/PullToRefresh";
import RefreshButton from "../../ui/RefreshButton";
import RefusedNote from "../../ui/RefusedNote";
import { useChangedMark, useSiteChanges } from "../../../hooks/useSiteChanges";
import { useDiagramGate } from "./useDiagramGate";
import { failureWords } from "../../../lib/failureWords";

/**
 * Changes the assistant has asked you to allow, across every conversation (docs/AGENT-PLAN.md §21, board "Inbox"). Nothing
 * here is applied until you accept it; Accept and Discard answer the same card the chat shows.
 */
export default function Inbox() {
  const changed = useChangedMark();
  const router = useRouter();
  const [items, setItems] = useState<Waiting[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [deckOn, setDeckOn] = useState(false);
  /** The runs whose changes were accepted on this page, so what they changed is listed here with Undo. */
  const [accepted, setAccepted] = useState<string[]>([]);
  const { jobs } = useJobs();
  const rows = useMemo<InboxRow[]>(() => rowsOf(items ?? []), [items]);
  const diagramGate = useDiagramGate(rows);
  // A change that can no longer be made, or whose diagram cannot be read, is shown but not offered; neither goes into the one-by-one deck.
  const current = rows.filter((row) => !row.out_of_date && !diagramGate(row).blocked);
  // An edit to a live post opens the editor when it is accepted, so each of those is pressed for itself.
  const together = useMemo(
    () => rows.filter((row) => !row.out_of_date && !row.stages).map((row) => ({ id: row.call, tool: row.tool, args: row.args, row })),
    [rows],
  );

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      setItems(await listInbox(signal));
      setFailed(null);
    } catch (error) {
      if (!signal?.aborted) setFailed(failureWords(error, "The inbox couldn’t be loaded. Try again in a moment."));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  useSiteChanges(["proposals"], () => load());

  // Accept and Discard answer at once: the row leaves, and comes back in its place with "Couldn't save" if the server refuses (M358).
  const decision = useOptimisticAction<{ row: Waiting; approve: boolean; index: number }>({
    keyOf: ({ row }) => row.call,
    apply: ({ row }) => setItems((current) => current && current.filter((item) => item.call !== row.call)),
    send: ({ row, approve }) => answerWaiting(row, approve),
    rollback: ({ row, index }) =>
      setItems((current) => {
        if (!current || current.some((item) => item.call === row.call)) return current;
        const restored = [...current];
        restored.splice(Math.min(index, restored.length), 0, row);
        return restored;
      }),
    reasonOf: (error) => failureWords(error, null),
  });
  // An answer from this list or from a post read finished over it: the run carries on, so it gets a moment to record the
  // answer before the list is read again, and what was changed is listed with its Undo.
  const known = useRef<Waiting[]>([]);
  useEffect(() => {
    if (items) known.current = [...known.current.filter((old) => !items.some((item) => item.call === old.call)), ...items];
  }, [items]);
  useEffect(
    () =>
      onAnswered(({ run, call, approve }) => {
        window.setTimeout(() => void load(), 600);
        const row = known.current.find((item) => item.run === run && item.call === call);
        if (approve && row && !row.stages) setAccepted((runs) => (runs.includes(run) ? runs : [...runs, run]));
      }),
    [load],
  );
  // On a live post "Stage in editor" is Accept: the assistant saves nothing, it leaves the edit for the editor, so the editor is
  // opened once the edit is there (the run records the answer a moment after it is sent).
  const stage = async (row: InboxRow) => {
    const slug = typeof row.args.slug === "string" ? row.args.slug : "";
    // Refused: the row is back with the reason, so stay here where it can be read.
    if (!(await answer(row, true))) return;
    for (let tried = 0; tried < 12 && slug; tried += 1) {
      const waiting = await listStaged(slug).catch(() => []);
      if (waiting.length > 0) break;
      await new Promise((resolve) => window.setTimeout(resolve, 400));
    }
    if (slug) router.push(`/admin/edit/${encodeURIComponent(slug)}`);
  };
  const answer = (row: InboxRow, approve: boolean) => decision.run({ row, approve, index: items?.findIndex((item) => item.call === row.call) ?? 0 });

  const threadOf = (call: string) => jobs.needs_you.find((job) => job.call === call)?.thread ?? null;
  const cards = current.map((row) => deckCardOf(row, { ask: (thread) => openAssistant({ thread }), thread: threadOf(row.call) }));

  return (
    <PullToRefresh onRefresh={() => load()}>
      <div className="ag-page ag-inbox">
        <HeaderPlace here="Assistant" />
        <div className="ly-head">
          <div className="ly-ttl">
            <div className="ly-crumb">
              <Link href="/admin/assistant">Assistant</Link>
              <i>/</i>
              <span>Inbox</span>
            </div>
            <h1 className="ly-h1">Inbox</h1>
            <p className="ly-sub">Suggestions waiting for you, across all your conversations. Nothing here is applied until you accept it. <Link href="/admin/assistant/changes">See what it already changed</Link></p>
          </div>
          <RefreshButton onRefresh={() => load()} />
        </div>
        {failed && (
          <p className="err" role="alert">
            {failed}
          </p>
        )}
        {current.length > 1 && (
          <div className="ag-rd-switch">
            <button type="button" className="k-btn xs" aria-pressed={deckOn} onClick={() => setDeckOn(!deckOn)}>
              {deckOn ? "Show as a list" : `Review one by one · ${current.length}`}
            </button>
          </div>
        )}
        {deckOn && current.length > 1 && (
          <ReviewDeck
            cards={cards}
            onVerdict={(call, verdict) => {
              const row = rows.find((candidate) => candidate.call === call);
              return row ? answer(row, verdict === "apply") : false;
            }}
          />
        )}
        {deckOn &&
          decision.refusals.map(([call, refusal]) => (
            <RefusedNote key={call} reason={refusal.reason} onRetry={() => void decision.retry(call)} />
          ))}
        {!deckOn && groupByPost(rows.filter((row) => !row.out_of_date)).posts.map((post) => <ReadTogether key={post.slug} slug={post.slug} asked={post.calls} />)}
        {/* One that is refused keeps its place with the reason, and the rest still go. */}
        {!deckOn && <AnswerAll calls={together} onAnswer={async (call, approve) => (await answer(call.row, approve), true)} />}
        {accepted.length > 0 && <Changes runs={accepted} live />}
        <ul className="list" aria-label="Suggestions" hidden={deckOn && current.length > 1}>
          {items === null && !failed && <li className="none">Loading…</li>}
          {items?.length === 0 && <li className="none">Nothing is waiting for you. When the assistant suggests a change, it shows here until you answer it.</li>}
          {rows.map((row) => (
            <li key={row.call} {...changed(row.proposal ? String(row.args.slug) : null)} className={[open === row.call ? "on" : "", row.out_of_date ? "stale" : ""].filter(Boolean).join(" ")}>
              <span className="tp">{row.kind}</span>
              <span className="what">
                <b>{row.words.title}</b>
                {row.subject && <small>{row.subject}</small>}
                <small>
                  {row.routine ? `from the routine “${row.routine}” · ` : ""}
                  {row.proposal && sourceWords(row.proposal.source, row.tool) ? `${sourceWords(row.proposal.source, row.tool)} · ` : ""}asked {ago(row.asked_at)}
                  {row.based_on && (
                    <>
                      {" · "}
                      {row.based_on.length > 0 ? <em>{readWords(row.based_on)}</em> : "from your own words"}
                    </>
                  )}
                </small>
                {row.out_of_date && <small className="old">Out of date · {row.out_of_date}</small>}
                {!row.out_of_date && diagramGate(row).finding && <small className="old">{diagramGate(row).finding?.detail}</small>}
                {open === row.call && row.words.detail && <pre>{row.words.detail}</pre>}
                {open === row.call && <BasedOn askers={[row]} />}
                {decision.refusalOf(row.call) && <RefusedNote reason={decision.refusalOf(row.call)?.reason} onRetry={() => void decision.retry(row.call)} />}
              </span>
              <span className="acts">
                {!row.out_of_date && (
                  <button type="button" className="k-btn xs go" disabled={diagramGate(row).blocked} onClick={() => void (row.stages ? stage(row) : answer(row, true))}>
                    {row.stages ? "Stage in editor" : "Accept"}
                  </button>
                )}
                {!row.out_of_date && (
                  <button type="button" className="k-btn xs" aria-expanded={open === row.call} onClick={() => setOpen(open === row.call ? null : row.call)}>
                    Review
                  </button>
                )}
                <button type="button" className="k-btn xs" onClick={() => void answer(row, false)}>
                  Discard
                </button>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </PullToRefresh>
  );
}
