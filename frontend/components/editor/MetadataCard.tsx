"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { imageName, imagesWithoutAlt, mergeTags, measure, slugMayChange, titleNote, uniqueSlug } from "../../lib/editor/metadata";
import { adminMetadata, postTags } from "../../lib/metadata";
import { SITE_URL } from "../../lib/site";
import { draftAlt, draftShareTitle, draftSlug, draftSummary, draftTags, setImageAlt } from "./aiTasks";
import { SharePreview } from "./SharePreview";
import { KeyHint } from "../KeyHint";
import type { EditorSession } from "./useEditorSession";

type State = "open" | "accepted" | "skipped" | "failed";

type Row =
  | { id: string; kind: "slug"; current: string; proposed: string; state: State }
  | { id: string; kind: "share"; current: string; proposed: string; state: State }
  | { id: string; kind: "description"; current: string; proposed: string; state: State }
  | { id: string; kind: "tags"; proposed: string[]; state: State }
  | { id: string; kind: "alt"; pos: number; src: string; proposed: string; state: State };

/**
 * One card for the document's metadata (board section 14): a description to fit the search result, tags the site already
 * uses first, and alt text for the images that have none. Each row is accepted or skipped on its own; nothing is written
 * until Accept. The slug is offered only while the post is a draft.
 */
export function MetadataCard({ session, onClose }: { session: EditorSession; onClose: () => void }) {
  const { editor, fields, docs } = session;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(0);
  const reported = useRef(false);

  const known = useMemo(() => [...new Set(docs.flatMap((doc) => postTags(adminMetadata(doc))))], [docs]);

  useEffect(() => {
    let cancelled = false;
    const report = (error: unknown) => {
      if (!reported.current) {
        reported.current = true;
        session.aiFailed(error);
      }
    };
    (async () => {
      const images = editor ? imagesWithoutAlt(editor.state.doc) : [];
      const slugWanted = slugMayChange(session.initial.status, fields.status);
      const [summary, tags, slug, share, ...alts] = await Promise.allSettled([
        draftSummary(session),
        draftTags(session, known),
        slugWanted ? draftSlug(session) : Promise.resolve(""),
        // A post's link preview only; the other kinds are not shared as cards.
        fields.kind === "post" ? draftShareTitle(session) : Promise.resolve(""),
        ...images.map((image) => draftAlt(session, image.pos)),
      ]);
      if (cancelled) return;
      const next: Row[] = [];
      let missed = 0;
      if (summary.status === "fulfilled" && summary.value) {
        if (summary.value.trim() !== fields.summary.trim()) next.push({ id: "description", kind: "description", current: fields.summary, proposed: summary.value, state: "open" });
      } else {
        missed += 1;
        if (summary.status === "rejected") report(summary.reason);
      }
      if (tags.status === "fulfilled") {
        if (tags.value.length > 0) next.push({ id: "tags", kind: "tags", proposed: tags.value, state: "open" });
      } else {
        missed += 1;
        report(tags.reason);
      }
      if (slug.status === "fulfilled") {
        const taken = new Set(docs.filter((doc) => doc.slug !== session.initial.slug).map((doc) => doc.slug));
        const proposed = slug.value ? uniqueSlug(slug.value, taken) : "";
        if (proposed && proposed !== fields.slug) next.push({ id: "slug", kind: "slug", current: fields.slug, proposed, state: "open" });
      } else {
        missed += 1;
        report(slug.reason);
      }
      if (share.status === "fulfilled") {
        const proposed = share.value;
        if (proposed && proposed !== fields.ogTitle.trim() && proposed !== fields.title.trim()) next.push({ id: "share", kind: "share", current: fields.ogTitle, proposed, state: "open" });
      } else {
        missed += 1;
        report(share.reason);
      }
      alts.forEach((alt, index) => {
        if (alt.status === "fulfilled" && alt.value) next.push({ id: `alt-${images[index].pos}`, kind: "alt", pos: images[index].pos, src: images[index].src, proposed: alt.value, state: "open" });
        else {
          missed += 1;
          if (alt.status === "rejected") report(alt.reason);
        }
      });
      setFailed(missed);
      setRows(next);
    })();
    return () => {
      cancelled = true;
    };
    // Starts once, when the card opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mark = (id: string, state: State) => setRows((current) => current?.map((row) => (row.id === id ? { ...row, state } : row)) ?? current);

  const accept = (row: Row) => {
    if (row.kind === "slug") {
      // The address may have been published from another tab since the card opened.
      if (!slugMayChange(session.initial.status, fields.status)) {
        mark(row.id, "failed");
        return;
      }
      session.takeFields({ slug: row.proposed }, { text: "Address set" });
    } else if (row.kind === "share") session.takeFields({ ogTitle: row.proposed }, { text: "Share title set" });
    else if (row.kind === "description") session.takeFields({ summary: row.proposed }, { text: "Summary set" });
    else if (row.kind === "tags") session.takeFields({ tags: mergeTags(fields.tags, row.proposed) }, { text: "Tags added" });
    else {
      // The image must still be where it was and still without alt text; an edit since leaves it alone.
      const node = editor?.state.doc.nodeAt(row.pos);
      if (!node || node.type.name !== "image" || String(node.attrs.alt ?? "").trim() || String(node.attrs.src ?? "") !== row.src) {
        mark(row.id, "failed");
        return;
      }
      setImageAlt(session, row.pos, row.proposed);
    }
    mark(row.id, "accepted");
  };

  const open = rows?.filter((row) => row.state === "open") ?? [];
  const acceptAll = () => open.forEach(accept);
  const title = titleNote(fields.title);
  const shown = (rows?.find((row) => row.kind === "description" && row.state === "open") as Extract<Row, { kind: "description" }> | undefined)?.proposed ?? fields.metaDescription ?? fields.summary;
  const host = new URL(SITE_URL).host;

  return (
    <div className="ag-cardx" role="group" aria-label="Metadata">
      <div className="ph">
        <span>✦ Metadata{rows ? ` · ${rows.length} suggestion${rows.length === 1 ? "" : "s"}` : ""}</span>
        <span className="sp" />
        {session.aiModel && <span className="cap">{session.aiModel}</span>}
      </div>

      {!rows && (
        <>
          <p className="sub" role="status">
            Reading the draft for an address, a description, a share title, tags and alt text
          </p>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
        </>
      )}

      {rows && (
        <p className="sub">
          {rows.length === 0 ? "Nothing to add: the description is set, the tags fit and every image has alt text." : "Accept each one, or skip it."}
          {failed > 0 ? ` ${failed} could not be written; try again.` : ""}
        </p>
      )}

      {rows && rows.length > 0 && (
        <div className="ag-rv">
          {rows.map((row) => (
            <MetaRow key={row.id} row={row} fields={fields} onAccept={() => accept(row)} onSkip={() => mark(row.id, "skipped")} />
          ))}
        </div>
      )}

      <div className="ag-meta-note">
        <span className="ag-cnt" style={{ color: title.warn ? "var(--warn)" : undefined } as CSSProperties}>
          Title · {title.label}
        </span>
      </div>
      <div className="ag-serp" aria-label="Search preview">
        <span className="u">{host} › {fields.slug || "…"}</span>
        <span className="t">{fields.title || "Untitled"}</span>
        <span className="d">{shown || "No description yet: search engines will pick a sentence from the page."}</span>
      </div>

      <SharePreview
        session={session}
        onOpenLab={() => {
          onClose();
          session.showToolCard({ kind: "title-lab" });
        }}
      />

      <div className="k-ai-acts">
        {open.length > 1 && (
          <button className="go" type="button" onClick={acceptAll}>
            Accept all ({open.length})
          </button>
        )}
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

function MetaRow({ row, fields, onAccept, onSkip }: { row: Row; fields: EditorSession["fields"]; onAccept: () => void; onSkip: () => void }) {
  const done = row.state === "accepted";
  const label = row.kind === "slug" ? "Slug" : row.kind === "share" ? "Share title" : row.kind === "description" ? "Description" : row.kind === "tags" ? "Tags" : `Alt text · ${imageName(row.src)}`;
  const note = row.kind === "description" ? measure(row.proposed) : null;
  const existing = fields.tags.split(",").map((tag) => tag.trim().toLowerCase());
  return (
    <div className={`row${done ? " done" : ""}`}>
      <div className="top">
        <span className="tp" style={{ "--c": done ? "var(--grn)" : row.state === "failed" ? "var(--bad)" : "var(--vio)" } as CSSProperties}>
          {done ? "accepted" : row.state === "failed" ? "changed" : row.state === "skipped" ? "skipped" : "suggested"}
        </span>
        <span>{label}</span>
        <span className="sp" />
        {note && <span className="cap" style={{ color: note.fits ? undefined : "var(--bad)" } as CSSProperties}>{note.label}</span>}
      </div>
      <div className="ch">
        {row.kind === "description" && (
          <>
            {row.current.trim() && <del>{row.current}</del>}
            <ins>{row.proposed}</ins>
          </>
        )}
        {(row.kind === "slug" || row.kind === "share") && (
          <>
            {row.current.trim() && <del>{row.current}</del>}
            <ins>{row.proposed}</ins>
          </>
        )}
        {row.kind === "tags" && <ins>{row.proposed.join(", ")}</ins>}
        {row.kind === "alt" && <ins>{row.proposed}</ins>}
      </div>
      {row.kind === "slug" && <p className="why">Unique among your documents and offered only while this is a draft: a published address is never changed.</p>}
      {row.kind === "share" && <p className="why">Shown on the share card and in the link preview; the page keeps its own title.</p>}
      {row.kind === "tags" && (
        <p className="why">
          {row.proposed.some((tag) => !existing.includes(tag)) ? "Added to the tags you have." : "Already on the document."}
        </p>
      )}
      {row.state === "failed" && <p className="why">{row.kind === "slug" ? "This document has been published since; its address stays." : "The image changed since; ask again for this one."}</p>}
      {row.state === "open" && (
        <div className="acts">
          <button className="go" type="button" onClick={onAccept}>
            Accept
          </button>
          <button type="button" onClick={onSkip}>
            Skip
          </button>
        </div>
      )}
      {done && (
        <span className="why">
          <KeyHint as="span">⌘Z takes it back</KeyHint>
        </span>
      )}
    </div>
  );
}
