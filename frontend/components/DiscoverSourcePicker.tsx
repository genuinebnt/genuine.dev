"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { GraphNode } from "../lib/api";
import { topicColor } from "../lib/topic";

const KIND_LABELS: Record<string, string> = {
  post: "Articles",
  project: "Projects",
  wiki: "Wiki",
};

/** Singular form, for the per-row meta line. */
const KIND_SINGULAR: Record<string, string> = {
  post: "article",
  project: "project",
  wiki: "wiki",
};

/** Articles first — it's what most visitors arrive looking for. */
const KIND_ORDER = ["post", "project", "wiki"];

/**
 * The left rail: every published page, as the thing Discover searches *from*.
 *
 * A persistent list rather than a dropdown, because choosing the source is the
 * page's main verb — burying it behind a click would make the default look
 * like the only option. Filtered client-side: a few dozen titles is a small
 * payload, and a round trip per keystroke would be slower than the typing.
 */
export default function DiscoverSourcePicker({
  pages,
  current,
  k,
  mode,
}: {
  pages: GraphNode[];
  current: string;
  k: number;
  /** Carried into every link so picking a page keeps the mode you were in. */
  mode?: "neighbours" | "path";
}) {
  const modeQuery = mode === "path" ? "&mode=path" : "";
  const router = useRouter();
  const [query, setQuery] = useState("");

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matches = needle
      ? pages.filter(
          (page) =>
            page.title.toLowerCase().includes(needle) ||
            page.slug.includes(needle) ||
            page.topic.includes(needle),
        )
      : pages;

    return KIND_ORDER.map((kind) => ({
      kind,
      label: KIND_LABELS[kind] ?? kind,
      pages: matches
        .filter((page) => page.kind === kind)
        .sort((a, b) => a.title.localeCompare(b.title)),
    })).filter((group) => group.pages.length > 0);
  }, [pages, query]);

  const total = groups.reduce((sum, group) => sum + group.pages.length, 0);

  return (
    <aside className="disc-rail" aria-label="Choose a page to discover from">
      <div className="disc-rail-head">
        <div className="disc-rail-h">Discover from</div>
        <input
          type="text"
          className="disc-rail-input"
          placeholder="Filter pages…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setQuery("");
            const first = groups[0]?.pages[0];
            if (event.key === "Enter" && first) {
              router.push(`/discover?from=${encodeURIComponent(first.slug)}&k=${k}${modeQuery}`);
            }
          }}
          aria-label="Filter pages"
        />
      </div>

      <div className="disc-rail-list">
        {total === 0 ? (
          <p className="disc-rail-empty muted">No page matches that.</p>
        ) : (
          groups.map((group) => (
            <div key={group.kind} className="disc-rail-group">
              <div className="disc-rail-group-h">
                {group.label}
                <span className="disc-rail-count">{group.pages.length}</span>
              </div>
              {group.pages.map((page) => (
                <button
                  key={page.slug}
                  type="button"
                  aria-current={page.slug === current ? "true" : undefined}
                  className={`disc-rail-row${page.slug === current ? " is-active" : ""}`}
                  onClick={() =>
                    router.push(
                      `/discover?from=${encodeURIComponent(page.slug)}&k=${k}${modeQuery}`,
                    )
                  }
                >
                  <span className="disc-rail-top">
                    <span className="disc-rail-title">{page.title}</span>
                    <span className="disc-rail-meta">{page.reading_min} min</span>
                  </span>
                  <span className="disc-rail-bar">
                    <span
                      className="disc-rail-fill"
                      style={{ background: topicColor(page.topic || undefined) }}
                    />
                  </span>
                  {page.summary && <span className="disc-rail-why">{page.summary}</span>}
                  <span className="disc-rail-tags">
                    {page.topic && (
                      <span
                        className="disc-rail-topic"
                        style={{
                          color: topicColor(page.topic),
                          background: `color-mix(in srgb, ${topicColor(page.topic)} 16%, transparent)`,
                        }}
                      >
                        {page.topic}
                      </span>
                    )}
                    <span className="disc-rail-kind">
                      {KIND_SINGULAR[page.kind] ?? page.kind}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
