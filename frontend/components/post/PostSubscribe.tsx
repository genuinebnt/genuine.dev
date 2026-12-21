"use client";

import { fieldProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  checkInboxPath,
  fetchDigestOffer,
  slowDownPath,
  subscribeProblem,
  subscribeToNewsletter,
  type DigestCadence,
} from "../../lib/newsletter";

const STORAGE_KEY = "subscribe-prompt";

/** Whether this browser already answered the prompt: `"hidden"` after "Not now" or a sign-up. */
function answered(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "hidden";
  } catch {
    return false;
  }
}

function remember() {
  try {
    window.localStorage.setItem(STORAGE_KEY, "hidden");
  } catch {
    // Private mode: the prompt returns on the next post, which is acceptable.
  }
}

/**
 * The end-of-post subscribe prompt (docs/redesign `Post`): in the flow after the end bar, never a popup.
 * "Not now", or subscribing, hides it on this browser. It offers the digest only while the owner has one.
 * A preview line says what the email is (M88): the next part of the series when this post has one, else what every email carries.
 */
export function PostSubscribe({ nextPart = null }: { nextPart?: { title: string } | null }) {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [offer, setOffer] = useState<DigestCadence | null>(null);
  const [digest, setDigest] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (answered()) return;
    setVisible(true);
    void fetchDigestOffer().then(setOffer);
  }, []);

  if (!visible) return null;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email"));
    setSending(true);
    const result = await subscribeToNewsletter(email, String(data.get("website") ?? ""), digest);
    setSending(false);
    if (result.kind === "check_email") {
      remember();
      router.push(checkInboxPath(email));
    } else if (result.kind === "rate_limited") router.push(slowDownPath(result.retryAfter));
    else setProblem(subscribeProblem(result));
  }

  return (
    <section className="ly-pn nlp" aria-label="Subscribe">
      <h5 className="ly-pnh">
        <span>{nextPart ? "Get the next part by email" : "Get the next one"}</span>
        <button
          type="button"
          onClick={() => {
            remember();
            setVisible(false);
          }}
        >
          Not now
        </button>
      </h5>
      <p className="nlp-t">One email when a new post goes up. No tracking pixels, leave in one click.</p>
      <p className="nlp-pv">{nextPart ? <>Next up: “{nextPart.title}”</> : "Each email: the post’s title, a short summary and one link."}</p>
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
