"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { setNewsletterTopics, type TopicsResult } from "../../lib/newsletter";
import { FOLLOW_EMAIL_HREF } from "../../lib/navigation";
import { topicColor } from "../../lib/topic";
import { StatusCentre, StatusIcon } from "./StatusCentre";

/** `web-security` → `Web security`, as the email's "<Topic> posts only" link reads. */
const topicLabel = (topic: string) => {
  const words = topic.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The page a new-post email's "<Topic> posts only" link opens: it narrows the subscription as it loads. */
export function NewsletterTopics({ token, topic }: { token: string; topic: string }) {
  const [result, setResult] = useState<TopicsResult | "working">("working");

  useEffect(() => {
    let cancelled = false;
    void setNewsletterTopics(token, topic).then((next) => !cancelled && setResult(next));
    return () => {
      cancelled = true;
    };
  }, [token, topic]);

  const everything = topic === "all";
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
          tone={everything ? "var(--grn)" : topicColor(topic)}
          icon={<StatusIcon glyph="tick" draw />}
          title={everything ? "You'll get every post again." : <>Only <em className="rgb">{topicLabel(topic)}</em> posts from now on.</>}
        >
          {everything ? (
            <p>New posts on any topic will reach you again.</p>
          ) : (
            <>
              <p>Other topics stop reaching your inbox. Every email still has a one-click unsubscribe.</p>
              <div className="st-row">
                <Link className="k-btn ghost" href={`/newsletter/topics/${encodeURIComponent(token)}/all`}>
                  Get every post again
                </Link>
              </div>
            </>
          )}
        </StatusCentre>
      );
    case "unknown":
      return (
        <StatusCentre fault="closed" tone="var(--warn)" icon={<StatusIcon glyph="clock" />} title="That link doesn't work.">
          <p>It may be from an address that has since unsubscribed, or copied with a character missing.</p>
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
