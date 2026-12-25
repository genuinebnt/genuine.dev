"use client";

import Link from "next/link";
import { Fragment, useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { fetchChangelog, newSince, previousVisit, recordVisit, type ChangelogPage, type ChangelogVisit } from "../../lib/changelog";
import { formatDay, monthName } from "../../lib/dates";
import { failureWords } from "../../lib/failureWords";
import { ExtrasNumeralView } from "../extras/ExtrasNumeralView";
import { ChangeNoteText } from "../post/ChangeNotes";
import ErrorNote from "../ui/ErrorNote";
import { labelFor, type TopicLabel } from "../series/topicLabel";

const never = () => () => {};
/** The last visit, unknown while the server draws the page. */
const useLastVisit = (): ChangelogVisit | null => useSyncExternalStore(never, previousVisit, () => null);

/** The number beside the title: what is new since the last visit, or everything on a first one. */
export function ChangelogNumeral({ items, total }: { items: ChangelogPage["items"]; total: number }) {
  const visit = useLastVisit();
  if (!visit) return <ExtrasNumeralView value={total} unit={total === 1 ? "change" : "changes"} />;
  return <ExtrasNumeralView value={newSince(items, visit)} unit="new since your last visit" />;
}

/**
 * The notes as a timeline, one day's number beside its first note, with a line where the last
 * visit ended. `record` marks this as a visit; a filtered view is not one.
 */
export function ChangelogList({
  first,
  topic,
  topics,
  today,
  record,
}: {
  first: ChangelogPage;
  topic?: string;
  topics: Record<string, TopicLabel>;
  today: string;
  record: boolean;
}) {
  const [page, setPage] = useState(first);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const visit = useLastVisit();
  const fresh = visit ? newSince(page.items, visit) : 0;

  // The page was rendered again because something changed: the newest entries follow it, the older ones loaded stay.
  useEffect(() => {
    setPage((shown) => {
      if (shown === first || shown.items.length <= first.items.length) return first;
      const newest = new Set(first.items.map((item) => item.id));
      return { items: [...first.items, ...shown.items.slice(first.items.length).filter((item) => !newest.has(item.id))], next_cursor: shown.next_cursor };
    });
  }, [first]);

  useEffect(() => {
    if (record && first.items[0]) recordVisit({ day: today, top: first.items[0].id });
  }, [record, first, today]);

  const loadOlder = async () => {
    if (!page.next_cursor) return;
    setLoading(true);
    setFailed(null);
    try {
      const next = await fetchChangelog(topic, page.next_cursor);
      setPage({ items: [...page.items, ...next.items], next_cursor: next.next_cursor });
    } catch (error) {
      setFailed(failureWords(error, "The older changes could not be loaded. Try again in a moment."));
    }
    setLoading(false);
  };

  return (
    <div className="xt-panel">
      {page.items.map((item, index) => {
        const since = visit !== null && fresh > 0 && index === fresh;
        const [, month, day] = item.date.slice(0, 10).split("-").map(Number);
        const newDay = since || index === 0 || page.items[index - 1].date !== item.date;
        const label = item.topic ? labelFor(topics, item.topic) : null;
        return (
          <Fragment key={item.id}>
            {since && <p className="chg-since">You were last here on {formatDay(visit.day)}</p>}
            <article className="chg-row" style={{ "--t": label?.color } as CSSProperties}>
              <p className="chg-day">
                {newDay && (
                  <>
                    <b>{day}</b> <span>{monthName(month, "short")}</span>
                  </>
                )}
              </p>
              <div className="chg-rail" aria-hidden>
                <i />
              </div>
              <div className="chg-entry">
                <header>
                  <h2>
                    <Link href={`${item.path}#changes`}>{item.title}</Link>
                  </h2>
                  {label && <span className="xt-meta">{label.label}</span>}
                </header>
                <p>
                  <ChangeNoteText note={item.note} />
                </p>
              </div>
            </article>
          </Fragment>
        );
      })}
      {page.next_cursor && (
        <div className="chg-more">
          {failed && <ErrorNote>{failed}</ErrorNote>}
          <button className="k-btn sm" type="button" disabled={loading} onClick={() => void loadOlder()}>
            {loading ? "Loading…" : "Load older"}
          </button>
        </div>
      )}
    </div>
  );
}
