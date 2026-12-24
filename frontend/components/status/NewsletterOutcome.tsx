"use client";

import { fieldProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useReducer, useState, type CSSProperties } from "react";
import type { PostItem } from "../../lib/api";
import { BROWSER_API } from "../../lib/apiBase";
import { postPath } from "../../lib/cmsPages";
import {
  checkInboxPath,
  slowDownPath,
  confirmSubscription,
  subscribeProblem,
  subscribeToNewsletter,
  unsubscribeFromNewsletter,
} from "../../lib/newsletter";
import { FOLLOW_EMAIL_HREF } from "../../lib/navigation";
import { forgetPromptAnswer, rememberSubscribed } from "../../lib/subscribePrompt";
import { topicColor, deriveTopic } from "../../lib/topic";
import { StatusCentre, StatusIcon } from "./StatusCentre";

type Outcome =
  | { kind: "working" }
  | { kind: "subscribed" }
  | { kind: "expired"; email: string }
  | { kind: "off-the-list" }
  | { kind: "unknown-link" }
  | { kind: "failed" };

type Props = { action: "confirm" | "unsubscribe"; token: string; latest: PostItem | null };

/** The page an email link opens: it acts as it loads, then says what happened. */
export function NewsletterOutcome({ action, token, latest }: Props) {
  const [outcome, settle] = useReducer((_: Outcome, next: Outcome) => next, { kind: "working" });

  useEffect(() => {
    let cancelled = false;
    const settleUnlessLeft = (next: Outcome) => !cancelled && settle(next);
    if (action === "confirm") {
      confirmSubscription(token).then((result) => {
        if (result.status === "confirmed") {
          rememberSubscribed();
          settleUnlessLeft({ kind: "subscribed" });
        }
        else if (result.status === "expired") settleUnlessLeft({ kind: "expired", email: result.email });
        else settleUnlessLeft({ kind: result.status === "unknown" ? "unknown-link" : "failed" });
      });
    } else {
      unsubscribeFromNewsletter(token).then((result) => {
        if (result === "removed") forgetPromptAnswer();
        settleUnlessLeft(result === "removed" ? { kind: "off-the-list" } : { kind: result === "unknown" ? "unknown-link" : "failed" });
      });
    }
    return () => {
      cancelled = true;
    };
  }, [action, token]);

  switch (outcome.kind) {
    case "working":
      return (
        <StatusCentre tone="var(--grn)" title="One moment…">
          <p role="status">{action === "confirm" ? "Confirming your subscription." : "Taking you off the list."}</p>
        </StatusCentre>
      );
    case "subscribed":
      return (
        <StatusCentre tone="var(--grn)" icon={<StatusIcon glyph="tick" draw />} title={<>You&rsquo;re <em className="rgb">subscribed.</em></>}>
          <p>New posts arrive about twice a month.{latest && " Here's the latest while you wait."}</p>
          {latest && <LatestPost post={latest} />}
        </StatusCentre>
      );
    case "off-the-list":
      return (
        <StatusCentre tone="var(--dim)" title="You're off the list.">
          <p>No more email, and your address is deleted. Feeds still work if you&rsquo;d rather read that way.</p>
          <div className="st-row">
            <a className="k-btn" href={`${BROWSER_API}/feed.xml`}>feed.xml</a>
            <a className="k-btn" href={`${BROWSER_API}/feed.json`}>feed.json</a>
            <Link className="k-btn ghost" href={FOLLOW_EMAIL_HREF}>Resubscribe</Link>
          </div>
        </StatusCentre>
      );
    case "expired":
      return <ExpiredLink email={outcome.email} />;
    case "unknown-link":
      return (
        <StatusCentre fault="closed" tone="var(--warn)" icon={<StatusIcon glyph="clock" />} title="That link doesn't work.">
          <p>It may have been used already, or copied with a character missing.</p>
          <div className="st-row">
            <Link className="k-btn go" href={FOLLOW_EMAIL_HREF}>Subscribe again</Link>
            <Link className="k-btn ghost" href="/">Home</Link>
          </div>
        </StatusCentre>
      );
    case "failed":
      return (
        <StatusCentre fault="broken" tone="var(--bad)" title="Something broke on our side.">
          <p>The server didn&rsquo;t answer. Nothing you did; open the link again in a moment.</p>
        </StatusCentre>
      );
  }
}

function LatestPost({ post }: { post: PostItem }) {
  return (
    <Link
      href={postPath(post.slug)}
      className="rail-row"
      style={{ "--c": topicColor(deriveTopic(post.metadata) || undefined), width: 380, maxWidth: "100%", margin: 0 } as CSSProperties}
    >
      <span className="rail-top">
        <span className="rail-t">{post.title}</span>
        <span className="rail-m">{post.reading_min} min</span>
      </span>
      {post.summary && <span className="rail-why">{post.summary}</span>}
    </Link>
  );
}

function ExpiredLink({ email }: { email: string }) {
  const router = useRouter();
  const [address, setAddress] = useState(email);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    const result = await subscribeToNewsletter(address, "");
    setSending(false);
    if (result.kind === "check_email") router.push(checkInboxPath(address));
    else if (result.kind === "rate_limited") router.push(slowDownPath(result.retryAfter));
    else setProblem(subscribeProblem(result));
  }

  return (
    <StatusCentre fault="closed" tone="var(--warn)" icon={<StatusIcon glyph="clock" />} title="That link has expired.">
      <p>Confirmation links last 24 hours. Send a fresh one.</p>
      <form className="st-form" onSubmit={send}>
        <input {...fieldProps("email")} type="email" required value={address} onChange={(e) => setAddress(e.target.value)} aria-label="Email" />
        <button className="k-btn go" type="submit" disabled={sending}>Send</button>
      </form>
      {problem && <span className="st-note" role="status">{problem}</span>}
    </StatusCentre>
  );
}
