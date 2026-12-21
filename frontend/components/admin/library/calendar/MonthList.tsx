import Link from "next/link";
import type { CSSProperties } from "react";
import EmptyState from "../../../ui/EmptyState";
import type { CalendarDay } from "../../../../lib/publishingCalendar";
import { topicColor } from "../../../../lib/topic";
import { KIND_COLOR, KIND_LABEL, LONG_DATE } from "./constants";

/** The List view: what is planned this month, day by day, without best-slot hints. */
export default function MonthList({ weeks, onPick }: { weeks: { days: CalendarDay[] }[]; onPick: (key: string) => void }) {
  const rows = weeks
    .flatMap((w) => w.days)
    .filter((d) => d.inMonth)
    .flatMap((d) => d.events.filter((e) => e.kind !== "slot").map((e) => ({ day: d, event: e })));
  if (rows.length === 0) {
    return <EmptyState title="Nothing this month" text="Drag a draft onto a day in the month view to schedule it." />;
  }
  return (
    <div className="c-list">
      {rows.map(({ day, event }) => (
        <div key={`${day.key}-${event.slug ?? event.ideaId}`}>
          <button type="button" className="k-num lb-more" onClick={() => onPick(day.key)}>
            {LONG_DATE.format(day.date)}
          </button>
          <span className="c-k" style={{ font: "700 11px var(--mono)", letterSpacing: ".12em", color: KIND_COLOR[event.kind] }}>
            {KIND_LABEL[event.kind]}
          </span>
          {event.slug ? (
            <Link className="k-pt" href={`/admin/edit/${event.slug}`}>
              {event.title}
            </Link>
          ) : (
            <span className="k-pt">{event.title}</span>
          )}
          <span className="k-tp" style={{ "--c": event.topic ? topicColor(event.topic) : "var(--dim)" } as CSSProperties}>
            {event.topic || "—"}
          </span>
        </div>
      ))}
    </div>
  );
}
