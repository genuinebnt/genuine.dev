import Link from "next/link";
import type { CSSProperties } from "react";
import type { PostItem } from "../../lib/api";
import { tilDay, tilDetail } from "../../lib/til";
import { deriveTopic } from "../../lib/topic";
import { labelFor, type TopicLabel } from "../series/topicLabel";

/** "Short notes, between posts" (Extras board): a dated feed of notes that don't need a full post. */
export function TilPage({ notes, topics }: { notes: PostItem[]; topics: Record<string, TopicLabel> }) {
  return (
    <div className="ly-page">
      <section className="fd">
        <div className="k-eyebrow" style={{ "--c": "var(--acc)" } as CSSProperties}>
          <span className="dot" />
          TIL
        </div>
        <h1>Short notes, between posts</h1>
        {notes.length === 0 ? (
          <div className="k-empty">
            <h4>No notes yet</h4>
            <p>Small things learned along the way land here, without needing a full post.</p>
          </div>
        ) : (
          <div className="ly-pn til-list">
            {notes.map((note) => {
              const topic = deriveTopic(note.metadata);
              return (
                <Link key={note.slug} className="til" href={`/til/${note.slug}`}>
                  <span className="num">{tilDay(note.date)}</span>
                  <span>
                    <b>{note.title}</b>
                    <small>{tilDetail(note, topic ? labelFor(topics, topic).label : null)}</small>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
