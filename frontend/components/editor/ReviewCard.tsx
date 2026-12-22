"use client";

import type { Transaction } from "@tiptap/pm/state";
import { useEffect, useReducer, useRef, useState, type CSSProperties } from "react";
import { adminReviewSection, adminReviewSections, type ReviewFinding, type ReviewKind, type ReviewReader, type ReviewSection } from "../../lib/admin/client";
import { applyFinding, locate, ordered, runReview, sectionStart, type ReviewItem, type ReviewRun } from "../../lib/editor/review";
import { postBrief } from "../../lib/editor/postBrief";
import { acceptedBy, createRewrite } from "./extensions/aiSuggestion";
import { leftOf, ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";

const KIND_TITLE: Record<ReviewKind, string> = { directive: "Directives", code: "Code", fact: "Facts", wording: "Wording", flow: "Where this reader gets lost" };
const KIND_ORDER: ReviewKind[] = ["directive", "code", "fact", "wording", "flow"];

/** The three readers of "Read as a reader" (§63 H6): what each one is, for the card's title and its clean result. */
export const READERS: Record<ReviewReader, { chip: string; label: string; clean: string }> = {
  skimmer: { chip: "A skimmer", label: "a skimming senior engineer", clean: "Nothing stops a skimmer: the headings, the code and the first lines carry the point." },
  beginner: { chip: "A newcomer", label: "a newcomer", clean: "Nothing stops a newcomer: every term is explained before it is used." },
  scraper: { chip: "An AI reader", label: "an AI reader of the Markdown", clean: "Nothing trips a model reading the Markdown: claims stand on their own." },
};
/** The step that reads every section together. It is no heading of the draft, so its findings are looked for from the start. */
const WHOLE_POST = "The whole post, for places that disagree";
const SEVERITY: Record<ReviewFinding["severity"], { label: string; tone: string }> = {
  error: { label: "error", tone: "var(--bad)" },
  warn: { label: "not sure", tone: "var(--warn)" },
  nit: { label: "nit", tone: "var(--dim)" },
};

/**
 * Reviews the draft section by section, then as a whole for places that disagree, and lists what it finds, each as the exact words and
 * what to put there instead (board section 37). Nothing is written into the draft until Accept. With `reader` it reads as that reader
 * and reports only where they get lost.
 */
export function ReviewCard({ session, reader }: { session: EditorSession; reader?: ReviewReader }) {
  const { editor } = session;
  const [run, setRun] = useState<ReviewRun | null>(null);
  const [data, setData] = useState<{ sections: ReviewSection[]; outline: string } | null>(null);
  const [running, setRunning] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const abort = useRef<AbortController | null>(null);
  const reported = useRef(false);
  /** The card shown in the text for each finding, taken away once the finding is applied from the list. */
  const cards = useRef(new Map<number, string>());

  // Rows say "text changed" as soon as the words they name are edited away.
  useEffect(() => {
    editor?.on("update", redraw);
    return () => {
      editor?.off("update", redraw);
    };
  }, [editor]);

  // Taking a finding's card in the text is taking the finding.
  useEffect(() => {
    if (!editor) return;
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      const taken = acceptedBy(transaction);
      const id = taken === undefined ? undefined : [...cards.current].find(([, card]) => card === taken)?.[0];
      if (id !== undefined) setRun((current) => (current ? { ...current, items: current.items.map((item) => (item.id === id ? { ...item, state: "accepted" } : item)) } : current));
    };
    editor.on("transaction", onTransaction);
    return () => {
      editor.off("transaction", onTransaction);
    };
  }, [editor]);

  const ask = (outline: string) => async (section: ReviewSection) => {
    try {
      return (await adminReviewSection({ meta: postBrief(session.fields), outline, section: section.markdown, reader, across: section.across ?? false }, abort.current?.signal)).findings;
    } catch (error) {
      if (!reported.current) {
        reported.current = true;
        session.aiFailed(error);
      }
      throw error;
    }
  };

  const read = async (loaded: { sections: ReviewSection[]; outline: string }, only?: number[], start?: ReviewRun) => {
    const controller = new AbortController();
    abort.current = controller;
    setRunning(true);
    reported.current = false;
    const done = await runReview({ sections: loaded.sections, ask: ask(loaded.outline), onChange: setRun, signal: controller.signal, only, start });
    setRun(done);
    setRunning(false);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const draft = session.markdown();
        const split = await adminReviewSections(draft);
        // A reader reports how it reads; the renderer's own complaints belong to the editor's review.
        const sections = reader ? split.sections.map((section) => ({ ...section, checks: [] })) : split.sections;
        // One section at a time cannot show that two of them disagree, so the editor's review reads the whole once more for that.
        const loaded = { ...split, sections: !reader && sections.length > 1 ? [...sections, { heading: WHOLE_POST, markdown: draft, checks: [], across: true }] : sections };
        if (cancelled) return;
        setData(loaded);
        await read(loaded);
      } catch (error) {
        if (cancelled) return;
        setFailure("Couldn't split the draft.");
        setRunning(false);
        session.aiFailed(error);
      }
    })();
    return () => {
      cancelled = true;
      abort.current?.abort();
    };
    // Starts once, when the card opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (id: number, state: ReviewItem["state"]) =>
    setRun((current) => (current ? { ...current, items: current.items.map((item) => (item.id === id ? { ...item, state } : item)) } : current));

  const placeOf = (item: ReviewItem) => (editor ? locate(editor.state.doc, item.finding.quote, sectionStart(editor.state.doc, item.heading)) : null);

  const accept = (item: ReviewItem) => {
    if (!editor) return;
    editor.commands.removeRewrites([cards.current.get(item.id) ?? ""]);
    const tr = editor.state.tr;
    if (!applyFinding(tr, item, sectionStart(editor.state.doc, item.heading))) return;
    editor.view.dispatch(tr);
    update(item.id, "accepted");
  };

  const show = (item: ReviewItem) => {
    if (!editor) return;
    const match = placeOf(item);
    if (!match) return;
    const replacement = item.finding.replacement;
    if (!match.source && replacement !== null) {
      editor.chain().focus().setTextSelection({ from: match.from, to: match.to }).scrollIntoView().run();
      const card = createRewrite(editor.state.doc, {
        from: match.from,
        to: match.to,
        content: replacement ? [{ type: "text", text: replacement }] : [],
        kind: "Review",
      });
      cards.current.set(item.id, card.id);
      editor.commands.putRewrites([card]);
    } else if (match.source) {
      editor.chain().focus().setNodeSelection(match.from).scrollIntoView().run();
    } else {
      editor.chain().focus().setTextSelection({ from: match.from, to: match.to }).scrollIntoView().run();
    }
  };

  const items = run ? ordered(run.items) : [];
  const open = items.filter((item) => item.state === "open");
  const fixable = open.filter((item) => (item.finding.kind === "wording" || item.finding.kind === "directive") && item.finding.replacement !== null && placeOf(item));
  const sections = run?.sections ?? [];
  const read_ = sections.filter((s) => s.state === "done" || s.state === "failed").length;
  const reading = sections.find((s) => s.state === "reading");
  const failed = sections.flatMap((s, index) => (s.state === "failed" ? [index] : []));
  const counts = { error: 0, warn: 0, nit: 0 };
  for (const item of open) counts[item.finding.severity] += 1;

  const acceptAllFixes = () => {
    if (!editor) return;
    editor.commands.removeRewrites(fixable.flatMap((item) => cards.current.get(item.id) ?? []));
    const tr = editor.state.tr;
    const applied: number[] = [];
    for (const item of fixable) {
      if (applyFinding(tr, item, sectionStart(tr.doc, item.heading))) applied.push(item.id);
    }
    if (applied.length === 0) return;
    editor.view.dispatch(tr);
    setRun((current) => (current ? { ...current, items: current.items.map((item) => (applied.includes(item.id) ? { ...item, state: "accepted" } : item)) } : current));
  };

  const readAgain = () => data && run && void read(data, failed, run);
  const stop = () => abort.current?.abort();

  return (
    <div className="ag-cardx" role="group" aria-label={reader ? `Read as ${READERS[reader].label}` : "Review of the draft"}>
      <ResultHead
        title={`✦ ${reader ? `Read as ${READERS[reader].label}` : "Review"} · ${running ? `${Math.min(read_ + 1, sections.length || 1)} of ${sections.length || "…"} section${sections.length === 1 ? "" : "s"}` : "done"}`}
        line={failure ?? (running ? `reading ${Math.min(read_ + 1, sections.length || 1)} of ${sections.length || "…"} · ${open.length} so far` : leftOf(open.length, items.length, "fixes"))}
        finished={!running && open.length === 0}
      >
        {!running && run && (
          <span className="tp" style={{ "--c": open.length ? "var(--warn)" : "var(--grn)" } as CSSProperties}>
            {open.length ? `${open.length} finding${open.length === 1 ? "" : "s"}` : "clean"}
          </span>
        )}
        {running && session.aiModel && <span className="cap">{session.aiModel}</span>}
      </ResultHead>

      {failure && <p className="sub">{failure}</p>}
      {running && (
        <>
          <p className="sub" role="status">
            {reading ? `Reading “${reading.heading || "the opening"}”` : "Splitting the draft"} · {open.length} finding{open.length === 1 ? "" : "s"} so far
          </p>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
        </>
      )}
      {!running && run && (
        <p className="sub">
          {read_ - failed.length} of {sections.length} section{sections.length === 1 ? "" : "s"} read
          {open.length ? ` · ${counts.error} error${counts.error === 1 ? "" : "s"}, ${counts.warn} not sure, ${counts.nit} nit${counts.nit === 1 ? "" : "s"}` : `. ${reader ? READERS[reader].clean : "Nothing found: no wrong claim, no code error, every directive renders."}`}
          {failed.length ? ` · ${failed.length} section${failed.length === 1 ? "" : "s"} could not be read` : ""}
        </p>
      )}

      {items.length > 0 && (
        <div className="ag-rv">
          {KIND_ORDER.map((kind) => {
            const group = items.filter((item) => item.finding.kind === kind && item.state !== "dismissed");
            if (group.length === 0) return null;
            return (
              <div key={kind} style={{ display: "grid", gap: 8 }}>
                <div className="grp">
                  {KIND_TITLE[kind]} · {group.length}
                </div>
                {group.map((item) => (
                  <Row key={item.id} item={item} placed={placeOf(item) !== null} onAccept={() => accept(item)} onShow={() => show(item)} onDismiss={() => update(item.id, "dismissed")} />
                ))}
              </div>
            );
          })}
        </div>
      )}

      <div className="k-ai-acts">
        {running ? (
          <button type="button" onClick={stop}>
            Stop
          </button>
        ) : (
          <>
            {fixable.length > 1 && (
              <button className="go" type="button" onClick={acceptAllFixes}>
                Accept all fixes ({fixable.length})
              </button>
            )}
            {failed.length > 0 && (
              <button type="button" onClick={readAgain}>
                Read {failed.length > 1 ? `${failed.length} parts` : sections[failed[0]].heading === WHOLE_POST ? "the whole post" : `§ ${failed[0] + 1}`} again
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Row({ item, placed, onAccept, onShow, onDismiss }: { item: ReviewItem; placed: boolean; onAccept: () => void; onShow: () => void; onDismiss: () => void }) {
  const { finding } = item;
  const severity = SEVERITY[finding.severity];
  const accepted = item.state === "accepted";
  return (
    <div className={`row${accepted ? " done" : ""}`}>
      <div className="top">
        <span className="tp" style={{ "--c": accepted ? "var(--grn)" : severity.tone } as CSSProperties}>
          {accepted ? "accepted" : severity.label}
        </span>
        <span>{finding.kind}</span>
        <span className="sp" />
        <span>{item.source === "renderer" ? "renderer" : item.heading === WHOLE_POST ? "whole post" : `§ ${item.section}`}</span>
      </div>
      <div className="ch">
        <del>{finding.quote}</del>
        {finding.replacement !== null && finding.replacement !== "" && <ins>{finding.replacement}</ins>}
      </div>
      <p className="why">{finding.why}</p>
      {!accepted && !placed && <p className="why">The text changed since; this one can no longer be placed.</p>}
      <div className="acts">
        {accepted ? (
          <span className="why">⌘Z takes it back</span>
        ) : (
          <>
            {finding.replacement !== null && (
              <button className="go" type="button" disabled={!placed} onClick={onAccept}>
                Accept
              </button>
            )}
            <button type="button" disabled={!placed} onClick={onShow}>
              Show
            </button>
            <button type="button" onClick={onDismiss}>
              Dismiss
            </button>
          </>
        )}
      </div>
    </div>
  );
}
