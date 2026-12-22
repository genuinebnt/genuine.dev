"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import {
  contentHealth,
  healthRows,
  releaseLine,
  unreachableWord,
  type DocRef,
  type HealthReport,
  type HealthRow,
} from "../../../lib/admin/authorTools";
import { failureReason } from "../../../lib/admin/client";
import { timeAgo } from "../../../lib/admin/notifications";
import { formatDay } from "../../../lib/dates";

const editHref = (slug: string) => `/admin/edit/${encodeURIComponent(slug)}`;

/**
 * Content health: what's gone stale, broken or lonely. Each row opens the list behind
 * it, with a way into the editor for every post it names. `initialOpen` is the row a link from elsewhere asked for.
 */
export default function ContentHealthCard({ initialOpen = null }: { initialOpen?: string | null }) {
  const [report, setReport] = useState<HealthReport | null>(null);
  const [open, setOpen] = useState<string | null>(initialOpen);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    contentHealth().then(setReport, (err) => setError(failureReason(err, "Couldn't load content health. Try again.")));
  }, []);

  const rows = report ? healthRows(report) : [];

  return (
    <section id="content-health">
      <div className="k-eyebrow" style={{ "--c": "var(--warn)" } as CSSProperties}>
        <span className="dot" />
        Content health
      </div>
      <h3>What&apos;s gone stale, broken or lonely.</h3>
      <Link className="at-inline" href="/admin/health">
        Open the site health board →
      </Link>
      {error && <p className="k-help err">{error}</p>}
      <div className="at-health">
        {rows.map((row) => (
          <div key={row.key} className="at-health-row">
            <button
              type="button"
              className={`k-diag ${row.tone}`}
              aria-expanded={open === row.key}
              onClick={() => setOpen(open === row.key ? null : row.key)}
            >
              <i />
              <span>
                <b>{row.title}</b>
                {row.detail}
              </span>
              <em className={row.action === "suggest" ? "at-suggest" : undefined}>
                {row.action === "suggest" ? "✦ suggest" : row.action}
              </em>
            </button>
            {open === row.key && report && <HealthDetail row={row} report={report} />}
          </div>
        ))}
        {report && rows.length === 0 && <p className="k-cap">Nothing broken, outdated or lonely.</p>}
      </div>
      {report && (
        <p className="k-cap">
          {report.links_checked_at
            ? `Links and crate versions checked ${timeAgo(report.links_checked_at, new Date())}; rechecked daily.`
            : "Links and crate versions are checked in the background a minute after the server starts."}
        </p>
      )}
    </section>
  );
}

/** The list a row opens. */
function HealthDetail({ row, report }: { row: HealthRow; report: HealthReport }) {
  if (row.key === "links") {
    return (
      <ul className="at-health-list">
        {report.broken_links.map((link) => (
          <li key={link.url}>
            <a href={link.url} target="_blank" rel="noreferrer noopener" className="mono">
              {link.url}
            </a>
            <span>
              {link.status} · in <DocLinks docs={link.docs} />
            </span>
          </li>
        ))}
      </ul>
    );
  }
  if (row.key === "unreachable") {
    return (
      <ul className="at-health-list">
        {report.unreachable_links.map((link) => (
          <li key={link.url}>
            <a href={link.url} target="_blank" rel="noreferrer noopener" className="mono">
              {link.url}
            </a>
            <span>
              {unreachableWord(link.state)} · in <DocLinks docs={link.docs} />
            </span>
          </li>
        ))}
      </ul>
    );
  }
  if (row.key.startsWith("crate:")) {
    const krate = report.outdated_crates.find((c) => `crate:${c.name}` === row.key);
    if (!krate) return null;
    return (
      <ul className="at-health-list">
        <li>
          <span>
            Pinned {krate.pinned.join(", ")}; crates.io has {krate.latest} (the {releaseLine(krate.latest)} line).
          </span>
          <span>
            In <DocLinks docs={krate.docs} />
          </span>
        </li>
      </ul>
    );
  }
  if (row.key === "backups") {
    return (
      <ul className="at-health-list">
        <li>
          <span>{report.backup_safety.reason}</span>
          <span>
            <Link href="/admin/settings/backup">Open Settings → Backup</Link>
          </span>
        </li>
      </ul>
    );
  }
  if (row.key === "alt") {
    return (
      <ul className="at-health-list">
        {report.images_without_alt.map((page) => (
          <li key={page.slug}>
            <Link href={editHref(page.slug)}>{page.title}</Link>
            <span>
              {page.images} {page.images === 1 ? "image" : "images"}
            </span>
          </li>
        ))}
      </ul>
    );
  }
  if (row.key === "unindexed") {
    return (
      <ul className="at-health-list">
        {report.unindexed_pages.map((page) => (
          <li key={page.slug}>
            <Link href={editHref(page.slug)}>{page.title}</Link>
            <span>Open it and save it. A page with no words has nothing to find.</span>
          </li>
        ))}
      </ul>
    );
  }
  if (row.key === "orphans") {
    return (
      <ul className="at-health-list">
        {report.orphans.map((orphan) => (
          <li key={orphan.slug}>
            <Link href={editHref(orphan.slug)}>{orphan.title}</Link>
            <span>
              {orphan.link_from.length > 0 ? (
                <>
                  ✦ Link to it from <DocLinks docs={orphan.link_from} />
                </>
              ) : (
                "No post shares a tag with it yet."
              )}
            </span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="at-health-list">
      {report.stale.map((post) => (
        <li key={post.slug}>
          <Link href={editHref(post.slug)}>{post.title}</Link>
          <span>
            last edited {formatDay(post.updated_at, { local: true, year: "always" })} ·{" "}
            {post.views_30d} views last month
          </span>
        </li>
      ))}
    </ul>
  );
}

function DocLinks({ docs }: { docs: DocRef[] }) {
  return (
    <>
      {docs.map((doc, i) => (
        <span key={doc.slug}>
          {i > 0 && " · "}
          <Link href={editHref(doc.slug)}>{doc.title}</Link>
        </span>
      ))}
    </>
  );
}
