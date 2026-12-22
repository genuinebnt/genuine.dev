"use client";

import Link from "next/link";
import { useState } from "react";
import { FinishedMedal } from "./FinishedMedal";

/**
 * The one "you finished" component: one line with the medal, what was finished and how long it was, and for a
 * series where to go next. The end of a post and the end of a series both draw this and nothing else.
 */
export function FinishedCard({
  count,
  name,
  line,
  next,
  sharePath,
}: {
  /** Parts read: 1 for a post on its own. */
  count: number;
  name: string;
  line: string;
  next?: { href: string; label: string };
  /** What Share hands on. A post leaves it out: the bar under the card already copies its link. */
  sharePath?: string;
}) {
  const [copied, setCopied] = useState(false);
  // The board sets the whole name in the gradient, with the house full stop.
  const titled = /[.!?]$/.test(name) ? name : `${name}.`;

  const share = async (path: string) => {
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
      <div className="done-t">
        <h3>
          You finished <em className="rgb">{titled}</em>
        </h3>
        <p>{line}</p>
      </div>
      {(next || sharePath) && (
        <div className="done-acts">
          {next && (
            <Link className="k-btn go" href={next.href}>
              <span>{next.label}</span>
            </Link>
          )}
          {sharePath && (
            <button className="k-btn" type="button" onClick={() => share(sharePath)}>
              {copied ? "✓ Copied" : "Share"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
