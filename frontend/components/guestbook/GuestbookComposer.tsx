"use client";

import { useState, type CSSProperties, type FormEvent } from "react";
import { avatarColor, initials } from "../../lib/avatar";
import { areaProps, fieldProps } from "../../lib/fieldKinds";
import { leaveGuestbookNote, leaveNoteProblem, MAX_REPLY as MAX_NOTE, type PendingNote } from "../../lib/guestbook";
import ErrorNote from "../ui/ErrorNote";

/** Ways to begin; each only changes the prompt on the empty page. */
const STARTERS = [
  { label: "What brought you here", prompt: "What brought you here?" },
  { label: "A question", prompt: "What would you like to ask?" },
  { label: "Something to fix", prompt: "What looks wrong, and where?" },
];

/** The page you sign: the note is typed as it will read, with your monogram beside your name. */
export function GuestbookComposer({ onSent }: { onSent: (note: PendingNote) => void }) {
  const [starter, setStarter] = useState(0);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSending(true);
    const result = await leaveGuestbookNote({ name, email: String(data.get("email") ?? ""), body, website: String(data.get("website") ?? "") });
    setSending(false);
    setProblem(leaveNoteProblem(result));
    if (result.kind === "sent") {
      onSent({ name: name.trim(), body: body.trim(), sent: new Date().toISOString() });
      setBody("");
      setSent(true);
    }
  }

  return (
    <form className="gb-form" onSubmit={onSubmit}>
      <p className="xt-label">
        <span className="dot" />
        Your page
      </p>
      <div className="gb-starts" role="group" aria-label="Start from">
        {STARTERS.map((option, index) => (
          <button key={option.label} type="button" className={index === starter ? "k-chip sm on" : "k-chip sm"} aria-pressed={index === starter} onClick={() => setStarter(index)}>
            {option.label}
          </button>
        ))}
      </div>
      <textarea
        {...areaProps("text")}
        className="gb-sheet"
        name="body"
        aria-label="Note"
        rows={4}
        maxLength={MAX_NOTE}
        placeholder={STARTERS[starter].prompt}
        value={body}
        onChange={(event) => {
          setBody(event.target.value);
          setSent(false);
        }}
        required
      />
      <div className="gb-signature">
        <span className="gb-mono" style={{ "--m": name.trim() ? avatarColor(name.trim()) : "var(--dim)" } as CSSProperties} aria-hidden>
          {name.trim() ? initials(name) : "?"}
        </span>
        <input {...fieldProps("name")} className="gb-line" name="name" type="text" aria-label="Name" maxLength={80} placeholder="Your name" value={name} onChange={(event) => setName(event.target.value)} required />
      </div>
      <input {...fieldProps("email")} className="gb-line gb-email" name="email" type="email" aria-label="Email, optional" placeholder="Email, optional" />
      <p className="xt-meta gb-email-why">Never shown. Only so I can reply.</p>
      <input {...fieldProps("honeypot")} className="gb-hp" name="website" type="text" tabIndex={-1} aria-hidden />
      <div className="gb-send">
        <span className="gb-count" style={{ "--p": body.length / MAX_NOTE } as CSSProperties}>
          <i aria-hidden />
          {body.length} / {MAX_NOTE}
        </span>
        <button className="k-btn go" type="submit" disabled={sending}>
          Sign the book
        </button>
      </div>
      {problem ? (
        <ErrorNote>{problem}</ErrorNote>
      ) : (
        <p className="k-help ok" role="status">
          {sent ? "Thanks. It shows once I have read it." : ""}
        </p>
      )}
    </form>
  );
}
