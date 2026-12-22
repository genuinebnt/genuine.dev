"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import type { DiscussionsPanelData, NewsletterStats } from "../../../lib/admin/client";
import type { AdminItem } from "../../../lib/admin/types";
import type { HealthReport } from "../../../lib/admin/authorTools";
import { AUTHOR_TOOLS_HREF, CALENDAR_HREF, countdown, formatCount, relativeTime, slotLabel, todayTasks, upNext, type StatusFilter } from "../../../lib/library";
import EmptyState from "../../ui/EmptyState";
import PinnedCards from "../assistant/PinnedCards";
import { formatDay } from "../../../lib/dates";

/** The right column: what goes out next, linking to the Calendar, and the newsletter at a glance. */
export default function LibraryAside({
  rows,
  newsletter,
  health,
  discussions,
  now,
  onShowStatus,
}: {
  rows: AdminItem[];
  newsletter: NewsletterStats | null;
  discussions: DiscussionsPanelData | "unreachable" | null;
  health: HealthReport | null;
  now: Date;
  onShowStatus: (status: StatusFilter) => void;
}) {
  const today = todayTasks(rows, now);
  const queue = upNext(rows).slice(0, 3);
  return (
    <aside className="ly-rp">
      {today.length > 0 && (
        <section className="ly-pn">
          <h5 className="ly-pnh">
            <span>Today</span>
            <Link href={CALENDAR_HREF}>Calendar</Link>
          </h5>
          {today.map((task) => (
            <div key={task.title} className="lt-task" style={{ "--c": `var(--${task.tone})` } as CSSProperties}>
              <i className="ly-dotp" />
              <div>
                <b>{task.href ? <Link href={task.href}>{task.title}</Link> : task.title}</b>
                <br />
                <span>{task.detail}</span>
              </div>
              {task.countdown && <em className="k-cap">{task.countdown}</em>}
              {task.action &&
                (task.action.href ? (
                  <Link className="k-btn xs" href={task.action.href}>
                    {task.action.label}
                  </Link>
                ) : (
                  <button className="k-btn xs" type="button" onClick={() => onShowStatus(task.action?.status ?? "all")}>
                    {task.action.label}
                  </button>
                ))}
            </div>
          ))}
        </section>
      )}
      <section className="ly-pn">
        <h5 className="ly-pnh">
          <span>Up next</span>
          {queue.length > 0 && <Link href={CALENDAR_HREF}>Calendar</Link>}
        </h5>
        {queue.length === 0 ? (
          <p>Nothing scheduled. Pick a draft and choose a time from its ⋯ menu, or drag it onto a day in the calendar.</p>
        ) : (
          <ol className="ly-path" style={{ "--c": "var(--vio)" } as CSSProperties}>
            {queue.map((row, i) => (
              <li key={row.slug}>
                <Link className={`ly-ps${i === 0 ? " cur" : ""}`} href={`/admin/edit/${row.slug}`}>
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
      <PinnedCards />
      {discussions && <DiscussionsPanel data={discussions} now={now} />}
      {newsletter && <NewsletterPanel stats={newsletter} />}
      {health && <SiteHealthPanel report={health} />}
    </aside>
  );
}

/** Subscribers, the last send and who hasn't confirmed. The board's open rate needs a
 *  tracking pixel, which the site doesn't send, so the last send shows delivery. */
function NewsletterPanel({ stats }: { stats: NewsletterStats }) {
  const issue = stats.last_issue;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Newsletter</span>
        <Link href="/admin/analytics">Stats</Link>
      </h5>
      <div className="ly-kv" style={{ fontSize: 12.5 }}>
        <div>
          <span>Subscribers</span>
          <b>{formatCount(stats.confirmed)}</b>
        </div>
        <div>
          <span>
            Last send
            {issue && ` · ${formatDay(issue.queued_at, { local: true })}`}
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

/** What needs fixing across the published site, each row opening the list behind it. */
function SiteHealthPanel({ report }: { report: HealthReport }) {
  const images = report.images_without_alt.reduce((total, page) => total + page.images, 0);
  const broken = report.broken_links.length;
  const unindexed = report.unindexed_pages.length;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Site health</span>
        {images + broken + unindexed > 0 && <Link href="/admin/health">Open</Link>}
      </h5>
      <ul className="gr-nb">
        <li>
          <Link href="/admin/health?open=missing_alt">
            <i style={{ background: images > 0 ? "var(--bad)" : "var(--grn)" }} />
            <span>Images without alt</span>
            <em>{images > 0 ? images : "none"}</em>
          </Link>
        </li>
        <li>
          <Link href="/admin/health?open=broken_links">
            <i style={{ background: broken > 0 ? "var(--warn)" : "var(--grn)" }} />
            <span>Broken links</span>
            <em>{broken > 0 ? broken : "none"}</em>
          </Link>
        </li>
        <li>
          <Link href={`${AUTHOR_TOOLS_HREF}?open=unindexed#content-health`}>
            <i style={{ background: unindexed > 0 ? "var(--warn)" : "var(--grn)" }} />
            <span>Search index</span>
            <em>{unindexed > 0 ? `${unindexed} missing` : "fresh"}</em>
          </Link>
        </li>
      </ul>
    </section>
  );
}

/** The latest threads of the GitHub repository chosen in Settings → Site, with those awaiting an answer in violet. */
function DiscussionsPanel({ data, now }: { data: DiscussionsPanelData | "unreachable"; now: Date }) {
  const repo = data === "unreachable" ? null : data.repo;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Discussions</span>
        {repo && data !== "unreachable" && data.discussions.length > 0 && (
          <a href={`https://github.com/${repo}/discussions`} target="_blank" rel="noreferrer">
            GitHub
          </a>
        )}
      </h5>
      {data === "unreachable" ? (
        <p>GitHub could not be reached. Check the token and the repository in Settings → Site.</p>
      ) : !data.configured ? (
        <EmptyState
          title={repo ? "No token yet" : "No repository chosen"}
          text={
            repo
              ? "Add the Discussions token in Settings → Site to list this repository's Discussions here."
              : "Choose a repository and add its token in Settings → Site to list its Discussions here."
          }
          action={
            <Link className="k-btn xs" href="/admin/settings/site">
              Open Settings → Site
            </Link>
          }
        />
      ) : data.discussions.length === 0 ? (
        <p>No discussions yet. They appear here when readers open one on GitHub.</p>
      ) : (
        <ul className="gr-nb">
          {data.discussions.map((discussion) => (
            <li key={discussion.url}>
              <a href={discussion.url} target="_blank" rel="noreferrer">
                <i style={{ background: discussion.awaiting_reply ? "var(--vio)" : "var(--acc)" }} />
                <span>
                  {discussion.title} · {discussion.awaiting_reply ? "awaiting reply" : `${discussion.comments} comments`}
                </span>
                <em>{relativeTime(discussion.updated_at, now)}</em>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
