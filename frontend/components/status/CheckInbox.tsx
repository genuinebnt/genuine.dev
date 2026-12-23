"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { slowDownPath, subscribeProblem, subscribeToNewsletter } from "../../lib/newsletter";
import { FOLLOW_EMAIL_HREF } from "../../lib/navigation";
import { StatusCentre, StatusIcon } from "./StatusCentre";

/** Where a subscribe lands (docs/redesign States board, "after submit"): the address, and a way to send the link again. */
export function CheckInbox({ email }: { email: string }) {
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function resend() {
    setSending(true);
    const result = await subscribeToNewsletter(email, "");
    setSending(false);
    if (result.kind === "rate_limited") router.push(slowDownPath(result.retryAfter));
    else setNote(result.kind === "check_email" ? "Sent again." : subscribeProblem(result));
  }

  return (
    <StatusCentre tone="var(--grn)" icon={<StatusIcon glyph="mail" />} title={<>Check your <em className="rgb">inbox.</em></>}>
      <p>
        We sent a link to <b style={{ color: "var(--fg)" }}>{email}</b>. It expires in 24 hours.
      </p>
      <div className="st-row">
        <button type="button" className="k-btn" onClick={resend} disabled={sending}>Resend link</button>
        <Link className="k-btn ghost" href={FOLLOW_EMAIL_HREF}>Use another address</Link>
      </div>
      {note && <span className="st-note" role="status">{note}</span>}
    </StatusCentre>
  );
}
