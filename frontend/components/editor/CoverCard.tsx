"use client";

import { useRef, useState, type CSSProperties } from "react";
import { fieldProps, areaProps } from "@/lib/fieldKinds";
import { failureReason, uploadImage } from "../../lib/admin/client";
import { IMAGE_ACCEPT, IMAGE_LIMITS_HINT, imageFileProblem } from "../../lib/admin/media";
import { objectPosition } from "../../lib/cover/focus";
import { fieldId } from "../../lib/editor/documentSettings";
import { topicColor } from "../../lib/topic";
import TopicPill from "../ui/TopicPill";
import { CoverArt } from "../cover/CoverArt";
import { CoverSelector } from "../cover/CoverSelector";
import { useDraftCover } from "../cover/useDraftCover";
import { CoverFocusPicker } from "./CoverFocusPicker";
import { useFold } from "./Fold";
import { Property } from "./Property";
import type { EditorSession } from "./useEditorSession";
import { useSetField } from "./useSetField";

/**
 * The document's cover at the head of the Document tab, with its title and topic as a card on the site has them. Pressing it opens everything it is made of: the picture
 * (over the article and in shared links), the drawing (in lists) and the words on it.
 */
export function CoverCard({ session }: { session: EditorSession }) {
  const { fields, stats, topics } = session;
  const topic = topics.find((candidate) => candidate.key === fields.topic);
  const setField = useSetField();
  const [open, toggle] = useFold("cover", false);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const drawing = useDraftCover(fields);
  const isPost = fields.kind === "post";
  const picture = fields.coverImage;
  const altMissing = picture !== null && !fields.coverAlt.trim();

  const upload = async (file: File) => {
    const problem = imageFileProblem(file);
    if (problem) return session.notify({ icon: "alert", tone: "var(--bad)", text: problem });
    setBusy(true);
    try {
      setField("coverImage", await uploadImage(file));
      setField("coverFocus", null);
    } catch (failure) {
      session.notify({ icon: "alert", tone: "var(--bad)", text: failureReason(failure, "Couldn't upload the cover") });
    } finally {
      setBusy(false);
    }
  };
  const remove = () => {
    setField("coverImage", null);
    setField("coverFocus", null);
  };

  return (
    <section className={`ed-cov${open ? " open" : ""}`} data-fold="cover" style={{ "--c": topicColor(fields.topic) } as CSSProperties}>
      <button type="button" className="ed-cov-h" aria-expanded={open} aria-label={open ? "Close the cover's settings" : "Change the cover"} onClick={toggle}>
        <span className="ed-cov-art">
          {picture ? (
            // An uploaded URL of unknown size: next/image can't lay it out.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picture} alt="" style={{ objectPosition: objectPosition(fields.coverFocus) }} />
          ) : isPost ? (
            drawing && <CoverArt spec={drawing} />
          ) : (
            <span className="none">No cover</span>
          )}
        </span>
        {altMissing && <span className="ed-cov-warn">Needs alt text</span>}
        <span className="ed-cov-edit" aria-hidden="true">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d={open ? "m3.5 8.5 3 3 6-7" : "m3 13 .8-3L10.5 3.3l2.2 2.2L6 12.2zM9 4.8 11.2 7"} />
          </svg>
          {open ? "Done" : "Change cover"}
        </span>
        <span className="ed-cov-t">
          <b>{fields.title || "Untitled"}</b>
          <small>
            {topic && <TopicPill label={topic.label} color={topicColor(topic.key)} />}
            {stats.readingMinutes > 0 && `${stats.readingMinutes} min read`}
          </small>
        </span>
      </button>
      {open && (
        <div className="ed-group ed-cov-b">
          <Property label="Picture" tall tip={isPost ? "Shown over the article and in shared links. Lists show the drawing." : "Shown over the page and in shared links."}>
            {picture && <CoverFocusPicker src={picture} alt={fields.coverAlt} focus={fields.coverFocus} onChange={(next) => setField("coverFocus", next)} />}
            <div className="ed-cov-acts">
              <button id={fieldId("cover")} type="button" className="k-btn xs" disabled={busy} data-tip={IMAGE_LIMITS_HINT} onClick={() => picker.current?.click()}>
                {busy ? "Uploading…" : picture ? "Replace" : "Upload a picture"}
              </button>
              {picture && fields.coverFocus && (
                <button type="button" className="k-btn xs ghost" onClick={() => setField("coverFocus", null)}>
                  Centre the crop
                </button>
              )}
              {picture && (
                <button type="button" className="k-btn xs ghost" onClick={remove}>
                  Remove
                </button>
              )}
            </div>
            <input
              ref={picker}
              type="file"
              accept={IMAGE_ACCEPT}
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
                event.target.value = "";
              }}
            />
          </Property>
          {picture && (
            <Property label="Alt text" htmlFor={fieldId("coverAlt")} missing={altMissing} tip="What the picture shows, for readers who can't see it.">
              <input {...fieldProps("text")} id={fieldId("coverAlt")} className="k-inp" placeholder="Describe the picture" value={fields.coverAlt} onChange={(event) => setField("coverAlt", event.target.value)} />
            </Property>
          )}
          {isPost && (
            <>
              <Property label="Drawing" tall tip="Shown in lists and on Home.">
                <CoverSelector session={session} />
              </Property>
              <Property label="Words on it" htmlFor="ed-f-glyph" tall tip="A few short lines drawn on the cover; the first is its caption.">
                <textarea {...areaProps("code")} id="ed-f-glyph" className="k-inp mono" rows={2} placeholder={"compare_exchange(head, A → B)\nABA: tag += 1"} value={fields.glyph} onChange={(event) => setField("glyph", event.target.value)} />
              </Property>
            </>
          )}
        </div>
      )}
    </section>
  );
}
