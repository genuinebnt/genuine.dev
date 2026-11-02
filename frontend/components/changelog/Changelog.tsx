"use client";

import Link from "next/link";
import { useState } from "react";
import { fetchChangelog, groupByDay, type ChangelogPage } from "../../lib/changelog";
import { changeDay } from "../../lib/changes";
import { ChangeNoteText } from "../post/ChangeNotes";

/** Notes grouped by day, with "Load older" fetching the next page. `topic` is the active filter, if any. */
export function ChangelogList({ first, topic }: { first: ChangelogPage; topic?: string }) {
  const [page, setPage] = useState(first);
  const [loading, setLoading] = useState(false);
  const loadOlder = async () => {
    if (!page.next_cursor) return;
    setLoading(true);
    const next = await fetchChangelog(topic, page.next_cursor);
    setPage({ items: [...page.items, ...next.items], next_cursor: next.next_cursor });
    setLoading(false);
  };
  return (
    <>
      <div className="ly-pn cl-list">
        {groupByDay(page.items).map((day) => (
          <section key={day.date}>
            <div className="cl-day">{changeDay(day.date)}</div>
            {day.items.map((item) => (
              <div key={item.id} className="cl-row">
                <Link href={`${item.path}#changes`}>
                  <b>{item.title}</b>
                </Link>
                <span>
                  <ChangeNoteText note={item.note} />
                </span>
                {item.topic && <small>{item.topic}</small>}
              </div>
            ))}
          </section>
        ))}
      </div>
      {page.next_cursor && (
        <button className="k-btn sm" type="button" disabled={loading} onClick={() => void loadOlder()}>
          {loading ? "Loading…" : "Load older"}
        </button>
      )}
    </>
  );
}
