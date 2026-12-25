"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { PhraseLink } from "../../lib/editor/linkSuggestions";
import { adminMetadata, postTags } from "../../lib/metadata";
import { plural } from "../../lib/plural";
import FillBar from "../ui/FillBar";
import { linkRange, suggestLinks } from "./aiTasks";
import { leftOf, ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";
import { KeyWords } from "../KeyHint";

type Row = PhraseLink & { id: number; state: "open" | "linked" | "skipped" | "failed" };

/**
 * Links to your other posts (W5): the model reads titles and tags of your published posts and the draft, and names
 * phrases that could link to one. Only phrases really in the draft, in plain prose, are shown; nothing is written
 * until Link.
 */
export function LinksCard({ session }: { session: EditorSession }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const reported = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const pages = session.docs
      .filter((doc) => doc.status === "published")
      .map((doc) => ({ slug: doc.slug, title: doc.title, tags: postTags(adminMetadata(doc)) }));
    suggestLinks(session, pages).then(
      (found) => !cancelled && setRows(found.map((link, id) => ({ ...link, id, state: "open" }))),
      (error) => {
        if (cancelled) return;
        if (!reported.current) {
          reported.current = true;
          session.aiFailed(error);
        }
        setRows([]);
      },
    );
    return () => {
      cancelled = true;
    };
    // Starts once, when the card opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mark = (id: number, state: Row["state"]) => setRows((current) => current?.map((row) => (row.id === id ? { ...row, state } : row)) ?? current);
  const link = (row: Row) => mark(row.id, linkRange(session, row) ? "linked" : "failed");
  const open = rows?.filter((row) => row.state === "open") ?? [];
  // Last first, so an earlier link never moves the later ones.
  const linkAll = () => [...open].sort((a, b) => b.from - a.from).forEach(link);

  return (
    <div className="ag-cardx" role="group" aria-label="Links to your other posts">
      <ResultHead title={`✦ Links${rows ? ` · ${plural(rows.length, "suggestion")}` : ""}`} line={rows ? leftOf(open.length, rows.length, "links") : "reading"} finished={rows !== null && open.length === 0}>
        {session.aiModel && <span className="cap">{session.aiModel}</span>}
      </ResultHead>
      {!rows && (
        <>
          <p className="sub" role="status">
            Reading the draft against your published posts
          </p>
          <FillBar fraction={null} />
        </>
      )}
      {rows && <p className="sub">{rows.length === 0 ? "No phrase here points clearly at one of your posts." : "Each one becomes a [[wikilink]] when you press Link."}</p>}
      {rows && rows.length > 0 && (
        <div className="ag-rv">
          {rows.map((row) => (
            <div key={row.id} className={`row${row.state === "linked" ? " done" : ""}`}>
              <div className="top">
                <span className="tp" style={{ "--c": row.state === "linked" ? "var(--grn)" : row.state === "failed" ? "var(--bad)" : "var(--vio)" } as CSSProperties}>
                  {row.state === "linked" ? "linked" : row.state === "failed" ? "changed" : row.state === "skipped" ? "skipped" : "suggested"}
                </span>
                <span>{row.title}</span>
              </div>
              <div className="ch">
                <ins>{row.text}</ins>
              </div>
              {row.why && <p className="why">{row.why}</p>}
              {row.state === "failed" && <p className="why">The text changed since; ask again.</p>}
              {row.state === "open" && (
                <div className="acts">
                  <button className="go" type="button" onClick={() => link(row)}>
                    Link
                  </button>
                  <button type="button" onClick={() => mark(row.id, "skipped")}>
                    Skip
                  </button>
                </div>
              )}
              {row.state === "linked" && <span className="why"><KeyWords>⌘Z takes it back</KeyWords></span>}
            </div>
          ))}
        </div>
      )}
      <div className="k-ai-acts">
        {open.length > 1 && (
          <button className="go" type="button" onClick={linkAll}>
            Link all ({open.length})
          </button>
        )}
      </div>
    </div>
  );
}
