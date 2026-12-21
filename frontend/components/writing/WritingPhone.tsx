"use client";

import Link from "next/link";
import { useEffect, useRef, type CSSProperties } from "react";
import { useLayer } from "../../hooks/useLayer";
import { isNewPost } from "../../lib/home";
import type { PostItem } from "../../lib/api";
import { postPath } from "../../lib/cmsPages";
import { postStatus } from "../../lib/statusLabel";
import { deriveTopic } from "../../lib/topic";
import {
  formatHoursMinutes,
  groupByMonth,
  heatLevel,
  readPercent,
  readingStats,
  weeklyActivity,
  writingHref,
  type Page,
  type ReaderState,
  type WritingQuery,
} from "../../lib/writing";
import EmptyState from "../ui/EmptyState";
import StatusLabel from "../ui/StatusLabel";
import { Typeahead } from "../ui/Typeahead";
import { useFocusTrap } from "../ui/useFocusTrap";
import { FILTER_GROUPS, activeFilterCount } from "./filters";

const monthName = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });

/** "DECEMBER" for the newest post's year, "NOVEMBER 2025" for any other. */
function monthLabel(month: string, newestYear: string | undefined): string {
  const name = monthName.format(new Date(`${month}-01T00:00:00Z`)).toUpperCase();
  return month.slice(0, 4) === newestYear ? name : `${name} ${month.slice(0, 4)}`;
}

type Look = { key: string; label: string; color: string };

/**
 * The Articles page on a phone (Refresh board 11, "B improved"): the title with three big numbers, a find field,
 * topic chips with a Filters button, then the posts as rows under sticky month headers, and "Your reading" below.
 */
export function ArticlesPhone({
  posts,
  selected,
  leading,
  page,
  query,
  reader,
  look,
  topicChips,
  text,
  onText,
  suggestions,
  now,
  sheetOpen,
  onSheet,
  onFilter,
}: {
  posts: PostItem[];
  selected: PostItem[];
  /** Pinned posts, shown above the first page. */
  leading: PostItem[];
  page: Page<PostItem>;
  query: WritingQuery;
  reader: ReaderState;
  look: (key: string) => Look;
  topicChips: { key: string; count: number }[];
  text: string;
  onText: (value: string) => void;
  suggestions: Parameters<typeof Typeahead>[0]["items"];
  /** Null until the page has mounted: "new" and the weeks depend on the visitor's own clock. */
  now: Date | null;
  sheetOpen: boolean;
  onSheet: (open: boolean) => void;
  onFilter: (patch: Partial<WritingQuery>) => void;
}) {
  const stats = readingStats(posts, reader.history);
  const filters = activeFilterCount(query);
  // The month header counts every match, not only the ones on this page.
  const monthTotals = new Map<string, number>();
  for (const post of selected) {
    const month = post.date?.slice(0, 7) ?? "undated";
    monthTotals.set(month, (monthTotals.get(month) ?? 0) + 1);
  }
  const groups = groupByMonth(page.items);
  const newestYear = posts.map((post) => post.date).sort().at(-1)?.slice(0, 4);

  return (
    <div className="wri-ph">
      <div className="wri-ph-h">
        <h1>
          All <em>articles.</em>
        </h1>
        <div className="wri-big">
          <span>
            <b>{stats.posts}</b>posts
          </span>
          <span>
            <b>{stats.read}</b>read
          </span>
          <span>
            <b>{formatHoursMinutes(stats.readMinutes)}</b>reading
          </span>
        </div>
      </div>

      <label className="wri-find">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 14 14" />
        </svg>
        <Typeahead
          value={text}
          onChange={onText}
          items={suggestions}
          recentScope="writing"
          placeholder="Find posts"
          aria-label="Find posts"
        />
        {text === "" && <span className="ask" aria-hidden="true">Ask later ✦</span>}
      </label>

      <div className="wri-chiprow">
        <div className="wri-chips" role="group" aria-label="Topic">
          <Link className={`wri-chip${query.topic ? "" : " on"}`} href={writingHref(query, { topic: null })} aria-current={query.topic ? undefined : "true"}>
            All {posts.length}
          </Link>
          {topicChips.map(({ key, count }) => (
            <Link
              key={key}
              className={`wri-chip${query.topic === key ? " on" : ""}`}
              href={writingHref(query, { topic: key })}
              aria-current={query.topic === key ? "true" : undefined}
              style={{ "--c": look(key).color } as CSSProperties}
            >
              <i />
              {look(key).label} {count}
            </Link>
          ))}
        </div>
        <button className="wri-fbtn" type="button" aria-label={filters > 0 ? `Filters, ${filters} on` : "Filters"} aria-haspopup="dialog" aria-expanded={sheetOpen} onClick={() => onSheet(true)}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="M2 4.5h12M4.5 8h7M7 11.5h2" />
          </svg>
          {filters > 0 && <u aria-hidden="true" />}
        </button>
      </div>

      {selected.length === 0 ? (
        <EmptyState
          title={posts.length === 0 ? "Nothing published yet" : "No posts match these filters"}
          text={posts.length === 0 ? "Posts show up here as soon as the first one is published." : "Try a different topic or clear the filters."}
          action={
            posts.length > 0 ? (
              <Link className="k-btn xs" href="/writing">
                Clear all
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="wri-months-ph">
          {leading.length > 0 && <MonthBlock label="Pinned" count={leading.length} posts={leading} look={look} reader={reader} now={now} />}
          {groups.map(({ month, posts: monthPosts }) => (
            <MonthBlock
              key={month}
              label={month === "undated" ? "UNDATED" : monthLabel(month, newestYear)}
              count={monthTotals.get(month) ?? monthPosts.length}
              posts={monthPosts}
              look={look}
              reader={reader}
              now={now}
            />
          ))}
        </div>
      )}

      {selected.length > 0 && (
        <p className="wri-showing">
          Showing {page.from}–{page.to} of {page.total}
          {leading.length > 0 ? ` · ${leading.length} pinned above` : ""}
        </p>
      )}

      <YourReading history={reader.history} now={now} />
      {sheetOpen && (
        <FilterSheet query={query} shown={selected.length} onFilter={onFilter} onClose={() => onSheet(false)} />
      )}
    </div>
  );
}

function MonthBlock({ label, count, posts, look, reader, now }: { label: string; count: number; posts: PostItem[]; look: (key: string) => Look; reader: ReaderState; now: Date | null }) {
  return (
    <section className="wri-mb">
      <div className="wri-mh">
        {label}
        <span>
          {count} {count === 1 ? "post" : "posts"}
        </span>
      </div>
      <div className="wri-rows">
        {posts.map((post) => {
          const topicKey = deriveTopic(post.metadata);
          const topic = topicKey ? look(topicKey) : null;
          const percent = reader.history[post.slug] ? readPercent(reader.history, post.slug) : null;
          const status = postStatus(percent, now !== null && isNewPost(post.date, now));
          return (
            <Link key={post.slug} className="wri-r" href={postPath(post.slug)}>
              <b>{post.title}</b>
              <span className="m">
                {topic && (
                  <span className="k-tp" style={{ "--c": topic.color } as CSSProperties}>
                    {topic.label}
                  </span>
                )}
                <span>{post.reading_min} min</span>
                {status && (
                  <span className="k">
                    <StatusLabel kind={status.kind} percent={status.percent} />
                  </span>
                )}
              </span>
              {status?.kind === "progress" && <span className="pb" style={{ "--w": `${status.percent}%` } as CSSProperties} />}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/** The reader's own weeks, one cell per week for half a year, shaded by how many posts they opened. */
function YourReading({ history, now }: { history: ReaderState["history"]; now: Date | null }) {
  const weeks = weeklyActivity(Object.values(history).map((entry) => entry.updatedAt), now ?? new Date(0));
  return (
    <section className="wri-yr" aria-label="Your reading">
      <div className="h">
        <span>Your reading</span>
        <span>{weeks.length} weeks</span>
      </div>
      <div className="heat" aria-hidden="true">
        {weeks.map((count, i) => (
          <i key={i} className={heatLevel(count) > 0 ? `l${heatLevel(count)}` : undefined} />
        ))}
      </div>
    </section>
  );
}

/** Minutes, read state, kind and sort in one sheet: the controls the desktop bar spreads over two rows. */
export function FilterSheet({ query, shown, onFilter, onClose }: { query: WritingQuery; shown: number; onFilter: (patch: Partial<WritingQuery>) => void; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useFocusTrap(root);
  useLayer(true, onClose);
  // Focus moves into the sheet when it opens and back to the button that opened it when it closes.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    root.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, []);
  return (
    <>
      <div className="wri-scrim" onClick={onClose} aria-hidden="true" />
      <div className="wri-sheet" role="dialog" aria-modal="true" aria-label="Filters" tabIndex={-1} ref={root}>
        <span className="grab" aria-hidden="true" />
        {FILTER_GROUPS.map((group) => (
          <fieldset key={group.name} className="grp">
            <legend>{group.name}</legend>
            <div className="opts">
              {group.options.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={query[group.key] === value ? "on" : undefined}
                  aria-pressed={query[group.key] === value}
                  onClick={() => onFilter({ [group.key]: value } as Partial<WritingQuery>)}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="acts">
          <button className="k-btn" type="button" onClick={() => onFilter({ state: "all", length: "any", kind: "all", sort: "newest" })}>
            Reset
          </button>
          <button className="k-btn go" type="button" onClick={onClose}>
            Show {shown} {shown === 1 ? "post" : "posts"}
          </button>
        </div>
      </div>
    </>
  );
}
