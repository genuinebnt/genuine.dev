"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { BROWSER_API } from "../../lib/apiBase";
import { formatDay } from "../../lib/dates";
import { opml, type FeedRow } from "../../lib/feeds";
import { CopyLink } from "../extras/CopyLink";
import { Fold } from "../extras/Fold";
import { useOneOpen } from "../extras/useOneOpen";
import { Checkbox } from "../ui/Checkbox";

const GROUPS: { title: string; holds: (row: FeedRow) => boolean }[] = [
  { title: "Site", holds: (row) => row.kind !== "topic" && row.kind !== "series" },
  { title: "Topics", holds: (row) => row.kind === "topic" },
  { title: "Series", holds: (row) => row.kind === "series" },
];

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/x-opml" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Every feed with a tick, grouped, one opened on its newest entries, and the ticked ones taken
 * to a reader app in one OPML file (docs/redesign board 53).
 */
export function FeedPicker({ rows }: { rows: FeedRow[] }) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const { open, toggle } = useOneOpen(rows.find((row) => row.kind === "topic")?.path ?? rows[0]?.path ?? null);

  const pick = (path: string, on: boolean) => {
    const next = new Set(picked);
    if (on) next.add(path);
    else next.delete(path);
    setPicked(next);
  };
  const chosen = rows.filter((row) => picked.has(row.path));

  return (
    <>
      <div className="xt-panel">
        {GROUPS.map(({ title, holds }) => {
          const group = rows.filter(holds);
          if (group.length === 0) return null;
          return (
            <section key={title} className="fe-group">
              <h2 className="xt-label">
                <span className="dot" />
                {title}
              </h2>
              {group.map((row) => {
                const isOpen = open === row.path;
                return (
                  <div key={row.path} className="xt-row fe-row" data-open={isOpen ? "" : undefined} data-topic={row.kind === "topic" ? "" : undefined} style={{ "--t": row.kind === "topic" ? row.colour : undefined } as CSSProperties}>
                    <div className="fe-line">
                      <Checkbox checked={picked.has(row.path)} onChange={(on) => pick(row.path, on)}>
                        <span className="xt-sr">Take {row.label}</span>
                      </Checkbox>
                      <button type="button" className="fe-name" aria-expanded={isOpen} onClick={(event) => toggle(row.path, event.currentTarget)}>
                        {row.label}
                      </button>
                      <a className="fe-path" href={`${BROWSER_API}${row.path}`}>
                        {row.path}
                      </a>
                      <CopyLink href={`${BROWSER_API}${row.path}`} name={`the ${row.label} feed address`} />
                    </div>
                    <Fold open={isOpen}>
                      {row.latest.length === 0 ? (
                        <p className="xt-meta fe-peek">Nothing in it yet.</p>
                      ) : (
                        <ul className="fe-peek">
                          {row.latest.map((entry, index) => (
                            <li key={`${entry.href}-${index}`}>
                              <Link href={entry.href}>
                                <span>{entry.title}</span>
                                {entry.date && <span>{formatDay(entry.date)}</span>}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </Fold>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
      <div className="fe-bar" data-picked={chosen.length > 0 ? "" : undefined}>
        <p className="fe-count" aria-live="polite">
          {chosen.length === 0 ? "Tick the feeds you want" : `${chosen.length} picked`}
        </p>
        <p className="xt-meta fe-also">
          Also: <a href={`${BROWSER_API}/feed.xml`}>RSS</a>
          <a href={`${BROWSER_API}/feed.atom`}>Atom</a>
          <a href={`${BROWSER_API}/feed.json`}>JSON of everything</a>
        </p>
        <button className="k-btn go" type="button" disabled={chosen.length === 0} onClick={() => download("feeds.opml", opml(chosen, window.location.origin))}>
          {/* One child, so the button's gap does not open holes between the words. */}
          <span>
            Download<span className="fe-long"> for your reader</span> (OPML)
          </span>
        </button>
      </div>
    </>
  );
}
