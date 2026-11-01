"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { checkInboxPath, slowDownPath, subscribeProblem, subscribeToNewsletter } from "../../lib/newsletter";

/** The footer's subscribe field (`#subscribe`, the header CTA's target). */
export function NewsletterForm() {
  const router = useRouter();
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email"));
    setSending(true);
    const result = await subscribeToNewsletter(email, String(data.get("website") ?? ""));
    setSending(false);
    if (result.kind === "check_email") router.push(checkInboxPath(email));
    else if (result.kind === "rate_limited") router.push(slowDownPath(result.retryAfter));
    else setProblem(subscribeProblem(result));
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
      {problem && (
        <p className="ft2-msg" role="status">
          {problem}
        </p>
      )}
    </div>
  );
}
