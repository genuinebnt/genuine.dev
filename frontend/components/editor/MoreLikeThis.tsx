"use client";

import { useEffect, useState } from "react";
import { authed } from "../../lib/admin/client";
import { NEW_DOCUMENT_TAB } from "../../lib/editor/openTabs";
import { Fold } from "./Fold";
import type { EditorSession } from "./useEditorSession";

type Neighbour = { slug: string; title: string; reason: string };

/** Posts close to this document as last saved, each with a button that links it at the cursor. */
export function MoreLikeThis({ session }: { session: EditorSession }) {
  const { tab, editor } = session;
  const [neighbours, setNeighbours] = useState<Neighbour[] | null>(null);

  useEffect(() => {
    if (tab === NEW_DOCUMENT_TAB) return;
    let current = true;
    authed(`/api/admin/docs/${encodeURIComponent(tab)}/related`)
      .then((res) => res.json() as Promise<Neighbour[]>)
      .then((found) => current && setNeighbours(found))
      .catch(() => current && setNeighbours([]));
    return () => {
      current = false;
    };
  }, [tab]);

  const link = ({ slug, title }: Neighbour) =>
    editor
      ?.chain()
      .focus()
      .insertContent([
        { type: "text", text: title, marks: [{ type: "wikilink", attrs: { target: slug } }] },
        { type: "text", text: " " },
      ])
      .run();

  const shown = tab === NEW_DOCUMENT_TAB ? [] : (neighbours ?? []);
  return (
    <Fold id="more-like-this" icon="alike" title="More like this" hint={shown.length ? `${shown.length} close post${shown.length === 1 ? "" : "s"} to link` : "Close posts to link"}>
      {shown.length === 0 ? (
        <span className="k-cap">{tab === NEW_DOCUMENT_TAB ? "Save the document once to see close posts." : neighbours === null ? "Looking…" : "Nothing close yet. Tag the post to get suggestions."}</span>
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
