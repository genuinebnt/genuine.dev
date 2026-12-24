"use client";

import { useState, type CSSProperties } from "react";
import { runAction } from "../../lib/actions/registry";
import { TITLE_SHOWN } from "../../lib/editor/metadata";
import { measureIdea, measureOpening, OPENING_SHOWN } from "../../lib/editor/titleLab";
import { draftShareTitle } from "./aiTasks";
import { SharedLinkPreview } from "./ReaderPreviews";
import type { EditorSession } from "./useEditorSession";

/** "34 of 60 characters", or how far over and that it is cut as shown. */
const countNote = (length: number, limit: number) => (length === 0 ? "empty" : length > limit ? `${length} of ${limit}, cut as shown` : `${length} of ${limit} characters`);

/**
 * The link card a reader will see when the post is shared (board "Document · share preview"): drawn from the fields, not
 * asked of a model. The share title wins over the title, the summary is the text, the cover is the picture. A field over
 * its limit is cut here the way a network would cut it, and the row says so.
 */
export function SharePreview({ session, onOpenLab }: { session: EditorSession; onOpenLab: () => void }) {
  const { fields } = session;
  const [busy, setBusy] = useState(false);
  const title = measureIdea(fields.ogTitle.trim() || fields.title.trim(), TITLE_SHOWN);
  const text = measureOpening(fields.metaDescription || fields.summary);

  const writeShareTitle = () => {
    setBusy(true);
    draftShareTitle(session)
      .then((proposed) => proposed && runAction("editor.setFields", { fields: { ogTitle: proposed }, notice: { text: "Share title written" } }))
      .catch(session.aiFailed)
      .finally(() => setBusy(false));
  };

  return (
    <div className="ag-share" role="group" aria-label="Share preview">
      <div className="ph">
        <span>Share preview</span>
        <span className="sp" />
        <span className="cap">social card · 1200×630</span>
      </div>
      <SharedLinkPreview fields={fields} />
      <div className="ea-md">
        <b>Title</b>
        <span style={title.over || !title.length ? ({ color: "var(--warn)" } as CSSProperties) : undefined}>{countNote(title.length, TITLE_SHOWN)}</span>
        <b>Text</b>
        <span style={text.over || !text.length ? ({ color: "var(--warn)" } as CSSProperties) : undefined}>{countNote(text.length, OPENING_SHOWN)}</span>
      </div>
      <div className="k-ai-acts">
        {fields.kind === "post" && (
          <button className="go" type="button" disabled={busy || !session.aiModel} onClick={writeShareTitle}>
            Write a share title
          </button>
        )}
        <button type="button" disabled={!session.aiModel} onClick={onOpenLab}>
          Open the title lab
        </button>
      </div>
    </div>
  );
}
