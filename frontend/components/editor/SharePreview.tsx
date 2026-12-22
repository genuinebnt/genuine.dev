"use client";

import { useState, type CSSProperties } from "react";
import { TITLE_SHOWN } from "../../lib/editor/metadata";
import { measureIdea, measureOpening, OPENING_SHOWN } from "../../lib/editor/titleLab";
import { SITE_URL } from "../../lib/site";
import { draftShareTitle } from "./aiTasks";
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
  const host = new URL(SITE_URL).host;

  const writeShareTitle = () => {
    setBusy(true);
    draftShareTitle(session)
      .then((proposed) => proposed && session.takeFields({ ogTitle: proposed }, { text: "Share title written" }))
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
      <div className="card">
        <div className="ea-img">
          {/* An uploaded URL of unknown size: next/image can't lay it out. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {fields.coverImage ? <img src={fields.coverImage} alt="" /> : "generated card"}
        </div>
        <div className="txt">
          <small>{host}</small>
          <b>{title.shown || "Untitled"}</b>
          <span>{text.shown || "No summary yet: the card shows the title alone."}</span>
        </div>
      </div>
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
