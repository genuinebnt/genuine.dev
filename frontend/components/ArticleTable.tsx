"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PostItem } from "../lib/api";
import { deriveTopic, topicColor, topicCssClass } from "../lib/topic";
import { postSeries } from "../lib/metadata";
import { seriesSlug } from "../lib/series";
import ContentRowBars from "./ui/ContentRowBars";
import ListTableHead from "./ui/ListTableHead";

function formatListDate(dateStr: string | null): string {
  if (!dateStr) return "";
  try {
    return new Date(dateStr).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
}

/** Tags rendered inline per row; the rest collapse into a "+N" chip. */
const ROW_TAG_LIMIT = 4;

/**
 * Flat article list in the shared flush-table style used by /blog — so tag pages
 * and other filtered views read identically to the main articles index.
 */
export default function ArticleTable({ posts }: { posts: PostItem[] }) {
  const router = useRouter();

  return (
    <div className="post-col">
      <div className="pc-header">
        <span className="pc-count">
          <span>{posts.length}</span> {posts.length === 1 ? "post" : "posts"}
        </span>
      </div>

      <div className="post-list">
        <div className="table-scroll table-scroll--flush">
          <table className="post-table post-table--public post-table--articles">
            <colgroup>
              <col className="col-title" />
              <col className="col-meta" />
              <col className="col-meta" />
              <col className="col-meta" />
            </colgroup>
            <ListTableHead variant="articles" />
            <tbody>
              {posts.map((p) => {
                const metadata = p.metadata as Record<string, unknown> | undefined;
                const topic = deriveTopic(metadata);
                const cssClass = topicCssClass(topic);
                const color = topicColor(topic);
                const tags = (metadata?.tags as string[] | undefined) ?? [];
                const series = postSeries(metadata);
                return (
                  <tr
                    key={p.slug}
                    className="public-table-row"
                    onClick={() => router.push(`/blog/${p.slug}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        router.push(`/blog/${p.slug}`);
                      }
                    }}
                    tabIndex={0}
                    role="link"
                    aria-label={`Read ${p.title}`}
                  >
                    <td className="pt-cell pt-cell--bars">
                      <ContentRowBars
                        status="muted"
                        topicClass={cssClass}
                        topicColor={cssClass ? undefined : color}
                      />
                      <div className="pt-cell-inner">
                        <div className="pt-title-row">
                          <div className="pt-title">{p.title}</div>
                          {series && (
                            <Link
                              href={`/series/${seriesSlug(series.name)}`}
                              className="series-pill"
                              title={series.name}
                              onClick={(e) => e.stopPropagation()}
                            >
                              Part {series.part}
                            </Link>
                          )}
                        </div>
                        <div className="pt-slug">{p.slug}</div>
                        {p.summary && <div className="pt-summary">{p.summary}</div>}
                        {tags.length > 0 && (
                          <div className="pt-tags">
                            {tags.slice(0, ROW_TAG_LIMIT).map((t) => (
                              <span key={t} className="pt-tag">
                                {t}
                              </span>
                            ))}
                            {tags.length > ROW_TAG_LIMIT && (
                              <span
                                className="pt-tag pt-tag-more"
                                title={tags.slice(ROW_TAG_LIMIT).join(", ")}
                              >
                                +{tags.length - ROW_TAG_LIMIT}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="col-meta">
                      {topic ? (
                        <span className="admin-topic" style={{ color }}>
                          {topic}
                        </span>
                      ) : (
                        <span className="admin-topic empty">—</span>
                      )}
                    </td>
                    <td className="col-meta">
                      <span className="admin-date">{formatListDate(p.date)}</span>
                    </td>
                    <td className="col-meta col-meta--end">
                      <span className="admin-date">{p.reading_min} min</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
