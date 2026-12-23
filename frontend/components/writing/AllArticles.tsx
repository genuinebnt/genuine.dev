"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { PostItem } from "../../lib/api";
import { leaveSheetFor } from "../../lib/jumpTo";
import { motionIsReduced } from "../../lib/motion";
import { filterWords, postGroups, showsEverything, yearsOfPosts, type PostGroup, type YearOfPosts } from "../../lib/phoneArticles";
import { deriveTopic } from "../../lib/topic";
import type { RankedTopic } from "../../lib/topicPage";
import { READ_PERCENT } from "../../lib/readPercent";
import { DEFAULT_QUERY, readPercent, selectPosts, VIEWS, type ReaderState, type View, type WritingQuery } from "../../lib/writing";
import Reflow from "../motion/Reflow";
import { PageHead, ReadRing } from "../phone/PageHead";
import { LeadPost, PostCard, PostRow, PostTick, type PhonePost } from "../phone/PostParts";
import EmptyState from "../ui/EmptyState";
import IconButton from "../ui/IconButton";
import Sheet from "../ui/Sheet";
import { FILTER_GROUPS } from "./filters";

const DRAWN_AS: Record<View, { name: string; icon: string }> = {
  list: { name: "List", icon: "M3 4.3h10M3 8h10M3 11.7h10" },
  grid: { name: "Cards", icon: "M4.2 3h7.6A1.2 1.2 0 0 1 13 4.2v4.1a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 8.300V4.200A1.2 1.2 0 0 1 4.2 3zM3 12.400h10" },
  time: { name: "Timeline", icon: "M4 2.700v10.600M4 5h.01M4 10.700h.01M7.7 5h5.600M7.7 10.700h5.6" },
};

const countOf = (n: number) => `${n} ${n === 1 ? "post" : "posts"}`;

/**
 * Every article (Refresh board 55): the newest one large, then the others under their months, each with its summary and its drawing.
 * One button holds all the filters, three more change how the list is drawn, and a bar under the tabs says which month is on screen
 * and jumps to another.
 */
export function AllArticles({
  posts,
  query,
  reader,
  describe,
  topics,
  tagNote,
  onFilter,
}: {
  posts: PostItem[];
  query: WritingQuery;
  reader: ReaderState;
  describe: (post: PostItem) => PhonePost;
  topics: RankedTopic[];
  tagNote?: string;
  onFilter: (patch: Partial<WritingQuery>) => void;
}) {
  const [sheet, setSheet] = useState<"filter" | "months" | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const shown = selectPosts(posts, query, reader);
  const groups = postGroups(shown, query.sort);
  const topic = topics.find((entry) => entry.key === query.topic);
  const base = topic ? posts.filter((post) => deriveTopic(post.metadata) === query.topic) : posts;
  const read = base.filter((post) => readPercent(reader.history, post.slug) >= READ_PERCENT).length;
  const plain = showsEverything(query);
  const byDate = query.sort === "newest" || query.sort === "oldest";
  const years = byDate ? yearsOfPosts(shown) : [];
  const lead = plain && query.view === "list" ? shown[0] : null;
  const clear = () => onFilter({ ...DEFAULT_QUERY, view: query.view });

  const jump = (key: string) => {
    const go = () => list.current?.querySelector(`[data-month="${key}"]`)?.scrollIntoView({ behavior: motionIsReduced() ? "instant" : "smooth", block: "start" });
    if (sheet) leaveSheetFor(go);
    else go();
    setSheet(null);
  };

  return (
    <>
      <PageHead
        note={
          <>
            <p className="pa-mono">
              {read} of {base.length} read
            </p>
            {tagNote && <p>{tagNote}</p>}
          </>
        }
        aside={<ReadRing read={read} of={base.length} color={topic?.color} />}
      >
        {topic ? (
          <span style={{ color: topic.color }}>{topic.label}.</span>
        ) : (
          <>
            All <em className="rgb">articles.</em>
          </>
        )}
      </PageHead>

      <div className="pa-tools">
        <span className="pa-filter" data-on={plain ? undefined : ""}>
          <button type="button" aria-label={`Filter and sort: ${filterWords(query)}`} aria-haspopup="dialog" aria-expanded={sheet === "filter"} onClick={() => setSheet("filter")}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="M2.7 4.700h10.600M4.7 8h6.600M6.7 11.300h2.6" />
            </svg>
            <span>{filterWords(query)}</span>
          </button>
          {!plain && (
            <IconButton label="Show all posts" size="lg" onClick={clear}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </IconButton>
          )}
        </span>
        <span className="pa-views" role="group" aria-label="Layout">
          {VIEWS.map((view) => (
            <button key={view} type="button" aria-label={DRAWN_AS[view].name} aria-pressed={query.view === view} onClick={() => onFilter({ view })}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={DRAWN_AS[view].icon} />
              </svg>
            </button>
          ))}
        </span>
      </div>

      <div className="pa-list" ref={list}>
        {byDate && <MonthBar list={list} groups={groups} onOpen={() => setSheet("months")} open={sheet === "months"} />}
        {shown.length === 0 && (
          <EmptyState
            title={posts.length === 0 ? "Nothing published yet" : query.state === "saved" ? "Nothing saved yet" : "No posts match these filters"}
            text={posts.length === 0 ? "Posts show up here as soon as the first one is published." : query.state === "saved" ? "The bookmark in an article keeps it here." : "Try a different topic or clear the filters."}
            action={
              posts.length > 0 ? (
                <button type="button" className="k-btn" onClick={clear}>
                  Show all posts
                </button>
              ) : undefined
            }
          />
        )}
        {query.view === "time" && years.map((year) => <Year key={year.year} year={year} onJump={jump} />)}
        {lead && <LeadPost item={describe(lead)} />}
        {groups.map((group) => {
          const own = group.posts.filter((post) => post !== lead);
          return (
            <section key={group.key} className="pa-group" data-view={query.view}>
              <div className="pa-month" data-month={group.key}>
                <h2>{group.name}</h2>
                <span>{countOf(group.posts.length)}</span>
              </div>
              {own.map((post) => (
                <Reflow key={post.slug}>
                  {query.view === "grid" ? <PostCard item={describe(post)} /> : query.view === "time" ? <PostTick item={describe(post)} /> : <PostRow item={describe(post)} topicSaid={Boolean(topic)} />}
                </Reflow>
              ))}
            </section>
          );
        })}
      </div>

      <FilterSheet open={sheet === "filter"} onClose={() => setSheet(null)} query={query} shown={shown.length} topics={topics} onFilter={onFilter} />
      <Sheet open={sheet === "months"} onClose={() => setSheet(null)} title="Jump to a month">
        {years.map((year) => (
          <div key={year.year} className="pa-jump">
            <h3>{year.year}</h3>
            <Months months={year.months} onJump={jump} />
          </div>
        ))}
      </Sheet>
    </>
  );
}

/** A year's twelve months, each as strong as the number of posts in it. */
function Months({ months, onJump }: { months: YearOfPosts["months"]; onJump: (key: string) => void }) {
  const most = Math.max(1, ...months.map(({ count }) => count));
  return (
    <div className="pa-months">
      {months.map(({ key, name, count }) => (
        <button key={key} type="button" disabled={count === 0} aria-label={`${name}, ${countOf(count)}`} style={{ "--h": count / most } as CSSProperties} onClick={() => onJump(key)}>
          <i aria-hidden="true" />
          <b aria-hidden="true">{count || ""}</b>
          <span aria-hidden="true">
            {name[0]}
            <em>{name.slice(1, 3)}</em>
          </span>
        </button>
      ))}
    </div>
  );
}

function Year({ year, onJump }: { year: YearOfPosts; onJump: (key: string) => void }) {
  return (
    <div className="pa-year">
      <b>{year.year}</b>
      <span>{countOf(year.total)}</span>
      <Months months={year.months} onJump={onJump} />
    </div>
  );
}

/** Under the tabs once the first month has passed them: the month on screen. A tap opens the sheet that jumps to another. */
function MonthBar({ list, groups, onOpen, open }: { list: RefObject<HTMLDivElement | null>; groups: PostGroup[]; onOpen: () => void; open: boolean }) {
  const bar = useRef<HTMLButtonElement>(null);
  const [passed, setPassed] = useState<string | null>(null);
  const keys = groups.map(({ key }) => key).join(" ");
  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      const top = list.current?.getBoundingClientRect().top ?? 0;
      // Until the list has gone up under the header, the bar still lies at its beginning, over the first month's own heading.
      if (top >= (bar.current?.parentElement?.getBoundingClientRect().top ?? 0)) return setPassed(null);
      const edge = bar.current?.getBoundingClientRect().bottom ?? 0;
      const heads = [...(list.current?.querySelectorAll<HTMLElement>(".pa-month") ?? [])];
      // A month is on screen from the moment its name reaches the bar, so its own heading is never seen under another month's.
      setPassed(heads.filter((head) => (head.firstElementChild ?? head).getBoundingClientRect().top < edge).at(-1)?.dataset.month ?? null);
    };
    const later = () => {
      if (!frame) frame = requestAnimationFrame(look);
    };
    look();
    window.addEventListener("scroll", later, { passive: true });
    return () => {
      window.removeEventListener("scroll", later);
      cancelAnimationFrame(frame);
    };
  }, [list, keys]);
  const group = groups.find(({ key }) => key === passed) ?? groups[0];
  if (!group) return null;
  const on = passed !== null;
  return (
    <div className="pa-where" data-under-header>
      <button ref={bar} type="button" data-on={on || undefined} inert={!on} aria-haspopup="dialog" aria-expanded={open} aria-label={`${group.name}, ${countOf(group.posts.length)}. Jump to a month`} onClick={onOpen}>
        <b>{group.name}</b>
        <span>{countOf(group.posts.length)}</span>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m4 6 4 4 4-4" />
        </svg>
      </button>
    </div>
  );
}

/** Everything that narrows or orders the list, in one sheet. The list behind it changes with each choice. */
function FilterSheet({ open, onClose, query, shown, topics, onFilter }: { open: boolean; onClose: () => void; query: WritingQuery; shown: number; topics: RankedTopic[]; onFilter: (patch: Partial<WritingQuery>) => void }) {
  const choice = (key: string, on: boolean, patch: Partial<WritingQuery>, label: string, color?: string) => (
    <button key={key} type="button" aria-pressed={on} onClick={() => onFilter(patch)} style={color ? ({ "--c": color } as CSSProperties) : undefined}>
      {color && <i aria-hidden="true" />}
      {label}
    </button>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Filter and sort">
      <div className="pa-choices" role="group" aria-label="Topic">
        <span>Topic</span>
        <div>
          {choice("", query.topic === null, { topic: null }, "All")}
          {topics.map((topic) => choice(topic.key, query.topic === topic.key, { topic: topic.key }, `${topic.label} ${topic.count}`, topic.color))}
        </div>
      </div>
      {FILTER_GROUPS.map((group) => (
        <div key={group.key} className="pa-choices" role="group" aria-label={group.name}>
          <span>{group.name}</span>
          <div>{group.options.map(([value, label]) => choice(value, query[group.key] === value, { [group.key]: value }, label))}</div>
        </div>
      ))}
      <div className="pa-done">
        <button type="button" className="k-btn go" onClick={onClose}>
          Show {countOf(shown)}
        </button>
      </div>
    </Sheet>
  );
}
