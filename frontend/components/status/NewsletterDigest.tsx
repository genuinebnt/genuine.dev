"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { setNewsletterDigest, type TopicsResult } from "../../lib/newsletter";
import { FOLLOW_EMAIL_HREF } from "../../lib/navigation";
import { StatusCentre, StatusIcon } from "./StatusCentre";

/** The page an email footer's "digest instead" / "every post as it's published" link opens: it switches the subscription as it loads. */
export function NewsletterDigest({ token, mode }: { token: string; mode: "on" | "off" }) {
  const [result, setResult] = useState<TopicsResult | "working">("working");

  useEffect(() => {
    let cancelled = false;
    void setNewsletterDigest(token, mode).then((next) => !cancelled && setResult(next));
    return () => {
      cancelled = true;
    };
  }, [token, mode]);

  switch (result) {
    case "working":
      return (
        <StatusCentre tone="var(--grn)" title="One moment…">
          <p role="status">Updating what you get.</p>
        </StatusCentre>
      );
    case "done":
      return (
        <StatusCentre
          tone="var(--grn)"
          icon={<StatusIcon glyph="tick" draw />}
          title={mode === "on" ? "You'll get the digest." : "You'll get every post as it's published."}
        >
          <p>
            {mode === "on"
              ? "One email for the period instead of one per post. Every email still has a one-click unsubscribe."
              : "A new post reaches you the moment it goes up, and the digest stops."}
          </p>
          <div className="st-row">
            <Link className="k-btn ghost" href={`/newsletter/digest/${encodeURIComponent(token)}/${mode === "on" ? "off" : "on"}`}>
              {mode === "on" ? "Back to every post" : "Switch to the digest"}
            </Link>
          </div>
        </StatusCentre>
      );
    case "unknown":
      return (
        <StatusCentre fault="closed" tone="var(--warn)" icon={<StatusIcon glyph="clock" />} title="That link doesn't work.">
          <p>It may be from an address that has since unsubscribed, or the digest may be switched off.</p>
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
