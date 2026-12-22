"use client";

import Link from "next/link";
import { useState } from "react";
import { FinishedMedal } from "./FinishedMedal";

/**
 * The one "you finished" component (ReaderPlus board `.done`): the medal, what was finished, how long it was, its
 * tags and where to go next. The end of a post and the end of a series both draw this and nothing else.
 */
export function FinishedCard({
  count,
  name,
  line,
  tags,
  next,
  path,
}: {
  /** Parts read: 1 for a post on its own. */
  count: number;
  name: string;
  line: string;
  tags: string[];
  next?: { href: string; label: string };
  /** What Share hands on. */
  path: string;
}) {
  const [copied, setCopied] = useState(false);
  // The board sets the whole name in the gradient, with the house full stop.
  const titled = /[.!?]$/.test(name) ? name : `${name}.`;

  const share = async () => {
    const url = new URL(path, window.location.origin).toString();
    if (typeof navigator.share === "function") {
      await navigator.share({ title: name, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <section className="done" aria-label="Finished">
      <FinishedMedal count={count} />
      <h3>
        You finished <em className="rgb">{titled}</em>
      </h3>
      <p>{line}</p>
      {tags.length > 0 && (
        <div className="k-chips">
          {tags.map((tag) => (
            <Link key={tag} className="k-chip sm" href={`/writing?tag=${encodeURIComponent(tag)}`}>
              #{tag}
            </Link>
          ))}
        </div>
      )}
      <div className="done-acts">
        {next && (
          <Link className="k-btn go" href={next.href}>
            {next.label}
          </Link>
        )}
        <button className="k-btn" type="button" onClick={share}>
          {copied ? "✓ Copied" : "Share"}
        </button>
      </div>
    </section>
  );
}
