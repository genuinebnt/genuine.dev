"use client";

import { fieldProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { READ_PERCENT, useReadHistory } from "../../lib/readHistory";
import {
  checkInboxPath,
  fetchDigestOffer,
  slowDownPath,
  subscribeProblem,
  subscribeToNewsletter,
  type DigestCadence,
} from "../../lib/newsletter";
import { promptIsHidden, rememberNotNow, rememberSubscribed } from "../../lib/subscribePrompt";

/**
 * The end-of-post subscribe card (docs/redesign board 40): in the flow after the end bar, never a popup. It is
 * not in the page until the reader has finished the post, and it stays away from a subscriber and for 30 days
 * after "Not now" (`lib/subscribePrompt`). It offers the digest only while the owner has one. The paragraph says
 * what the email is: the next part of the series when this post has one, else what every email carries.
 */
export function PostSubscribe({ slug, nextPart = null }: { slug: string; nextPart?: { title: string } | null }) {
  const router = useRouter();
  const history = useReadHistory();
  const finished = (history[slug]?.percent ?? 0) >= READ_PERCENT;
  // Hidden until storage has been read, so the server render and the first client render agree.
  const [answered, setAnswered] = useState(true);
  const [offer, setOffer] = useState<DigestCadence | null>(null);
  const [digest, setDigest] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setAnswered(promptIsHidden());
  }, []);

  const visible = finished && !answered;
  useEffect(() => {
    if (visible) void fetchDigestOffer().then(setOffer);
  }, [visible]);

  if (!visible) return null;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email"));
    setSending(true);
    const result = await subscribeToNewsletter(email, String(data.get("website") ?? ""), digest);
    setSending(false);
    if (result.kind === "check_email") {
      rememberSubscribed();
      router.push(checkInboxPath(email));
    } else if (result.kind === "rate_limited") router.push(slowDownPath(result.retryAfter));
    else {
      if (result.kind === "already_subscribed") rememberSubscribed();
      setProblem(subscribeProblem(result));
    }
  }

  return (
    <section className="ly-pn nlp" aria-label="Subscribe">
      <h5 className="ly-pnh">
        <span>{nextPart ? "Get the next part by email" : "Get the next one"}</span>
        <button
          type="button"
          onClick={() => {
            rememberNotNow();
            setAnswered(true);
          }}
        >
          Not now
        </button>
      </h5>
      <p className="nlp-t">
        {nextPart ? (
          <>
            One email for each new part. Next up: <b>“{nextPart.title}”</b>.
          </>
        ) : (
          "One email when a new post goes up, with its title, a short summary and one link."
        )}{" "}
        No tracking pixels, leave in one click.
      </p>
      {offer && (
        <div className="k-seg nlp-seg" role="radiogroup" aria-label="How often">
          <button type="button" role="radio" aria-checked={!digest} className={digest ? "" : "on"} onClick={() => setDigest(false)}>
            Every post
          </button>
          <button type="button" role="radio" aria-checked={digest} className={digest ? "on" : ""} onClick={() => setDigest(true)}>
            {offer === "weekly" ? "Weekly digest" : "Monthly digest"}
          </button>
        </div>
      )}
      <form className="ft2-nl nlp-form" onSubmit={onSubmit}>
        <label className="ft2-sr" htmlFor="post-subscribe-email">
          Email
        </label>
        <input {...fieldProps("honeypot")} className="hp-field" name="website" type="text" tabIndex={-1} aria-hidden />
        <input {...fieldProps("email")} id="post-subscribe-email" name="email" type="email" placeholder="you@company.com" required />
        <button className="ft2-btn" type="submit" disabled={sending}>
          Subscribe
        </button>
      </form>
      {problem && (
        <p className="ft2-msg" role="status">
          {problem}
        </p>
      )}
      <p className="nlp-f">
        <Link href="/feeds">RSS instead</Link> · <Link href="/newsletter">Past emails</Link>
      </p>
    </section>
  );
}
