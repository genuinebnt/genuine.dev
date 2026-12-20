"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { API } from "../../lib/api";
import type { FeedRow } from "../../lib/feeds";

function FeedLine({ row }: { row: FeedRow }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(new URL(row.path, window.location.origin).toString());
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="feed">
      {row.kind === "topic" ? (
        <span className="k-tp" style={{ "--c": row.colour } as CSSProperties}>
          {row.label}
        </span>
      ) : (
        <span>{row.label}</span>
      )}
      <a href={`${API}${row.path}`}>
        <code>{row.path}</code>
      </a>
      <button className={`k-cp${copied ? " ok" : ""}`} type="button" onClick={() => void copy()}>
        {copied ? "✓ Copied" : "Copy"}
      </button>
    </div>
  );
}

/** "Feeds for exactly what you read" (ReaderPlus board): one feed per topic and series, each with a copy button. */
export function FeedsPage({ rows, topicFeeds }: { rows: FeedRow[]; topicFeeds: boolean }) {
  return (
    <div className="ly-page">
      <section className="fd">
        <div className="k-eyebrow" style={{ "--c": "var(--grn)" } as CSSProperties}>
          <span className="dot" />
          Feeds for exactly what you read
        </div>
        <h1>{topicFeeds ? "Every topic and series has its own feed." : "Subscribe to everything, the TIL notes or the changelog."}</h1>
        <div className="ly-pn fd-list">
          {rows.map((row) => (
            <FeedLine key={row.path} row={row} />
          ))}
        </div>
        <div className="k-chips">
          <a className="k-chip sm" href={`${API}/feed.xml`}>
            RSS
          </a>
          <a className="k-chip sm" href={`${API}/feed.atom`}>
            Atom
          </a>
          <a className="k-chip sm" href={`${API}/feed.json`}>
            JSON Feed
          </a>
          <Link className="k-chip sm" href="/newsletter">
            Newsletter archive
          </Link>
        </div>
      </section>
    </div>
  );
}
