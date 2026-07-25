"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { WikiBook } from "../lib/wiki";
import { chapterCount, totalWikiReadingMin } from "../lib/wiki";
import { topicColor } from "../lib/topic";
import ContentRowBars from "./ui/ContentRowBars";
import ListTableHead from "./ui/ListTableHead";
import { PageHeader } from "./ui/PageHeader";
import { ViewToggle } from "./ui/ViewToggle";
import { WikiGridCard } from "./WikiGridCard";
import { readViewMode, writeViewMode, type ViewMode } from "../lib/viewMode";

interface Props {
  books: WikiBook[];
}

/** Wiki book index, in the shared flush-list table style used by /series and /projects. */
export default function WikiBookList({ books }: Props) {
  const router = useRouter();
  // Starts at "grid" (matching the server-rendered markup) and is corrected from
  // localStorage after mount — reading it synchronously in the initial render
  // would mismatch server/client output and break hydration.
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  useEffect(() => {
    setViewMode(readViewMode("wiki"));
    const onUpdate = () => setViewMode(readViewMode("wiki"));
    window.addEventListener("view-mode-updated", onUpdate);
    return () => window.removeEventListener("view-mode-updated", onUpdate);
  }, []);

  function changeViewMode(mode: ViewMode) {
    setViewMode(mode);
    writeViewMode("wiki", mode);
  }

  return (
    <div className="projects-shell series-shell">
      <div className="list-page-top">
        <PageHeader eyebrow="Wiki" title="Reference notes, organized as books" accent="var(--teal)" />
      </div>

      <div className="post-col">
        <div className="pc-header">
          <span className="pc-count">
            <span>{books.length}</span> {books.length === 1 ? "book" : "books"}
          </span>
          <span className="pc-sp" />
          <ViewToggle mode={viewMode} onChange={changeViewMode} />
        </div>

        {viewMode === "grid" ? (
          <div className="post-list post-list--grid">
            <div className="feat-grid">
              {books.map((b) => (
                <WikiGridCard key={b.book} book={b} />
              ))}
            </div>
            {books.length === 0 && <p className="projects-empty">No wiki books yet.</p>}
          </div>
        ) : (
        <div className="post-list">
          <div className="table-scroll table-scroll--flush">
            <table className="post-table post-table--public post-table--series">
              <colgroup>
                <col className="col-title" />
                <col className="col-meta" />
                <col className="col-meta" />
                <col className="col-meta" />
              </colgroup>
              <ListTableHead variant="wiki" />
              <tbody>
                {books.map((b) => {
                  const color = topicColor(b.topic);
                  const href = `/wiki/${b.book}`;
                  return (
                    <tr
                      key={b.book}
                      className="public-table-row"
                      onClick={() => router.push(href)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          router.push(href);
                        }
                      }}
                      tabIndex={0}
                      role="link"
                      aria-label={`Open ${b.title} wiki`}
                    >
                      <td className="pt-cell pt-cell--bars">
                        <ContentRowBars status="muted" topicColor={color} />
                        <div className="pt-cell-inner">
                          <div className="pt-title">{b.title}</div>
                          <div className="pt-slug">{b.book}</div>
                          {b.summary && <div className="pt-summary">{b.summary}</div>}
                        </div>
                      </td>
                      <td className="col-meta">
                        {b.topic ? (
                          <span className="admin-topic" style={{ color }}>
                            {b.topic}
                          </span>
                        ) : (
                          <span className="admin-topic empty">—</span>
                        )}
                      </td>
                      <td className="col-meta">
                        <span className="admin-date">{chapterCount(b)} chapters</span>
                      </td>
                      <td className="col-meta col-meta--end">
                        <span className="admin-date">{totalWikiReadingMin(b)} min</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {books.length === 0 && <p className="projects-empty">No wiki books yet.</p>}
        </div>
        )}
      </div>
    </div>
  );
}
