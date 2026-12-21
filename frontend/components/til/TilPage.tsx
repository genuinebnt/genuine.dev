import type { CSSProperties } from "react";
import type { TilNote } from "../../lib/til";
import type { TopicLabel } from "../series/topicLabel";
import { TilBrowser } from "./TilBrowser";
import EmptyState from "../ui/EmptyState";

/** "Short notes, between posts" (Extras board): a dated feed of notes that don't need a full post. */
export function TilPage({ notes, topics, name }: { notes: TilNote[]; topics: Record<string, TopicLabel>; name: string }) {
  return (
    <div className="ly-page">
      <section className="fd">
        <div className="k-eyebrow" style={{ "--c": "var(--acc)" } as CSSProperties}>
          <span className="dot" />
          {name}
        </div>
        <h1>Short notes, between posts</h1>
        {notes.length === 0 ? (
          <EmptyState title="No notes yet" text="Small things learned along the way land here, without needing a full post." />
        ) : (
          <TilBrowser notes={notes} topics={topics} />
        )}
      </section>
    </div>
  );
}
