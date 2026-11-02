"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import type { NewsletterStats } from "../../../lib/admin/client";
import type { AdminItem } from "../../../lib/admin/types";
import { CALENDAR_HREF, countdown, formatCount, slotLabel, upNext } from "../../../lib/library";

/** The right column: what goes out next, linking to the Calendar, and the newsletter at a glance. */
export default function LibraryAside({
  rows,
  newsletter,
  now,
}: {
  rows: AdminItem[];
  newsletter: NewsletterStats | null;
  now: Date;
}) {
  const queue = upNext(rows).slice(0, 3);
  return (
    <aside className="k-ly-rp">
      <section className="k-pn">
        <h5 className="k-pnh">
          <span>Up next</span>
          <Link href={CALENDAR_HREF}>calendar</Link>
        </h5>
        {queue.length === 0 ? (
          <p>Nothing scheduled. Pick a draft and choose a time from its ⋯ menu, or drag it onto a day in the calendar.</p>
        ) : (
          <ol className="k-path" style={{ "--c": "var(--vio)" } as CSSProperties}>
            {queue.map((row, i) => (
              <li key={row.slug}>
                <Link className={`k-step${i === 0 ? " cur" : ""}`} href={`/admin/edit/${row.slug}`}>
                  <i />
                  <div>
                    <b>{row.title}</b>
                    <span>{row.scheduled_at ? slotLabel(row.scheduled_at, now) : ""}</span>
                  </div>
                  {i === 0 && row.scheduled_at && <em>{countdown(row.scheduled_at, now)}</em>}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
      {newsletter && <NewsletterPanel stats={newsletter} />}
    </aside>
  );
}

/** Subscribers, the last send and who hasn't confirmed. The board's open rate needs a
 *  tracking pixel, which the site doesn't send, so the last send shows delivery. */
function NewsletterPanel({ stats }: { stats: NewsletterStats }) {
  const issue = stats.last_issue;
  return (
    <section className="k-pn">
      <h5 className="k-pnh">
        <span>Newsletter</span>
        <Link href="/admin/analytics">stats</Link>
      </h5>
      <div className="k-kv" style={{ fontSize: 12.5 }}>
        <div>
          <span>Subscribers</span>
          <b>{formatCount(stats.confirmed)}</b>
        </div>
        <div>
          <span>
            Last send
            {issue && ` · ${new Date(issue.queued_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
          </span>
          <b>{issue ? `${formatCount(issue.delivered)} of ${formatCount(issue.recipients)} delivered` : "none yet"}</b>
        </div>
        <div>
          <span>Pending confirm</span>
          <b>{formatCount(stats.pending)}</b>
        </div>
      </div>
    </section>
  );
}
