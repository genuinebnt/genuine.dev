"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { seriesTopic, type SeriesRecord } from "../lib/series";
import { readViewMode, writeViewMode, type ViewMode } from "../lib/viewMode";
import ContentRowBars from "./ui/ContentRowBars";
import ListTableHead from "./ui/ListTableHead";
import { ViewToggle } from "./ui/ViewToggle";
import { SeriesPartGridCard } from "./SeriesPartGridCard";
import { postPath } from "../lib/cmsPages";

interface Props {
  series: SeriesRecord;
  color: string;
}

/** Parts of one series, rendered with the same grid/list toggle as /writing,
 *  /projects, and /series — instead of the plain `<ol>` this page used to have. */
export default function SeriesPartsList({ series, color }: Props) {
  const router = useRouter();
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  useEffect(() => {
    setViewMode(readViewMode("series-detail"));
    const onUpdate = () => setViewMode(readViewMode("series-detail"));
    window.addEventListener("view-mode-updated", onUpdate);
    return () => window.removeEventListener("view-mode-updated", onUpdate);
  }, []);

  function changeViewMode(mode: ViewMode) {
    setViewMode(mode);
    writeViewMode("series-detail", mode);
  }

  return (
    <div className={`post-col${viewMode === "grid" ? " post-col--grid" : ""}`}>
      <div className="pc-header">
        <span className="pc-count">
          <span>{series.parts.length}</span> parts
        </span>
        <span className="pc-sp" />
        <ViewToggle mode={viewMode} onChange={changeViewMode} />
      </div>

      {viewMode === "grid" ? (
        <div className="post-list post-list--grid">
          <div className="feat-grid">
            {series.parts.map((part) => (
              <SeriesPartGridCard key={part.slug} part={part} color={color} />
            ))}
          </div>
        </div>
      ) : (
        <div className="post-list">
          <div className="table-scroll table-scroll--flush">
            <table className="post-table post-table--public post-table--series-parts">
              <colgroup>
                <col className="col-title" />
                <col className="col-meta" />
              </colgroup>
              <ListTableHead variant="series-parts" />
              <tbody>
                {series.parts.map((part) => {
                  const href = postPath(part.slug);
                  return (
                    <tr
                      key={part.slug}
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
                      aria-label={`Open part ${part.part}: ${part.title}`}
                    >
                      <td className="pt-cell pt-cell--bars">
                        <ContentRowBars status="muted" topicColor={color} />
                        <div className="pt-cell-inner">
                          <div className="pt-title">
                            Part {part.part} — {part.title}
                          </div>
                          {part.summary && <div className="pt-summary">{part.summary}</div>}
                        </div>
                      </td>
                      <td className="col-meta col-meta--end">
                        <span className="admin-date">{part.reading_min} min</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
