"use client";

import Reflow from "../motion/Reflow";
import Link from "next/link";
import type { CSSProperties } from "react";
import { displayTitle } from "../../lib/displayTitle";
import { isNewPost } from "../../lib/home";
import type { PostItem } from "../../lib/api";
import { postPath } from "../../lib/cmsPages";
import { postStatus } from "../../lib/statusLabel";
import { deriveTopic } from "../../lib/topic";
import {
  formatHoursMinutes,
  groupByMonth,
  heatLevel,
  PER_PAGE,
  paginate,
  readPercent,
  readingStats,
  weeklyActivity,
  writingHref,
  type ReaderState,
  type WritingQuery,
} from "../../lib/writing";
import EmptyState from "../ui/EmptyState";
import ScrollStrip from "../ui/ScrollStrip";
import Sheet from "../ui/Sheet";
import StatusLabel from "../ui/StatusLabel";
import TopicChip from "../ui/TopicChip";
import TopicPill from "../ui/TopicPill";
import { Typeahead } from "../ui/Typeahead";
import { FILTER_GROUPS, activeFilterCount } from "./filters";
import { monthName } from "../../lib/dates";

/** "DECEMBER" for the newest post's year, "NOVEMBER 2025" for any other. */
function monthLabel(month: string, newestYear: string | undefined): string {
  const name = monthName(Number(month.slice(5, 7))).toUpperCase();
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
  pinned,
  rest,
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
  /** Pinned posts, shown above the others, which are `rest`. */
  pinned: PostItem[];
  rest: PostItem[];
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
  // A phone keeps adding to one list, so the address's page is how much of the list is out, not a slice of it. That makes a
  // page's address, Back and a visit without JavaScript all show the same thing.
  const page = paginate(rest, query.page);
  const left = page.total - page.to;
  const groups = groupByMonth(rest.slice(0, page.to));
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
        <ScrollStrip label="Topic" selected={query.topic}>
          <TopicChip label="All" color="var(--fg)" count={posts.length} selected={!query.topic} href={writingHref(query, { topic: null })} />
          {topicChips.map(({ key, count }) => (
            <TopicChip key={key} label={look(key).label} color={look(key).color} count={count} selected={query.topic === key} href={writingHref(query, { topic: key })} />
          ))}
        </ScrollStrip>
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
          {pinned.length > 0 && <MonthBlock label="Pinned" count={pinned.length} posts={pinned} look={look} reader={reader} now={now} />}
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
        <>
          <p className="wri-showing" role="status">
            Showing {page.to === 0 ? 0 : 1}–{page.to} of {page.total}
            {pinned.length > 0 ? ` · ${pinned.length} pinned above` : ""}
          </p>
          {left > 0 && <ShowMore href={writingHref(query, { page: page.page + 1 })} next={Math.min(PER_PAGE, left)} left={left} />}
        </>
      )}

      <YourReading history={reader.history} now={now} />
      <FilterSheet open={sheetOpen} query={query} shown={selected.length} onFilter={onFilter} onClose={() => onSheet(false)} />
    </div>
  );
}

/** The next page, added in place. Every post is already here, so only the address changes; the server is not asked. */
function ShowMore({ href, next, left }: { href: string; next: number; left: number }) {
  return (
    <Link
      className="k-btn wri-more"
      href={href}
      replace
      scroll={false}
      prefetch={false}
      onNavigate={(event) => {
        event.preventDefault();
        window.history.replaceState(null, "", href);
      }}
    >
      Show {next} more <span>{left} left</span>
    </Link>
  );
}

function MonthBlock({ label, count, posts, look, reader, now }: { label: string; count: number; posts: PostItem[]; look: (key: string) => Look; reader: ReaderState; now: Date | null }) {
  return (
    <section className="wri-mb">
      <div className="wri-mh" data-under-header>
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
            <Reflow key={post.slug}>
            <Link className="wri-r" href={postPath(post.slug)}>
              <b data-vt-title>{displayTitle(post.title)}</b>
              <span className="m">
                {topic && (
                  <TopicPill label={topic.label} color={topic.color} />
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
            </Reflow>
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
function FilterSheet({ open, query, shown, onFilter, onClose }: { open: boolean; query: WritingQuery; shown: number; onFilter: (patch: Partial<WritingQuery>) => void; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Filters" className="wri-filters">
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
    </Sheet>
  );
}
