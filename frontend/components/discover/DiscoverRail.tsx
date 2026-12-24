"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { graphNodeSuggestions } from "../../lib/search/suggestSources";
import { Typeahead } from "../ui/Typeahead";
import type { GraphNode } from "../../lib/api";
import { discoverHref, type DiscoverState } from "../../lib/discover";
import { PageRow } from "../explore/PageRow";
import { FestivalLayer } from "../FestivalLayer";

const GROUPS = [
  { kind: "post", label: "Articles" },
  { kind: "wiki", label: "Wiki" },
];

/**
 * The left rail: every published page, as the thing Discover searches *from*.
 *
 * A persistent list rather than a dropdown, because choosing the source is the
 * page's main verb. Filtered client-side: a few dozen titles is a small
 * payload, and a round trip per keystroke would be slower than the typing.
 */
export default function DiscoverRail({
  pages,
  current,
  state,
}: {
  /** `null` when the page list failed to load. */
  pages: GraphNode[] | null;
  current: string | undefined;
  state: DiscoverState;
}) {
  const [filter, setFilter] = useState("");
  const suggestions = useMemo(() => graphNodeSuggestions(pages ?? []), [pages]);

  const groups = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const matches = (pages ?? []).filter(
      (page) =>
        !needle ||
        page.title.toLowerCase().includes(needle) ||
        page.slug.includes(needle) ||
        page.topic.includes(needle),
    );
    return GROUPS.map((group) => ({
      ...group,
      pages: matches
        .filter((page) => page.kind === group.kind)
        .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "", "en")),
    })).filter((group) => group.pages.length > 0);
  }, [pages, filter]);

  return (
    <aside className="ly-lp rail" data-panel="left" aria-label="Choose a page to discover from">
      <div className="rail-head">
        <div className="rail-h">Discover from</div>
        <Typeahead
          className="rail-in"
          placeholder="Filter pages…"
          aria-label="Filter pages"
          value={filter}
          onChange={setFilter}
          items={suggestions}
          recentScope="discover"
          onKeyDown={(event) => event.key === "Escape" && setFilter("")}
        />
      </div>
      <div className="rail-list">
        {pages === null ? (
          <p className="k-cap">
            The page list didn&apos;t load. <Link href={discoverHref(state)}>Try again</Link>
          </p>
        ) : (
          groups.length === 0 && <p className="k-cap">No page matches that.</p>
        )}
        {groups.map((group) => (
          <div key={group.kind} className="rail-g">
            <div className="rail-gh">
              <span>{group.label}</span>
              <span>{group.pages.length}</span>
            </div>
            {group.pages.map((page, index) => (
              <PageRow
                key={page.slug}
                node={page}
                href={discoverHref(state, { from: page.slug, question: undefined })}
                scroll={false}
                on={page.slug === current}
                index={index}
              />
            ))}
          </div>
        ))}
        <FestivalLayer />
      </div>
    </aside>
  );
}
