"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { checkInboxPath, followSeries, slowDownPath, subscribeProblem, subscribeToNewsletter } from "../../lib/newsletter";

/**
 * An email field and its button. On its own it asks for every post; `digest` asks for one email with everything new instead, and
 * `series` for the new parts of one series only. Each one on a page takes its own `id`.
 */
export function NewsletterForm({ id = "subscribe", digest = false, series }: { id?: string; digest?: boolean; series?: { slug: string; name: string } }) {
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // What was said about one choice says nothing about the next.
  const choice = `${digest} ${series?.slug ?? ""}`;
  const [noteFor, setNoteFor] = useState(choice);
  if (noteFor !== choice) {
    setNoteFor(choice);
    setNote(null);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email"));
    const website = String(data.get("website") ?? "");
    setSending(true);
    const result = series ? await followSeries(email, series.slug, website) : await subscribeToNewsletter(email, website, digest);
    setSending(false);
    if (result.kind === "check_email") router.push(checkInboxPath(email));
    else if (result.kind === "rate_limited") router.push(slowDownPath(result.retryAfter));
    else if (result.kind === "following") setNote(`Done. New parts of ${series?.name} come to ${email}.`);
    else setNote(subscribeProblem(result));
  }

  return (
    <div className="ft2-nl-wrap">
      <form className="ft2-nl" id={id} onSubmit={onSubmit}>
        <label className="k-spoken" htmlFor={`${id}-email`}>
          Email
        </label>
        <input {...fieldProps("honeypot")} className="hp-field" name="website" type="text" tabIndex={-1} aria-hidden />
        <input {...fieldProps("email")} id={`${id}-email`} name="email" type="email" placeholder="you@company.com" required />
        <button className="ft2-btn" type="submit" disabled={sending}>
          Subscribe
        </button>
      </form>
      {note && (
        <p className="ft2-msg" role="status">
          {note}
        </p>
      )}
    </div>
  );
}
