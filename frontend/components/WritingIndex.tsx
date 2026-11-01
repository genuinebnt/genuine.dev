"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { PostItem } from "../lib/api";
import { searchSite, type SearchItem } from "../lib/api";
import { SearchResults } from "./SearchResults";
import { LinkGraphCard } from "./LinkGraphCard";
import { docBreadcrumb } from "../lib/breadcrumb";
import { deriveTopic, topicCssClass, topicColor, TOPIC_KEYS } from "../lib/topic";
import { postSeries } from "../lib/metadata";
import { groupSeries, seriesSlug } from "../lib/series";
import {
  WRITING_PAGE_SIZE,
  clampPage,
  paginateSlice,
  parsePageParam,
} from "../lib/pagination";
import { readViewMode, writeViewMode, type ViewMode } from "../lib/viewMode";
import Pagination from "./ui/Pagination";
import ContentRowBars from "./ui/ContentRowBars";
import ListTableHead from "./ui/ListTableHead";
import { PageHeader } from "./ui/PageHeader";
import { FilterChipRow } from "./ui/FilterChipRow";
import { WideSearch } from "./ui/WideSearch";
import { ViewToggle } from "./ui/ViewToggle";
import { ArticleGridCard } from "./ArticleGridCard";
import { postPath } from "../lib/cmsPages";

function formatListDate(dateStr: string | null): string {
  if (!dateStr) return "";
  try {
    return new Date(dateStr).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
}

function isNew(dateStr: string | null): boolean {
  if (!dateStr) return false;
  try {
    return Date.now() - new Date(dateStr).getTime() < 14 * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

interface Props {
  initialPosts: PostItem[];
}

/** Facets shown before the row collapses into "+N more" — the mockup's row is
 *  one line, which is the whole point of it. */
const FACET_LIMIT = 6;

type SortMode = "newest" | "oldest" | "quick" | "long" | "az" | "za" | "topic";

const SORT_OPTIONS: { id: SortMode; label: string }[] = [
  { id: "newest", label: "newest" },
  { id: "oldest", label: "oldest" },
  { id: "quick", label: "quickest read" },
  { id: "long", label: "longest read" },
  { id: "az", label: "A–Z" },
  { id: "za", label: "Z–A" },
  { id: "topic", label: "topic" },
];

export default function WritingIndex({ initialPosts }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const skipFilterReset = useRef(true);
  const [q, setQ] = useState("");
  const [searchResults, setSearchResults] = useState<SearchItem[] | null>(null);
  // Which result the link-graph panel is centred on. Null follows the top hit,
  // so the panel is populated the moment results land rather than on first hover.
  const [focusedHit, setFocusedHit] = useState<string | null>(null);
  const [activeTopic, setActiveTopic] = useState<string | null>(null);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [sort, setSort] = useState<SortMode>("newest");
  // Starts at "grid" (matching the server-rendered markup) and is corrected
  // from localStorage after mount — reading it synchronously in the initial
  // render would mismatch server/client output and break hydration.
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  useEffect(() => {
    setViewMode(readViewMode("blog"));
    const onUpdate = () => setViewMode(readViewMode("blog"));
    window.addEventListener("view-mode-updated", onUpdate);
    return () => window.removeEventListener("view-mode-updated", onUpdate);
  }, []);

  function changeViewMode(mode: ViewMode) {
    setViewMode(mode);
    writeViewMode("blog", mode);
  }

  /**
   * One filter row, not two. A post has exactly one topic and any number of tags,
   * but a reader scanning the header doesn't think in those terms — they think
   * "show me the rust ones". So both axes are ranked together by how many posts
   * carry them and rendered as a single row; a facet that is a topic filters by
   * topic, and the rest filter by tag. Ties fall back to alphabetical so the
   * order is stable between renders.
   */
  const facets = useMemo(() => {
    const topicCount = new Map<string, number>();
    const tagCount = new Map<string, number>();
    initialPosts.forEach((post) => {
      const topic = deriveTopic(post.metadata as Record<string, unknown> | undefined);
      if (topic) topicCount.set(topic, (topicCount.get(topic) ?? 0) + 1);
      (post.metadata?.tags as string[] | undefined)?.forEach((tag) =>
        tagCount.set(tag, (tagCount.get(tag) ?? 0) + 1),
      );
    });

    const merged = new Map<string, { name: string; count: number; isTopic: boolean }>();
    topicCount.forEach((count, name) => merged.set(name, { name, count, isTopic: true }));
    tagCount.forEach((count, name) => {
      // A name that is both keeps its topic identity: topic is the stronger
      // filter, and showing "rust" twice would be the noise this row removes.
      if (!merged.has(name)) merged.set(name, { name, count, isTopic: false });
    });

    return [...merged.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [initialPosts]);


  // slug → highest authored part number, so "Part 3/8" stays correct even when a
  // middle part is missing (deleted, or still a draft) rather than reading "Part 8/7".
  const seriesTotals = useMemo(() => {
    const totals = new Map<string, number>();
    groupSeries(initialPosts).forEach((s) =>
      totals.set(s.slug, s.parts.reduce((max, p) => Math.max(max, p.part), 0)),
    );
    return totals;
  }, [initialPosts]);

  async function onSearch(value: string) {
    setQ(value);
    setFocusedHit(null);
    if (!value.trim()) { setSearchResults(null); return; }
    try { setSearchResults((await searchSite(value)).text); } catch { setSearchResults([]); }
  }

  useEffect(() => {
    const topic = searchParams.get("topic");
    const tag = searchParams.get("tag");
    const query = searchParams.get("q");
    if (topic) setActiveTopic(topic);
    if (tag) setActiveTag(tag);
    if (query) void onSearch(query);
   
  }, [searchParams]);

  const basePosts = searchResults ?? initialPosts;
  const filtered = basePosts.filter((p) => {
    if (activeTopic) {
      const t = deriveTopic(p.metadata as Record<string, unknown> | undefined);
      if (t !== activeTopic) return false;
    }
    if (activeTag) {
      const tags = (p.metadata?.tags as string[] | undefined) ?? [];
      if (!tags.includes(activeTag)) return false;
    }
    return true;
  });

  /** Selecting a facet clears the other axis — two filters at once is a state the
   *  single row can't show, so it shouldn't be a state you can reach from it. */
  function toggleFacet(name: string | null, isTopic: boolean) {
    if (name === null) {
      setActiveTopic(null);
      setActiveTag(null);
      return;
    }
    setActiveTopic(isTopic ? name : null);
    setActiveTag(isTopic ? null : name);
  }

  const sorted = [...filtered].sort((a, b) => {
    switch (sort) {
      case "quick":
        return a.reading_min - b.reading_min;
      case "long":
        return b.reading_min - a.reading_min;
      case "az":
        return a.title.localeCompare(b.title);
      case "za":
        return b.title.localeCompare(a.title);
      case "topic": {
        const ta = deriveTopic(a.metadata as Record<string, unknown> | undefined) ?? "";
        const tb = deriveTopic(b.metadata as Record<string, unknown> | undefined) ?? "";
        return ta.localeCompare(tb) || a.title.localeCompare(b.title);
      }
      case "oldest": {
        const da = a.date ? new Date(a.date).getTime() : 0;
        const db = b.date ? new Date(b.date).getTime() : 0;
        return da - db;
      }
      case "newest":
      default: {
        const da = a.date ? new Date(a.date).getTime() : 0;
        const db = b.date ? new Date(b.date).getTime() : 0;
        return db - da;
      }
    }
  });

  // The panel centres on the top hit until the reader moves to another result.
  const graphSlug =
    focusedHit ?? ((sorted[0] as SearchItem | undefined)?.slug ?? null);

  const page = parsePageParam(searchParams.get("page"));
  const pagedPosts = useMemo(
    () => paginateSlice(sorted, page, WRITING_PAGE_SIZE),
    [sorted, page],
  );

  function goToPage(next: number) {
    const clamped = clampPage(next, sorted.length, WRITING_PAGE_SIZE);
    const params = new URLSearchParams(searchParams.toString());
    if (clamped <= 1) params.delete("page");
    else params.set("page", String(clamped));
    const qs = params.toString();
    router.replace(qs ? `/writing?${qs}` : "/writing", { scroll: false });
  }

  useEffect(() => {
    if (skipFilterReset.current) {
      skipFilterReset.current = false;
      return;
    }
    const params = new URLSearchParams(window.location.search);
    params.delete("page");
    const qs = params.toString();
    router.replace(qs ? `/writing?${qs}` : "/writing", { scroll: false });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTopic, activeTag, sort, q]);

  // Grouped table rows: year dividers for date sorts (the original behavior),
  // topic dividers when explicitly sorting by topic, and one flat ungrouped
  // list for the other criteria (reading time, title) where a divider
  // wouldn't correspond to anything meaningful.
  const groupedRows = useMemo((): { label: string | null; posts: PostItem[] }[] => {
    if (sort === "newest" || sort === "oldest") {
      const map = new Map<number, PostItem[]>();
      pagedPosts.forEach((p) => {
        const yr = p.date ? new Date(p.date).getFullYear() : 0;
        if (!map.has(yr)) map.set(yr, []);
        map.get(yr)!.push(p);
      });
      return [...map.entries()]
        .sort(([a], [b]) => (sort === "newest" ? b - a : a - b))
        .map(([yr, posts]) => ({ label: String(yr), posts }));
    }
    if (sort === "topic") {
      const map = new Map<string, PostItem[]>();
      pagedPosts.forEach((p) => {
        const t = deriveTopic(p.metadata as Record<string, unknown> | undefined) || "untagged";
        if (!map.has(t)) map.set(t, []);
        map.get(t)!.push(p);
      });
      return [...map.entries()].map(([topic, posts]) => ({ label: topic, posts }));
    }
    return [{ label: null, posts: pagedPosts }];
  }, [pagedPosts, sort]);

  return (
    <div className="wri-shell">
      <div className="list-page-top">
        <PageHeader eyebrow="Articles" title="All posts" />

        <WideSearch
          value={q}
          onChange={onSearch}
          placeholder="search posts, tags, code…"
          label="Search posts"
        />

        <FilterChipRow
          items={[
            { key: null as string | null, label: "all", count: initialPosts.length },
            ...facets.slice(0, FACET_LIMIT).map((f) => ({ key: f.name, label: f.name, count: f.count })),
          ]}
          active={activeTopic ?? activeTag}
          onToggle={(next) =>
            toggleFacet(next, next === null ? false : (facets.find((f) => f.name === next)?.isTopic ?? false))
          }
          overflow={facets.slice(FACET_LIMIT).map((f) => ({ key: f.name, label: f.name, count: f.count }))}
        />
      </div>

      <div className={`post-col${viewMode === "grid" && !searchResults ? " post-col--grid" : ""}`}>
        <div className="pc-header">
          <span className="pc-count">
            <span>{sorted.length}</span> {searchResults ? "results" : "posts"}
          </span>
          <span className="pc-sp" />
          <div className="sort-opts">
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`sort-opt${sort === opt.id ? " sel" : ""}`}
                aria-pressed={sort === opt.id}
                onClick={() => setSort(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {/* The view toggle switches how the *index* reads; a result list has
              one shape, because the excerpt is the point of it. */}
          {!searchResults && <ViewToggle mode={viewMode} onChange={changeViewMode} />}
        </div>

        {searchResults ? (
          // Results answer "what matched"; the graph card beside them answers
          // "what is the top match near", using the same edges `/graph` draws.
          <div className="post-list">
            <div className="search-state">
              <div className="results-col">
                <SearchResults
                  hits={sorted as SearchItem[]}
                  query={q}
                  focusedSlug={graphSlug}
                  onFocusHit={setFocusedHit}
                />
              </div>
              <LinkGraphCard slug={graphSlug} />
            </div>
          </div>
        ) : viewMode === "grid" ? (
          <div className="post-list post-list--grid">
            <div className="feat-grid">
              {pagedPosts.map((p) => {
                const series = postSeries(p.metadata as Record<string, unknown> | undefined);
                const seriesTotal = series ? seriesTotals.get(seriesSlug(series.name)) : undefined;
                return <ArticleGridCard key={p.slug} post={p} seriesTotal={seriesTotal} />;
              })}
            </div>
            {sorted.length === 0 && (
              <div style={{ padding: "24px 16px", color: "var(--dim)", fontFamily: "var(--mono)", fontSize: "12px" }}>
                No posts found.
              </div>
            )}
          </div>
        ) : (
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
                {groupedRows.map(({ label, posts }) => (
                  <Fragment key={label ?? "flat"}>
                    {label !== null && (
                      <tr className="year-row">
                        <td colSpan={4}>
                          <div className="year-row-inner">
                            <span className="yr-label">{label}</span>
                            <span className="yr-line" />
                            <span className="yr-count">{posts.length} posts</span>
                          </div>
                        </td>
                      </tr>
                    )}
                    {posts.map((p) => {
                      const topic = deriveTopic(p.metadata as Record<string, unknown> | undefined);
                      const cssClass = topicCssClass(topic);
                      const color = topicColor(topic);
                      const tags = (p.metadata?.tags as string[] | undefined) ?? [];
                      return (
                        <tr
                          key={p.slug}
                          className="public-table-row"
                          style={{ "--item-acc": color } as CSSProperties}
                          onClick={() => router.push(postPath(p.slug))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              router.push(postPath(p.slug));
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
                                <Link
                                        href={postPath(p.slug)}
                                        className="pt-title pt-title-link"
                                        onClick={(e) => e.stopPropagation()}
                                >
                                        {p.title}
                                </Link>
                                {isNew(p.date) && <span className="new-badge">new</span>}
                                {(() => {
                                  const series = postSeries(p.metadata as Record<string, unknown> | undefined);
                                  if (!series) return null;
                                  const slug = seriesSlug(series.name);
                                  const total = seriesTotals.get(slug);
                                  return (
                                    <Link
                                      href={`/series/${slug}`}
                                      className="series-pill"
                                      title={series.name}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      Part {series.part}
                                      {total ? `/${total}` : ""}
                                    </Link>
                                  );
                                })()}
                              </div>
                              <div className="pt-slug">{docBreadcrumb("articles", p.slug, topic)}</div>
                              {p.summary && <div className="pt-summary">{p.summary}</div>}
                              {tags.length > 0 && (
                                <div className="pt-tags">
                                  {tags.map((t) => (
                                    <span key={t} className="pt-tag">
                                      {t}
                                    </span>
                                  ))}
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
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          {sorted.length === 0 && (
            <div style={{ padding: "24px 16px", color: "var(--dim)", fontFamily: "var(--mono)", fontSize: "12px" }}>
              No posts found.
            </div>
          )}
        </div>
        )}

        <Pagination
          className="wri-pagination"
          page={page}
          totalItems={sorted.length}
          pageSize={WRITING_PAGE_SIZE}
          onPageChange={goToPage}
        />
      </div>
    </div>
  );
}
