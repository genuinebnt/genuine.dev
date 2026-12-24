"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { FestivalLayer } from "../FestivalLayer";
import { avatarColor, initials } from "../../lib/avatar";
import { formatDay, formatMonth, twoDigits } from "../../lib/dates";
import { notesByMonth, readPending, stillWaiting, writePending, type GuestbookNote, type PendingNote } from "../../lib/guestbook";
import { usePhone } from "../../lib/phone";
import Sheet from "../ui/Sheet";
import { GuestbookComposer } from "./GuestbookComposer";

function Note({ note }: { note: GuestbookNote }) {
  return (
    <article className="gb-note">
      <span className="gb-mono" style={{ "--m": avatarColor(note.name) } as CSSProperties} aria-hidden>
        {initials(note.name)}
      </span>
      <div>
        <header>
          <b>{note.name}</b>
          <time dateTime={note.date}>{formatDay(note.date)}</time>
        </header>
        <p>{note.body}</p>
        {note.reply && (
          <div className="gb-reply">
            <header>
              <b>My reply</b>
              <time dateTime={note.reply.date}>{formatDay(note.reply.date)}</time>
            </header>
            <p>{note.reply.body}</p>
          </div>
        )}
      </div>
    </article>
  );
}

/**
 * The guestbook (docs/redesign board 53): the page you write on, beside the book of notes by
 * month. A note you have sent shows in the book, to you only, until it is published.
 */
export function GuestbookBoard({ notes }: { notes: GuestbookNote[] }) {
  const [pending, setPending] = useState<PendingNote[]>([]);
  const [signing, setSigning] = useState(false);
  const phone = usePhone();

  useEffect(() => {
    const waiting = stillWaiting(readPending(), notes, new Date());
    writePending(waiting);
    // Only the browser knows what it sent, so this arrives after the server's markup.
    setPending(waiting);
  }, [notes]);

  const onSent = (note: PendingNote) => {
    const waiting = [note, ...pending];
    writePending(waiting);
    setPending(waiting);
    setSigning(false);
  };

  const months = notesByMonth(notes, pending[0]?.sent);
  const composer = <GuestbookComposer onSent={onSent} />;
  const isBlank = months.length === 0;
  const sign = (className: string) => (
    <button className={className} type="button" onClick={() => setSigning(true)}>
      Sign the book
    </button>
  );

  return (
    <div className="gb-grid">
      {!phone && (
        <div className="xt-panel gb-pad">
          {composer}
          <FestivalLayer />
        </div>
      )}
      <div className="xt-panel gb-book">
        {isBlank && (
          <div className="gb-blank">
            <b aria-hidden data-n="01" />
            <p>No notes yet. The first page is yours.</p>
            {phone && sign("k-btn go")}
          </div>
        )}
        {months.map((entry, index) => (
          <section key={entry.key} className="gb-month" aria-label={formatMonth(entry.year, entry.month)}>
            <p className="gb-when" aria-hidden>
              <b>{twoDigits(entry.month)}</b>
              <span>{formatMonth(entry.year, entry.month, "short")}</span>
            </p>
            <div>
              {index === 0 &&
                pending.map((note) => (
                  <div key={note.sent} className="gb-pending">
                    <p className="xt-meta">Your note · waiting for me to read it · only you see this</p>
                    <p>{note.body}</p>
                  </div>
                ))}
              {entry.notes.map((note) => (
                <Note key={note.id} note={note} />
              ))}
            </div>
          </section>
        ))}
      </div>
      {phone && (
        <>
          {!isBlank && sign("k-btn go gb-sign-fab")}
          <Sheet open={signing} onClose={() => setSigning(false)} title="Sign the book">
            {composer}
          </Sheet>
        </>
      )}
    </div>
  );
}
