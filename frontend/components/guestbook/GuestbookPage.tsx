import type { CSSProperties } from "react";
import type { GuestbookNote } from "../../lib/guestbook";
import { GuestbookForm } from "./GuestbookForm";
import EmptyState from "../ui/EmptyState";

/** "Say hello" (Community board): a short form, then the notes the owner has read and approved. */
export function GuestbookPage({ notes, name }: { notes: GuestbookNote[]; name: string }) {
  return (
    <div className="ly-page">
      <div className="gb">
        <div className="k-eyebrow" style={{ "--c": "var(--acc)" } as CSSProperties}>
          <span className="dot" />
          {name}
        </div>
        <h1>Say hello</h1>
        <p className="gb-lede">Leave a short note. I read each one before it appears here.</p>
        <GuestbookForm />
        <div className="k-sech">
          <span className="t">Notes</span>
          <span className="rule" />
        </div>
        {notes.length === 0 ? (
          <EmptyState title="No notes yet" text="Be the first to say hello." />
        ) : (
          <div className="ly-pn gb-list">
            {notes.map((note) => (
              <article key={note.id} className="gb-note">
                <header>
                  <b>{note.name}</b>
                  <time>{note.date}</time>
                </header>
                <p>{note.body}</p>
                {note.reply && (
                  <div className="gb-reply">
                    <header>
                      <b>Reply</b>
                      <time>{note.reply.date}</time>
                    </header>
                    <p>{note.reply.body}</p>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
