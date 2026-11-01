"use client";

import { useState } from "react";
import { subscribeToNewsletter } from "../../lib/newsletter";

/** The footer's subscribe field (`#subscribe`, the header CTA's target). */
export function NewsletterForm() {
  const [message, setMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setSending(true);
    setMessage(await subscribeToNewsletter(String(data.get("email")), String(data.get("website") ?? "")));
    setSending(false);
  }

  return (
    <div className="ft2-nl-wrap">
      <form className="ft2-nl" id="subscribe" onSubmit={onSubmit}>
        <label className="ft2-sr" htmlFor="ft-email">
          Email
        </label>
        <input className="hp-field" name="website" type="text" tabIndex={-1} autoComplete="off" aria-hidden />
        <input id="ft-email" name="email" type="email" placeholder="you@company.com" required />
        <button className="ft2-btn" type="submit" disabled={sending}>
          Subscribe
        </button>
      </form>
      {message && (
        <p className="ft2-msg" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
