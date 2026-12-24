"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { formatDay, monthName } from "../../lib/dates";
import { motionIsReduced } from "../../lib/motion";
import { usePhone } from "../../lib/phone";
import { plural } from "../../lib/plural";
import { filterTils, inWeek, noteWeeks, tilTopics, type TilNote } from "../../lib/til";
import { deriveTopic } from "../../lib/topic";
import { CopyLink } from "../extras/CopyLink";
import { Fold } from "../extras/Fold";
import { PageSearch } from "../extras/PageSearch";
import { useOneOpen } from "../extras/useOneOpen";
import { PostBody } from "../post/PostBody";
import { labelFor, type TopicLabel } from "../series/topicLabel";
import EmptyState from "../ui/EmptyState";
import ScrollStrip from "../ui/ScrollStrip";
import TopicChip from "../ui/TopicChip";

/**
 * The short notes (docs/redesign board 53): a strip of the last 26 weeks, a search, and one note
 * open in place. `today` is the server's day, so the strip draws the same on both sides.
 */
export function NoteList({ notes, topics, today }: { notes: TilNote[]; topics: Record<string, TopicLabel>; today: string }) {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const { open, setOpen, toggle } = useOneOpen(notes[0]?.slug ?? null);
  const phone = usePhone();
  // A note's text is set up (diagrams, previews) the first time it is opened, and then kept.
  const [read, setRead] = useState(() => new Set(notes.slice(0, 1).map((note) => note.slug)));
  if (open && !read.has(open)) setRead(new Set(read).add(open));

  const weeks = useMemo(() => noteWeeks(notes, today), [notes, today]);
  const week = weeks.find((entry) => entry.from === picked) ?? null;
  const chips = useMemo(() => tilTopics(notes), [notes]);
  const shown = useMemo(() => filterTils(notes, topic, query).filter((note) => !week || inWeek(note.date, week)), [notes, topic, query, week]);
  const suggestions = useMemo(() => notes.map((note) => ({ value: note.title })), [notes]);

  useEffect(() => {
    const openFromHash = () => {
      const slug = decodeURIComponent(window.location.hash.slice(1));
      if (!notes.some((note) => note.slug === slug)) return;
      setOpen(slug);
      requestAnimationFrame(() => document.getElementById(slug)?.scrollIntoView({ block: "center", behavior: motionIsReduced() ? "instant" : "smooth" }));
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [notes, setOpen]);

  if (notes.length === 0) return <EmptyState title="No notes yet" query="til" text="Small things learned along the way land here, without needing a full post." />;

  return (
    <>
      <div className="xt-tools">
        <div className="sn-weeks" role={phone ? "img" : "group"} aria-label="Notes by week" data-picked={week ? "" : undefined}>
          {weeks.map((entry) => {
            const label = `${plural(entry.count, "note")}, ${formatDay(entry.from)} to ${formatDay(entry.to)}`;
            const height = entry.count > 0 ? ({ "--h": `${Math.min(6 + entry.count * 8, 46)}px` } as CSSProperties) : undefined;
            // Twenty-six bars are too narrow for a finger, so on a phone the strip is only a picture.
            if (entry.count === 0 || phone) return <i key={entry.from} data-on={entry.count > 0 ? "" : undefined} style={height} aria-hidden />;
            return (
              <button
                key={entry.from}
                type="button"
                data-on=""
                data-tip={label}
                aria-label={label}
                aria-pressed={picked === entry.from}
                style={height}
                onClick={() => setPicked(picked === entry.from ? null : entry.from)}
              />
            );
          })}
        </div>
        <span className="xt-meta">{weeks.length} weeks</span>
        <PageSearch label="Search notes" value={query} onChange={setQuery} items={suggestions} recentScope="til" />
      </div>
      {chips.length > 1 && (
        <ScrollStrip className="sn-topics" label="Topic" selected={topic}>
          <TopicChip label="All" color="var(--fg)" selected={topic === null} onClick={() => setTopic(null)} />
          {chips.map((chip) => (
            <TopicChip
              key={chip.key}
              label={labelFor(topics, chip.key).label}
              color={labelFor(topics, chip.key).color}
              selected={topic === chip.key}
              onClick={() => setTopic(topic === chip.key ? null : chip.key)}
            />
          ))}
        </ScrollStrip>
      )}
      {shown.length === 0 ? (
        <EmptyState title="No notes match" text="Try fewer words, or clear the week and topic." />
      ) : (
        <div className="xt-panel">
          {shown.map((note) => {
            const isOpen = open === note.slug;
            const key = deriveTopic(note.metadata);
            const [, month, day] = (note.date ?? "").slice(0, 10).split("-").map(Number);
            return (
              <article key={note.slug} id={note.slug} className="xt-row sn-note" data-open={isOpen ? "" : undefined}>
                <p className="sn-day">
                  {note.date && (
                    <>
                      <b>{day}</b> <span>{monthName(month, "short")}</span>
                    </>
                  )}
                </p>
                <div className="sn-main">
                  <h2>
                    <button type="button" aria-expanded={isOpen} onClick={(event) => toggle(note.slug, event.currentTarget)}>
                      <span className="sn-title">{note.title}</span>
                      {note.summary && (
                        <span className="sn-peek" aria-hidden={isOpen}>
                          {note.summary}
                        </span>
                      )}
                    </button>
                  </h2>
                  <Fold open={isOpen}>
                    <div className="xt-body">
                      <div className="sn-text">{read.has(note.slug) && <PostBody lede={null} html={note.body_html} />}</div>
                      <p className="xt-meta sn-foot">
                        {key && <span>{labelFor(topics, key).label}</span>}
                        <span>{note.reading_min} min</span>
                        <Link href={`/til/${note.slug}`}>Its own page</Link>
                        <CopyLink href={`/til/${note.slug}`} label="Copy link" name={`to ${note.title}`} />
                      </p>
                    </div>
                  </Fold>
                  {note.grew_into && (
                    <Link className="sn-grew" href={`/writing/${note.grew_into.slug}`}>
                      Grew into a post: {note.grew_into.title}
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
