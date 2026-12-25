"use client";

import { usePageList } from "@/lib/actions/lists";
import { areaProps, fieldProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { adminAddTerm, adminRemoveTerm, adminUpdateTerm, failureReason } from "../../../lib/admin/client";
import { hasSession } from "../../../lib/auth";
import { fetchGlossaryOrThrow, usedInLabel, type GlossaryTerm } from "../../../lib/glossary";
import EmptyState from "../../../components/ui/EmptyState";
import EditWithAi from "../../../components/admin/editAi/EditWithAi";
import BulkEditWithAi, { BulkBar } from "../../../components/admin/editAi/BulkEditWithAi";
import { Checkbox } from "@/components/ui/Checkbox";
import { useChangedMark, useSiteChanges } from "../../../hooks/useSiteChanges";
import SuggestedTerms from "@/components/admin/glossary/SuggestedTerms";
import { answerProposal } from "@/lib/agent/inbox";
import { useAiGate } from "@/lib/ai/useAiGate";
import type { TermSuggestion } from "@/lib/admin/termSuggestions";
import ErrorNote from "../../../components/ui/ErrorNote";
import LoadError from "../../../components/admin/LoadError";
import { failureWords } from "../../../lib/failureWords";
import { RowsWaiting } from "@/components/ui/Skeleton";

type Draft = { term: string; definition: string };
const EMPTY: Draft = { term: "", definition: "" };

/** The glossary's terms: add, edit and remove. Readers see them on `/glossary` and as hovercards in posts. */
export default function AdminGlossaryPage() {
  const changed = useChangedMark();
  const confirm = useConfirm();
  const router = useRouter();
  const [terms, setTerms] = useState<GlossaryTerm[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [aiOpen, setAiOpen] = useState(false);
  // The suggestion the form was filled from: saving the form answers it.
  const [answering, setAnswering] = useState<string | null>(null);
  const [answered, setAnswered] = useState(0);
  const suggesting = useAiGate("glossary");

  const load = () =>
    fetchGlossaryOrThrow().then(
      (next) => {
        setTerms(next);
        setLoadError(null);
      },
      (error: unknown) => setLoadError(failureWords(error, "Try again in a moment.")),
    );
  useSiteChanges(["glossary"], load);

  useEffect(() => {
    if (!hasSession()) {
      router.push("/admin/login");
      return;
    }
    void load();
  }, [router]);

  const save = async () => {
    try {
      if (editing) await adminUpdateTerm(editing, draft.term, draft.definition);
      else await adminAddTerm(draft.term, draft.definition);
      if (answering) {
        await answerProposal(answering, false);
        setAnswering(null);
        setAnswered((count) => count + 1);
      }
      setDraft(EMPTY);
      setEditing(null);
      setProblem("");
      await load();
    } catch (error) {
      setProblem(failureReason(error, "Couldn't save the term."));
    }
  };

  const saveAccepted = async (saves: { id: string; changes: Record<string, string> }[]) => {
    for (const { id, changes } of saves) {
      const entry = terms?.find((term) => term.id === id);
      if (entry) await adminUpdateTerm(id, changes.term ?? entry.term, changes.definition ?? entry.definition);
    }
    await load();
  };

  const remove = async (entry: GlossaryTerm) => {
    if (!(await confirm({ title: `Delete “${entry.term}”?`, body: "Posts keep their words; the hovercard goes.", confirmLabel: "Delete", danger: true }))) return;
    try {
      await adminRemoveTerm(entry.id);
      await load();
    } catch (error) {
      setProblem(failureReason(error, "Couldn't delete the term."));
    }
  };

  const reword = (suggestion: TermSuggestion) => {
    setEditing(terms?.find((entry) => entry.term === suggestion.replaces)?.id ?? null);
    setDraft({ term: suggestion.term, definition: suggestion.definition });
    setAnswering(suggestion.id);
    document.querySelector<HTMLInputElement>(".gl-form input")?.focus();
  };

  const edit = (entry: GlossaryTerm) => {
    setAnswering(null);
    setEditing(entry.id);
    setDraft({ term: entry.term, definition: entry.definition });
  };

  usePageList(
    terms && {
      id: "glossary",
      label: "terms",
      filters: [],
      rows: terms.map((entry) => ({ id: entry.id, title: entry.term })),
      total: terms.length,
      ticks: { ticked: picked, set: setPicked },
    },
  );

  return (
    <div className="ly-page set-page">
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb">
            <Link href="/admin">Library</Link>
            <i>/</i>
            <span>Glossary</span>
          </div>
          <h1 className="ly-h1">
            Terms, <em className="rgb">defined once.</em>
          </h1>
        </div>
        <span style={{ flex: 1 }} />
        {terms && <span className="k-pill">{terms.length === 1 ? "1 term" : `${terms.length} terms`}</span>}
      </div>

      <form
        className="ly-pn gl-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <input {...fieldProps("text")} className="k-inp" value={draft.term} maxLength={60} placeholder="Term, as it appears in a post" aria-label="Term" onChange={(e) => setDraft({ ...draft, term: e.target.value })} />
        <textarea {...areaProps("text")} className="k-inp" value={draft.definition} maxLength={400} rows={2} placeholder="Its definition, in a sentence or two" aria-label="Definition" onChange={(e) => setDraft({ ...draft, definition: e.target.value })} />
        <EditWithAi kind="glossary_term" values={{ term: draft.term, definition: draft.definition }} onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))} />
        <div className="gl-form-acts">
          <button className="k-btn xs" type="submit" disabled={!draft.term.trim() || !draft.definition.trim()}>
            {editing ? "Save term" : "Add term"}
          </button>
          {(editing || answering) && (
            <button
              className="k-btn xs ghost"
              type="button"
              onClick={() => {
                setEditing(null);
                setAnswering(null);
                setDraft(EMPTY);
              }}
            >
              Cancel
            </button>
          )}
        </div>
        {problem && <ErrorNote>{problem}</ErrorNote>}
      </form>

      <SuggestedTerms refreshKey={answered} onDefined={load} onEdit={reword} />

      {terms === null ? (
        loadError ? <LoadError title="The terms could not be loaded" reason={loadError} onRetry={() => void load()} /> : <RowsWaiting of="the terms" count={5} height={56} />
      ) : terms.length === 0 ? (
        <EmptyState
          title="No terms yet"
          query="glossary"
          text={`Add a word a post leans on; it gets a hovercard wherever it first appears. ${
            suggesting.ready ? "Terms found in your published pages wait here for your yes, a page a minute." : (suggesting.reason ?? "")
          }`}
        />
      ) : (
        <section className="ly-pn gl-list">
          {picked.length > 0 && (
            <BulkBar count={picked.length}>
              <button type="button" className="k-chip sm" style={{ "--c": "var(--vio)" } as React.CSSProperties} aria-expanded={aiOpen} onClick={() => setAiOpen(!aiOpen)}>
                ✦ Edit with AI
              </button>
            </BulkBar>
          )}
          {aiOpen && picked.length > 0 && (
            <BulkEditWithAi
              kind="glossary_term"
              items={terms.filter((entry) => picked.includes(entry.id)).map((entry) => ({ id: entry.id, label: entry.term, values: { term: entry.term, definition: entry.definition } }))}
              onSave={saveAccepted}
              onClose={() => setAiOpen(false)}
            />
          )}
          {terms.map((entry) => (
            <div key={entry.id} className="gl-row" {...changed(entry.id, entry.term)}>
              <Checkbox checked={picked.includes(entry.id)} onChange={(on) => setPicked((all) => (on ? [...all, entry.id] : all.filter((id) => id !== entry.id)))}>
                <span className="k-spoken">Select {entry.term}</span>
              </Checkbox>
              <div>
                <b>{entry.term}</b>
                <span className="k-cap"> · {usedInLabel(entry.used_in)}</span>
                <p>{entry.definition}</p>
              </div>
              <div className="gl-row-acts">
                <button type="button" className="k-btn xs ghost" onClick={() => edit(entry)}>
                  Edit
                </button>
                <button type="button" className="k-btn xs ghost" onClick={() => void remove(entry)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
