"use client";

import { adminRevision, adminRevisions } from "../../lib/admin/client";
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
  const { elsewhere, initial, takeTheirs, keepMine, notify } = session;
  const now = useNowEvery(30_000);
  if (!elsewhere) return null;

  // Their save wrote a revision, the newest one: the version to set against what is in the editor.
  const compare = async () => {
    try {
      const [newest] = await adminRevisions(initial.slug);
      if (!newest) return notify({ icon: "!", tone: "var(--warn)", text: "No saved version to compare yet" });
      onCompare(await adminRevision(initial.slug, newest.id), "their version");
    } catch {
      notify({ icon: "!", tone: "var(--bad)", text: "Couldn't load their version", detail: "Try again" });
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
