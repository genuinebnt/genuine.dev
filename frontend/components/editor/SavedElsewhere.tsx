"use client";

import { adminRevision, adminRevisions, adminWorkingCopy } from "../../lib/admin/client";
import type { RevisionDetail } from "../../lib/admin/types";
import { elsewhereSentence } from "../../lib/editor/elsewhere";
import { useNowEvery } from "../../hooks/useNowEvery";
import type { EditorSession } from "./useEditorSession";

/**
 * Same post open somewhere else (M356): another device saved this document since the editor
 * loaded it. The author compares the two, takes the other device's version, or keeps their own;
 * nothing is overwritten until they choose.
 */
export function SavedElsewhere({ session, onCompare }: { session: EditorSession; onCompare: (theirs: RevisionDetail, label: string) => void }) {
  const { elsewhere, initial, takeTheirs, keepMine, notify, workingCopy, fields } = session;
  const now = useNowEvery(30_000);
  if (!elsewhere) return null;

  // Their save wrote a revision, the newest one: the version to set against what is in the editor. Pending changes have none.
  const compare = async () => {
    try {
      const pending = workingCopy.elsewhere && (await adminWorkingCopy(initial.slug));
      if (pending) {
        const { title, summary, body_markdown, cover_image, metadata } = pending;
        const at = Math.round(Date.parse(pending.updated_at) / 1000);
        return onCompare({ id: pending.version, title, summary, body_markdown, cover_image, metadata, status: fields.status, created_at: at, name: null, author: pending.writer === null ? "assistant" : "you", source: "autosave", run_id: null }, "their version");
      }
      const [newest] = await adminRevisions(initial.slug);
      if (!newest) return notify({ icon: "alert", tone: "var(--warn)", text: "No saved version to compare yet" });
      onCompare(await adminRevision(initial.slug, newest.id), "their version");
    } catch {
      notify({ icon: "alert", tone: "var(--bad)", text: "Couldn't load their version", detail: "Try again" });
    }
  };

  return (
    <div className="ed-banner ed-elsewhere" role="alert" data-tile="editor-elsewhere">
      <div className="ed-strip">{elsewhereSentence(elsewhere, now)}</div>
      <div className="ed-elsewhere-actions">
        <button type="button" className="ed-sbtn p" onClick={() => void compare()}>
          Compare
        </button>
        <button type="button" className="ed-sbtn" onClick={() => void takeTheirs()}>
          Take theirs
        </button>
        <button type="button" className="ed-sbtn" onClick={() => void keepMine()}>
          Keep mine
        </button>
      </div>
    </div>
  );
}
