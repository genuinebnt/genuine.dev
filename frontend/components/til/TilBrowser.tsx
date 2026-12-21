"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Typeahead } from "../ui/Typeahead";
import EmptyState from "../ui/EmptyState";
import { deriveTopic } from "../../lib/topic";
import { filterTils, tilDay, tilDetail, tilTopics, type TilNote } from "../../lib/til";
import { labelFor, type TopicLabel } from "../series/topicLabel";

/** The notes with the shared search field and a chip per topic that has notes (board 31, M251). */
export function TilBrowser({ notes, topics }: { notes: TilNote[]; topics: Record<string, TopicLabel> }) {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const chips = useMemo(() => tilTopics(notes), [notes]);
  const shown = useMemo(() => filterTils(notes, topic, query), [notes, topic, query]);
  const suggestions = useMemo(() => notes.map((note) => ({ value: note.title })), [notes]);

  return (
    <>
      <div className="til-bar">
        <Typeahead className="k-inp" placeholder="Search notes" aria-label="Search notes" value={query} onChange={setQuery} items={suggestions} recentScope="til" />
        {chips.length > 1 && (
          <div className="k-chips" role="group" aria-label="Topic">
            <button type="button" className={`k-chip sm${topic === null ? " on" : ""}`} aria-pressed={topic === null} onClick={() => setTopic(null)}>
              all
            </button>
            {chips.map((chip) => (
              <button key={chip.key} type="button" className={`k-chip sm${topic === chip.key ? " on" : ""}`} aria-pressed={topic === chip.key} onClick={() => setTopic(topic === chip.key ? null : chip.key)}>
                {labelFor(topics, chip.key).label}
              </button>
            ))}
          </div>
        )}
      </div>
      {shown.length === 0 ? (
        <EmptyState title="No notes match" text="Try fewer words, or clear the topic." />
      ) : (
        <div className="ly-pn til-list">
          {shown.map((note) => {
            const key = deriveTopic(note.metadata);
            return (
              <div key={note.slug} className="til">
                <Link className="til-main" href={`/til/${note.slug}`}>
                  <span className="num">{tilDay(note.date)}</span>
                  <span>
                    <b>{note.title}</b>
                    <small>{tilDetail(note, key ? labelFor(topics, key).label : null)}</small>
                  </span>
                </Link>
                {note.grew_into && (
                  <Link className="til-grew" href={`/writing/${note.grew_into.slug}`} data-tip={note.grew_into.title}>
                    Grew into a post →
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
