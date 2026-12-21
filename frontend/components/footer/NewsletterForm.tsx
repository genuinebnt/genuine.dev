"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { checkInboxPath, slowDownPath, subscribeProblem, subscribeToNewsletter } from "../../lib/newsletter";

/**
 * A subscribe field. The footer's is `#subscribe`, the header CTA's target; another one on the
 * same page (Home with no posts yet) takes its own `id`.
 */
export function NewsletterForm({ id = "subscribe" }: { id?: string }) {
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
      <form className="ft2-nl" id={id} onSubmit={onSubmit}>
        <label className="ft2-sr" htmlFor={`${id}-email`}>
          Email
        </label>
        <input {...fieldProps("honeypot")} className="hp-field" name="website" type="text" tabIndex={-1} aria-hidden />
        <input {...fieldProps("email")} id={`${id}-email`} name="email" type="email" placeholder="you@company.com" required />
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
