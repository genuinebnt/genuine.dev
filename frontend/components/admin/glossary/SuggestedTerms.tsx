"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { answerProposal } from "@/lib/agent/inbox";
import { failureReason } from "@/lib/admin/client";
import { listTermSuggestions, type TermSuggestion } from "@/lib/admin/termSuggestions";
import { useSiteChanges } from "@/hooks/useSiteChanges";
import ErrorNote from "../../ui/ErrorNote";

/**
 * Terms found in published pages, waiting for a yes. Add defines the term (Undo is in What changed), Edit hands it to the
 * form above, Dismiss means it is not asked again. `refreshKey` reads the list again; `onDefined` reloads the glossary.
 */
export default function SuggestedTerms({ refreshKey, onDefined, onEdit }: { refreshKey: number; onDefined: () => Promise<unknown>; onEdit: (suggestion: TermSuggestion) => void }) {
  const [found, setFound] = useState<TermSuggestion[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const load = useCallback(() => listTermSuggestions().then(setFound), []);
  // A page read while this one is open, or a suggestion answered from the inbox, shows without a reload.
  useSiteChanges(["proposals"], load);
  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  // One after another, so two saves of the same word cannot race; the first refusal stops the rest and says why.
  const answer = async (suggestions: TermSuggestion[], approve: boolean) => {
    setBusy(true);
    setProblem("");
    try {
      for (const suggestion of suggestions) await answerProposal(suggestion.id, approve);
    } catch (error) {
      setProblem(failureReason(error, "Couldn't save that term."));
    }
    await Promise.all([load(), onDefined()]);
    setBusy(false);
  };

  if (found.length === 0 && !problem) return null;

  return (
    <section className="ly-pn gl-list gl-sugg" aria-label="Suggested terms">
      <div className="gl-sugg-head">
        <div>
          <b>✦ Suggested from your pages</b>
          <span className="k-cap"> · {found.length} waiting</span>
        </div>
        {found.length > 1 && (
          <button type="button" className="k-btn xs go" disabled={busy} onClick={() => void answer(found, true)}>
            Add all {found.length}
          </button>
        )}
      </div>
      {problem && <ErrorNote>{problem}</ErrorNote>}
      {found.map((suggestion) => (
        <div key={suggestion.id} className="gl-row">
          <div>
            <b>{suggestion.term}</b>
            {suggestion.replaces && <span className="k-cap"> · new definition</span>}
            <p>{suggestion.definition}</p>
            <p className="gl-sugg-from">
              “{suggestion.quote}” <Link href={`/admin/edit/${encodeURIComponent(suggestion.slug)}`}>{suggestion.page || suggestion.slug}</Link>
            </p>
          </div>
          <div className="gl-row-acts">
            <button type="button" className="k-btn xs" disabled={busy} onClick={() => void answer([suggestion], true)}>
              {suggestion.replaces ? "Update" : "Add"}
            </button>
            <button type="button" className="k-btn xs ghost" disabled={busy} onClick={() => onEdit(suggestion)}>
              Edit
            </button>
            <button type="button" className="k-btn xs ghost" disabled={busy} onClick={() => void answer([suggestion], false)}>
              Dismiss
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
