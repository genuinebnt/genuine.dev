"use client";

import { useState, type CSSProperties } from "react";
import type { Editor } from "@tiptap/react";
import { adminSuggestReferences, failureReason } from "../../lib/admin/client";
import { draftBlockTexts, draftParagraphs, tieFromQuote } from "../../lib/editor/referenceTies";
import { draftFromSuggestion, newSuggestions, searchSummary, suggestionQuery, type Suggested, type Suggestions } from "../../lib/referenceLookup";
import { canonicalAddress } from "../../lib/referenceDetect";
import { KIND_COLOR, KIND_LABEL, REFERENCE_LIMITS, referenceHost, type ReferenceDraft } from "../../lib/references";
import { useStoredList } from "./useStoredList";
import ErrorNote from "../ui/ErrorNote";

/**
 * "Suggest more" (board "references" and "references · states"): related papers, RFCs, documentation and talks searched in public indexes (and in the owner's web-search provider when one is set up),
 * each page opened and its title checked, with the model's line on the passage of the post it supports. A search
 * takes one from the day's budget. Nothing is added until Add; "Not relevant" is remembered for this post.
 */
export function SuggestedReferences({
  title,
  tags,
  rows,
  editor,
  storageKey,
  onAdd,
}: {
  title: string;
  tags: string[];
  rows: ReferenceDraft[];
  editor: Editor;
  /** What remembers "Not relevant" for this post in this browser. */
  storageKey: string;
  onAdd: (draft: ReferenceDraft) => void;
}) {
  const [state, setState] = useState<{ phase: "idle" } | { phase: "asking" } | { phase: "done"; suggestions: Suggestions } | { phase: "error"; message: string }>({ phase: "idle" });
  const [remembered, changeRemembered] = useStoredList(`folio.references.not-relevant.${storageKey}`);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [showHidden, setShowHidden] = useState(false);
  const query = suggestionQuery(title, tags);

  async function search() {
    setState({ phase: "asking" });
    setSkipped(new Set());
    try {
      const suggestions = await adminSuggestReferences(query, draftParagraphs(editor.state.doc), [...rows.map((row) => row.url), ...remembered]);
      setState({ phase: "done", suggestions });
    } catch (error) {
      setState({ phase: "error", message: failureReason(error, "The search did not answer. Try again in a moment.") });
    }
  }

  const results = state.phase === "done" ? state.suggestions.results : [];
  const hiddenAddresses = new Set(showHidden ? [] : remembered);
  const shown: Suggested[] = newSuggestions(results, rows, new Set([...hiddenAddresses, ...skipped]));
  const hiddenCount = newSuggestions(results, rows, skipped).length - newSuggestions(results, rows, new Set([...remembered, ...skipped])).length;
  const room = REFERENCE_LIMITS.count - rows.length;

  const tieFor = (suggestion: Suggested) =>
    suggestion.quote && suggestion.paragraph ? tieFromQuote(draftBlockTexts(editor.state.doc), suggestion.paragraph, suggestion.quote) : null;

  return (
    <>
      <button type="button" className="k-btn xs" disabled={query.length < 3 || state.phase === "asking"} data-tip={query.length < 3 ? "Give the post a title first" : `Search for: ${query}`} onClick={() => void search()}>
        {state.phase === "asking" ? "Searching…" : "✦ Suggest more"}
      </button>
      {state.phase === "asking" && <span className="k-help">Searching papers, RFCs, documentation and talks, then opening each page to check its title…</span>}
      {state.phase === "error" && <ErrorNote>{state.message}</ErrorNote>}
      {state.phase === "done" && (
        <div className="ed-found-list" role="group" aria-label="Related references">
          <div className="ed-found-hd">Related references · {shown.length}</div>
          <span className="k-help">{searchSummary(state.suggestions)}</span>
          {state.suggestions.model_note && <span className="k-help">{state.suggestions.model_note}</span>}
          {shown.length === 0 && state.suggestions.failed.length < state.suggestions.searched.length && hiddenCount === 0 && <span className="k-help">Nothing new that fits. Try a more specific title or add a tag.</span>}
          {shown.map((suggestion) => {
            const paywalled = suggestion.verification === "paywalled";
            const cite = tieFor(suggestion);
            return (
              <div key={suggestion.url} className={`ed-found ed-sug${paywalled ? " dim" : ""}`}>
                <span className="k-pill c" style={{ "--c": KIND_COLOR[suggestion.kind] } as CSSProperties}>
                  {KIND_LABEL[suggestion.kind]}
                </span>
                <span>
                  <b>{suggestion.title}</b>
                  <small>
                    {[referenceHost(suggestion.url), suggestion.author, suggestion.year].filter(Boolean).join(" · ")}
                    {paywalled && (
                      <>
                        {" · "}
                        <b>paywalled</b>
                      </>
                    )}
                  </small>
                </span>
                {paywalled && <p className="ed-sug-why">The page needs a subscription, so its title could not be checked.</p>}
                {suggestion.summary && !suggestion.why && <p className="ed-sug-why">{suggestion.summary}</p>}
                {suggestion.why && (
                  <p className="ed-sug-why">
                    {suggestion.quote && suggestion.paragraph ? (
                      <>
                        Supports <i>“{suggestion.quote}”</i> (¶ {suggestion.paragraph}): {suggestion.why}
                      </>
                    ) : (
                      <>
                        {suggestion.paragraph ? `¶ ${suggestion.paragraph}: ` : ""}
                        {suggestion.why}
                      </>
                    )}
                  </p>
                )}
                <span className="ed-found-acts">
                  <button type="button" className="k-chip sm" style={{ "--c": "var(--vio)" } as CSSProperties} disabled={room <= 0} onClick={() => onAdd(draftFromSuggestion(suggestion))}>
                    {paywalled ? "Add anyway" : "Add"}
                  </button>
                  {cite && suggestion.paragraph && (
                    <button type="button" className="k-chip sm" disabled={room <= 0} onClick={() => onAdd(draftFromSuggestion(suggestion, cite))}>
                      Add and tie to ¶ {suggestion.paragraph}
                    </button>
                  )}
                  {paywalled ? (
                    <button type="button" className="k-chip sm" onClick={() => setSkipped((current) => new Set(current).add(canonicalAddress(suggestion.url)))}>
                      Skip
                    </button>
                  ) : (
                    <button type="button" className="k-chip sm" onClick={() => changeRemembered((current) => [...current, canonicalAddress(suggestion.url)])}>
                      Not relevant
                    </button>
                  )}
                </span>
              </div>
            );
          })}
          {hiddenCount > 0 && !showHidden && (
            <span className="k-help">
              <button type="button" className="k-chip sm" onClick={() => setShowHidden(true)}>
                Show {hiddenCount} hidden
              </button>{" "}
              “Not relevant” is remembered for this post.
            </span>
          )}
          {showHidden && remembered.length > 0 && (
            <button type="button" className="k-chip sm" onClick={() => (changeRemembered(() => []), setShowHidden(false))}>
              Forget what I hid
            </button>
          )}
        </div>
      )}
    </>
  );
}
