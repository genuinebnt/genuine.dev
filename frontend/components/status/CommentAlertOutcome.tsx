"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { answerCommentAlert } from "../../lib/api";
import { StatusCentre, StatusIcon } from "./StatusCentre";

type Outcome = "working" | "done" | "unknown" | "failed";

/** The page a reply-alert mail's link opens (board 31, M250): it acts as it loads, then says what happened. */
export function CommentAlertOutcome({ action, token }: { action: "confirm" | "stop"; token: string }) {
  const [outcome, setOutcome] = useState<Outcome>("working");

  useEffect(() => {
    let cancelled = false;
    answerCommentAlert(token, action)
      .then((known) => !cancelled && setOutcome(known ? "done" : "unknown"))
      .catch(() => !cancelled && setOutcome("failed"));
    return () => {
      cancelled = true;
    };
  }, [action, token]);

  if (outcome === "working") {
    return (
      <StatusCentre tone="var(--grn)" title="One moment…">
        <p role="status">{action === "confirm" ? "Turning on reply alerts." : "Turning off reply alerts."}</p>
      </StatusCentre>
    );
  }
  if (outcome === "done") {
    return action === "confirm" ? (
      <StatusCentre tone="var(--grn)" icon={<StatusIcon glyph="tick" draw />} title={<>You&rsquo;ll hear about <em className="rgb">replies.</em></>}>
        <p>One email when someone answers your comment, each with a link to stop them.</p>
      </StatusCentre>
    ) : (
      <StatusCentre tone="var(--dim)" title="No more reply emails.">
        <p>Your address is deleted from that comment. The comment stays where it is.</p>
        <div className="st-row">
          <Link className="k-btn ghost" href="/">Back to the site</Link>
        </div>
      </StatusCentre>
    );
  }
  return (
    <StatusCentre tone="var(--warn)" title={outcome === "unknown" ? "That link isn't known." : "That didn't work."}>
      <p>{outcome === "unknown" ? "It may be old, or the comment was removed. Nothing else is sent to that address." : "The site could not be reached. Try the link again in a moment."}</p>
    </StatusCentre>
  );
}
