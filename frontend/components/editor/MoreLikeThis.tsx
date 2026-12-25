"use client";

import { useEffect, useState } from "react";
import { runAction } from "../../lib/actions/registry";
import { authed } from "../../lib/admin/client";
import { NEW_DOCUMENT_TAB } from "../../lib/editor/openTabs";
import { Fold } from "./Fold";
import { linkedWords } from "./linkedWords";
import type { EditorSession } from "./useEditorSession";
import { RowsWaiting } from "@/components/ui/Skeleton";
import ErrorNote from "@/components/ui/ErrorNote";

type Neighbour = { slug: string; title: string; reason: string };

/** Posts close to this document as last saved, each with a button that links it at the cursor. */
export function MoreLikeThis({ session }: { session: EditorSession }) {
  const { tab } = session;
  const [neighbours, setNeighbours] = useState<Neighbour[] | "unread" | null>(null);

  useEffect(() => {
    if (tab === NEW_DOCUMENT_TAB) return;
    let current = true;
    authed(`/api/admin/docs/${encodeURIComponent(tab)}/related`)
      .then((res) => res.json() as Promise<Neighbour[]>)
      .then((found) => current && setNeighbours(found))
      .catch(() => current && setNeighbours("unread"));
    return () => {
      current = false;
    };
  }, [tab]);

  const link = ({ slug, title }: Neighbour) => void runAction("editor.putIn", { content: linkedWords(title, slug) });

  const shown = tab === NEW_DOCUMENT_TAB ? [] : Array.isArray(neighbours) ? neighbours : [];
  return (
    <Fold id="more-like-this" icon="alike" title="More like this" hint={shown.length ? `${shown.length} close post${shown.length === 1 ? "" : "s"} to link` : "Close posts to link"}>
      {tab !== NEW_DOCUMENT_TAB && neighbours === null ? (
        <RowsWaiting of="close posts" count={2} height={14} />
      ) : neighbours === "unread" ? (
        <ErrorNote>Close posts could not be looked up.</ErrorNote>
      ) : shown.length === 0 ? (
        <span className="k-cap">{tab === NEW_DOCUMENT_TAB ? "Save the document once to see close posts." : "Nothing close yet. Tag the post to get suggestions."}</span>
      ) : (
        <div className="ed-alike">
          {shown.map((neighbour) => (
            <div key={neighbour.slug} className="row">
              <div>
                <b>{neighbour.title}</b>
                <span>{neighbour.reason}</span>
              </div>
              <button type="button" className="k-btn xs" onClick={() => link(neighbour)}>
                Link
              </button>
            </div>
          ))}
          <span className="k-cap">Based on the last saved version. Link inserts a [[wikilink]] at the cursor.</span>
        </div>
      )}
    </Fold>
  );
}
