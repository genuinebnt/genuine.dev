import type { CSSProperties } from "react";
import type { GuestbookNote } from "../../lib/guestbook";
import { GuestbookForm } from "./GuestbookForm";

/** "Say hello" (Community board): a short form, then the notes the owner has read and approved. */
export function GuestbookPage({ notes }: { notes: GuestbookNote[] }) {
  return (
    <div className="ly-page">
      <section className="fd gb">
        <div className="k-eyebrow" style={{ "--c": "var(--acc)" } as CSSProperties}>
          <span className="dot" />
          Guestbook
        </div>
        <h1>Say hello</h1>
        <p className="gb-lede">Leave a short note. I read each one before it appears here.</p>
        <GuestbookForm />
        <div className="k-sech">
          <span className="t">Notes</span>
          <span className="rule" />
        </div>
        {notes.length === 0 ? (
          <div className="k-empty">
            <h4>No notes yet</h4>
            <p>Be the first to say hello.</p>
          </div>
        ) : (
          <div className="ly-pn gb-list">
            {notes.map((note) => (
              <article key={note.id} className="gb-note">
                <header>
                  <b>{note.name}</b>
                  <time>{note.date}</time>
                </header>
                <p>{note.body}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
