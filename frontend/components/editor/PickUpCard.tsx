"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { adminRevision, adminRevisions } from "../../lib/admin/client";
import { listInbox } from "../../lib/agent/inbox";
import { listStaged } from "../../lib/agent/staged";
import { daysAway, lastEdited, pickUp, placeWords, waitingFor, type PickUp, type Place } from "../../lib/editor/pickUp";
import { fetchRecipeChanges, NO_CHANGES, withChanges } from "../../lib/editor/startPost/recipeChanges";
import { doneMeter } from "../../lib/editor/startPost/recipes";
import type { EditorSession } from "./useEditorSession";

/** How far back the revisions are read for one that differs; autosaves that changed only the details are skipped over. */
const REVISIONS_READ = 6;

/** Where the last edit was: the current text against the newest saved version that differs from it. */
async function lastPlace(slug: string, markdown: string): Promise<Place | null> {
  for (const item of (await adminRevisions(slug)).slice(0, REVISIONS_READ)) {
    const revision = await adminRevision(slug, item.id);
    const place = lastEdited(revision.body_markdown, markdown);
    if (place) return place;
  }
  return null;
}

/**
 * Pick up where I left off (board A4, N9): shown on a draft that was last edited a day or more ago. It gathers what is already
 * stored (the section last edited, notes to self, what the kind of post still needs, proposals waiting), so it runs with the
 * assistant off. A part that cannot be read is left out rather than holding the rest back.
 */
export function PickUpCard({ session }: { session: EditorSession }) {
  const { editor, initial, tab } = session;
  const dismissKey = `pickup-seen:${tab}:${initial.updated_at ?? ""}`;
  const [hidden, setHidden] = useState(false);
  const [brief, setBrief] = useState<PickUp | null>(null);
  const made = useRef(false);

  // The brief is made once, when the draft has opened; typing does not rewrite it under the writer.
  useEffect(() => {
    const updatedAt = initial.updated_at;
    if (made.current || !editor || !initial.slug || !updatedAt || daysAway(updatedAt, Date.now()) < 1) return;
    made.current = true;
    try {
      if (sessionStorage.getItem(dismissKey) !== null) return;
    } catch {
      // Storage blocked: the card shows.
    }
    const markdown = session.markdown();
    void Promise.all([
      lastPlace(initial.slug, initial.body_markdown).catch(() => null),
      listInbox().catch(() => []),
      listStaged(initial.slug).catch(() => []),
      fetchRecipeChanges().catch(() => NO_CHANGES),
    ]).then(([where, inbox, staged, changes]) => {
      const recipe = withChanges(changes).find((candidate) => candidate.id === session.fields.postKind);
      const missing = recipe ? doneMeter(recipe, markdown, null).filter((result) => result.state === "missing" || result.state === "partial").map((result) => result.need.label) : [];
      setBrief(pickUp({ updatedAt, now: Date.now(), markdown, where, missing, waiting: waitingFor(initial.slug, inbox, staged.length) }));
    });
  }, [editor, initial.slug, initial.updated_at, initial.body_markdown, dismissKey, session]);

  if (hidden || !brief || !editor) return null;
  const dismiss = () => {
    setHidden(true);
    try {
      sessionStorage.setItem(dismissKey, "1");
    } catch {
      // Storage blocked: it returns on reload.
    }
  };
  const goTo = (section: number) => {
    let seen = 0;
    let at: number | null = null;
    editor.state.doc.descendants((node, pos) => {
      if (at === null && node.type.name === "heading" && (node.attrs.level === 2 || node.attrs.level === 3)) {
        seen += 1;
        if (seen === section) at = pos;
      }
      return at === null;
    });
    if (at !== null) editor.chain().focus().setTextSelection(at + 1).scrollIntoView().run();
    dismiss();
  };
  const where = brief.where;
  return (
    <div className="ab-card a ab-pickup" role="group" aria-label="Pick up where you left off" data-tile="pick-up">
      <div className="ab-row">
        <span className="ab-k a">Welcome back · last edited {brief.ago}</span>
        <span className="ab-m r">no AI, no cost</span>
      </div>
      <div style={{ display: "grid", gap: 8, fontSize: 13, color: "var(--mut)" }}>
        {where && (
          <div className="ab-row">
            <span className="ab-chip">You were in</span>
            <span style={{ color: "var(--fg)" }}>{placeWords(where)}</span>
          </div>
        )}
        {brief.noteCount > 0 && (
          <div className="ab-row">
            <span className="ab-chip w">{brief.noteCount === 1 ? "1 note to self" : `${brief.noteCount} notes to self`}</span>
            <span>{brief.notes.map((note) => `"${note}"`).join(", ")}</span>
          </div>
        )}
        {brief.missing.length > 0 && (
          <div className="ab-row">
            <span className="ab-chip">{brief.missing.length === 1 ? "1 thing the recipe still needs" : `${brief.missing.length} things the recipe still needs`}</span>
            <span>{brief.missing.map((label) => (label.startsWith('"') ? label : `"${label}"`)).join(", ")}</span>
          </div>
        )}
        {brief.waiting.count > 0 && (
          <div className="ab-row">
            <span className="ab-chip v">{brief.waiting.count === 1 ? "1 proposal waiting" : `${brief.waiting.count} proposals waiting`}</span>
            <span>{brief.waiting.words}</span>
          </div>
        )}
      </div>
      <div className="ab-btns">
        {where && where.section > 0 && (
          <button type="button" className="ab-btn pri sm" onClick={() => goTo(where.section)}>
            Go to §{where.section}
          </button>
        )}
        {brief.waiting.inInbox > 0 && (
          <Link className="ab-btn ghost sm" href="/admin/assistant/inbox">
            Review proposals
          </Link>
        )}
        <button type="button" className="ab-btn ghost sm" onClick={dismiss}>
          Dismiss
        </button>
      </div>
    </div>
  );
}
