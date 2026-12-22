"use client";

import { useState, type CSSProperties } from "react";
import { adminLookupReferences } from "../../lib/admin/client";
import { detectReferences, type DetectedReference } from "../../lib/referenceDetect";
import { draftFromFound, foundName, inBatches, lookupItemFor, resolvesToListed, statusLabel, type LookupAnswer } from "../../lib/referenceLookup";
import { KIND_COLOR, KIND_LABEL, REFERENCE_LIMITS, type ReferenceDraft } from "../../lib/references";

interface Found {
  key: string;
  reference: DetectedReference;
  /** The block (¶) of the draft it was found in, when the editor can say. */
  paragraph: number | null;
  /** `"asking"` while the server is being asked; the answer once it has been. */
  answer?: LookupAnswer | "asking";
}

/**
 * "Find in draft" (board "references"): what the draft already cites, each with how it will be checked,
 * and nothing added until Add. Asking about a paper, package or bare address happens as soon as the list
 * shows, so the status reads "found" before the author decides. `button` goes in the fold's header and
 * `list` in its body.
 */
export function useFoundReferences({
  markdown,
  rows,
  paragraphAt,
  onAdd,
}: {
  markdown: () => string;
  rows: ReferenceDraft[];
  /** The ¶ number of the block a Markdown line is in. */
  paragraphAt: (line: number) => number | null;
  onAdd: (drafts: ReferenceDraft[]) => void;
}) {
  const [found, setFound] = useState<Found[] | null>(null);
  const room = REFERENCE_LIMITS.count - rows.length;

  const patch = (keys: string[], answer: (key: string) => Found["answer"]) =>
    setFound(
      (current) =>
        current &&
        current
          .map((entry) => (keys.includes(entry.key) ? { ...entry, answer: answer(entry.key) } : entry))
          // A title or name that turns out to be a source the post lists already is not news.
          .filter((entry) => !(entry.answer && entry.answer !== "asking" && resolvesToListed(entry.answer, rows))),
    );

  async function find() {
    const detected = detectReferences(markdown(), rows);
    const entries = detected.map((reference, index) => ({ key: `found-${index}`, reference, paragraph: paragraphAt(reference.line) }));
    const items = entries.flatMap(({ key, reference }) => lookupItemFor(reference, key) ?? []);
    setFound(entries.map((entry) => (items.some((item) => item.key === entry.key) ? { ...entry, answer: "asking" as const } : entry)));
    for (const batch of inBatches(items)) {
      const keys = batch.map((item) => item.key);
      try {
        const answers = await adminLookupReferences(batch);
        patch(keys, (key) => answers.find((answer) => answer.key === key));
      } catch {
        patch(keys, (key) => ({ key, status: "unavailable", title: "", author: "", url: null, note: "", version: null }));
      }
    }
  }

  const add = (entries: Found[]) => {
    onAdd(entries.slice(0, Math.max(room, 0)).map((entry) => draftFromFound(entry.reference, entry.answer)));
    const taken = new Set(entries.slice(0, Math.max(room, 0)).map((entry) => entry.key));
    setFound((current) => (current ? current.filter((entry) => !taken.has(entry.key)) : current));
  };

  const button = (
    <button type="button" className="k-chip sm ed-refs-find" onClick={() => void find()}>
      ✦ Find in draft
    </button>
  );
  const list = (
    <>
      {found !== null && (
        <div className="ed-found-list" role="group" aria-label="Found in your draft">
          <div className="ed-found-hd">Found in your draft · {found.length}</div>
          {found.length === 0 && <span className="k-help">Nothing new: every link, DOI, arXiv number, RFC, quoted paper title and imported package in the text is already listed.</span>}
          {found.map((entry) => {
            const status = statusLabel(entry.reference, entry.answer);
            return (
              <div key={entry.key} className="ed-found">
                <span className="k-pill c" style={{ "--c": KIND_COLOR[entry.reference.kind] } as CSSProperties}>
                  {entry.reference.origin === "package" ? (entry.reference.ecosystem === "crates" ? "Crate" : "Package") : KIND_LABEL[entry.reference.kind]}
                </span>
                <span>
                  <b>{entry.answer && entry.answer !== "asking" && entry.answer.status === "found" && entry.answer.title ? entry.answer.title : foundName(entry.reference)}</b>
                  <small>
                    {entry.paragraph !== null && `¶ ${entry.paragraph} · `}
                    {entry.reference.quote}
                  </small>
                </span>
                <em className={`st ${status.tone}`}>{status.text}</em>
                <button type="button" className="k-chip sm" disabled={room <= 0 || entry.answer === "asking"} onClick={() => add([entry])}>
                  Add
                </button>
              </div>
            );
          })}
          {found.length > 0 && (
            <div className="k-ai-acts">
              <button type="button" className="go" disabled={room <= 0 || found.some((entry) => entry.answer === "asking")} onClick={() => add(found)}>
                Add the {Math.min(found.length, Math.max(room, 0))}
              </button>
              <button type="button" onClick={() => setFound(null)}>
                Dismiss all
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
  return { button, list };
}
