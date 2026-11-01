"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { seriesTopic, type SeriesRecord } from "../lib/series";
import { totalReadingMin } from "../lib/series";
import { topicColor } from "../lib/topic";
import { readViewMode, writeViewMode, type ViewMode } from "../lib/viewMode";
import ContentRowBars from "./ui/ContentRowBars";
import ListTableHead from "./ui/ListTableHead";
import { PageHeader } from "./ui/PageHeader";
import { WideSearch } from "./ui/WideSearch";
import { ViewToggle } from "./ui/ViewToggle";
import { SeriesGridCard } from "./SeriesGridCard";
import { docBreadcrumb } from "../lib/breadcrumb";

interface Props {
  series: SeriesRecord[];
}

/** Series index rendered in the shared flush-list table style used by /projects. */
export default function SeriesList({ series }: Props) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  useEffect(() => {
    setViewMode(readViewMode("series"));
    const onUpdate = () => setViewMode(readViewMode("series"));
    window.addEventListener("view-mode-updated", onUpdate);
    return () => window.removeEventListener("view-mode-updated", onUpdate);
  }, []);

  function changeViewMode(mode: ViewMode) {
    setViewMode(mode);
    writeViewMode("series", mode);
  }

  const query = q.trim().toLowerCase();
  const shown = query
    ? series.filter((s) =>
        [s.name, seriesTopic(s), ...s.parts.map((part) => part.title)]
          .join(" ")
          .toLowerCase()
          .includes(query),
      )
    : series;

  return (
    <div className="projects-shell series-shell">
      <div className="list-page-top">
        <PageHeader eyebrow="Series" title="Multi-part deep dives" />
        <WideSearch
          value={q}
          onChange={setQ}
          placeholder="search series, parts…"
          label="Search series"
        />
      </div>

      <div className={`post-col${viewMode === "grid" ? " post-col--grid" : ""}`}>
        <div className="pc-header">
          <span className="pc-count">
            <span>{shown.length}</span> series
          </span>
          <span className="pc-sp" />
          <ViewToggle mode={viewMode} onChange={changeViewMode} />
        </div>

        {viewMode === "grid" ? (
          <div className="post-list post-list--grid">
            <div className="feat-grid">
              {shown.map((s) => (
                <SeriesGridCard key={s.slug} series={s} />
              ))}
            </div>
            {shown.length === 0 && <p className="projects-empty">No series yet.</p>}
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
              <ListTableHead variant="series" />
              <tbody>
                {shown.map((s) => {
                  const color = topicColor(seriesTopic(s));
                  const href = `/series/${s.slug}`;
                  return (
                    <tr
                      key={s.slug}
                      className="public-table-row"
                      style={{ "--item-acc": color } as CSSProperties}
                      onClick={() => router.push(href)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          router.push(href);
                        }
                      }}
                      tabIndex={0}
                      role="link"
                      aria-label={`Open ${s.name} series`}
                    >
                      <td className="pt-cell pt-cell--bars">
                        <ContentRowBars status="muted" topicColor={color} />
                        <div className="pt-cell-inner">
                          <div className="pt-title">{s.name}</div>
                          <div className="pt-slug">{docBreadcrumb("series", s.slug, seriesTopic(s))}</div>
                          {s.parts[0]?.summary && (
                            <div className="pt-summary">{s.parts[0].summary}</div>
                          )}
                        </div>
                      </td>
                      <td className="col-meta">
                        {seriesTopic(s) ? (
                          <span className="admin-topic" style={{ color }}>
                            {seriesTopic(s)}
                          </span>
                        ) : (
                          <span className="admin-topic empty">—</span>
                        )}
                      </td>
                      <td className="col-meta">
                        <span className="admin-date">{s.parts.length} parts</span>
                      </td>
                      <td className="col-meta col-meta--end">
                        <span className="admin-date">{totalReadingMin(s)} min</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {shown.length === 0 && (
            <p className="projects-empty">No series yet.</p>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
