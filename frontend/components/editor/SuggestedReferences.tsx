"use client";

import { useState, type CSSProperties } from "react";
import { adminSuggestReferences } from "../../lib/admin/client";
import { draftFromSuggestion, newSuggestions, suggestionQuery, type Suggested, type Suggestions } from "../../lib/referenceLookup";
import { canonicalAddress } from "../../lib/referenceDetect";
import { KIND_COLOR, REFERENCE_LIMITS, type ReferenceDraft } from "../../lib/references";

/**
 * "Suggest more" (board "references", "Suggest more · from the web"): related papers searched in arXiv and
 * OpenAlex from the post's title and tags. Each is a record the index returned, so its title is the
 * index's own; nothing is added until Add, and "Not relevant" hides it for this session.
 */
export function SuggestedReferences({ title, tags, rows, onAdd }: { title: string; tags: string[]; rows: ReferenceDraft[]; onAdd: (draft: ReferenceDraft) => void }) {
  const [state, setState] = useState<{ phase: "idle" } | { phase: "asking" } | { phase: "done"; suggestions: Suggestions } | { phase: "error"; message: string }>({ phase: "idle" });
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const query = suggestionQuery(title, tags);

  async function search() {
    setState({ phase: "asking" });
    try {
      setState({ phase: "done", suggestions: await adminSuggestReferences(query) });
    } catch {
      setState({ phase: "error", message: "The search did not answer. Try again in a moment." });
    }
  }

  const shown: Suggested[] = state.phase === "done" ? newSuggestions(state.suggestions.results, rows, dismissed) : [];
  const room = REFERENCE_LIMITS.count - rows.length;

  return (
    <>
      <button type="button" className="k-chip sm ed-refs-find" disabled={query.length < 3 || state.phase === "asking"} data-tip={query.length < 3 ? "Give the post a title first" : `Search for: ${query}`} onClick={() => void search()}>
        {state.phase === "asking" ? "Searching…" : "✦ Suggest more"}
      </button>
      {state.phase === "error" && <span className="k-help err">{state.message}</span>}
      {state.phase === "done" && (
        <div className="ed-found-list" role="group" aria-label="Related references">
          <div className="ed-found-hd">Related references · {shown.length}</div>
          <span className="k-help">
            Searched {state.suggestions.searched.filter((name) => !state.suggestions.failed.includes(name)).join(" and ") || "nothing"} for “{query}”.
            {state.suggestions.failed.length > 0 && ` ${state.suggestions.failed.join(" and ")} did not answer.`}
          </span>
          {shown.length === 0 && state.suggestions.failed.length < state.suggestions.searched.length && <span className="k-help">Nothing new that fits. Try a more specific title.</span>}
          {shown.map((suggestion) => (
            <div key={suggestion.url} className="ed-found ed-sug">
              <span className="k-pill c" style={{ "--c": KIND_COLOR.paper } as CSSProperties}>
                Paper
              </span>
              <span>
                <b>{suggestion.title}</b>
                <small>
                  {[suggestion.author, suggestion.year, suggestion.source].filter(Boolean).join(" · ")}
                </small>
              </span>
              <span className="ed-found-acts">
                <button type="button" className="k-chip sm" disabled={room <= 0} onClick={() => onAdd(draftFromSuggestion(suggestion))}>
                  Add
                </button>
                <button type="button" className="k-chip sm" onClick={() => setDismissed((current) => new Set(current).add(canonicalAddress(suggestion.url)))}>
                  Not relevant
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
