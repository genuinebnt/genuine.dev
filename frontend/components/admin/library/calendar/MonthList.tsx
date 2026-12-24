"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import EmptyState from "../../../ui/EmptyState";
import { Typeahead } from "@/components/ui/Typeahead";
import { clock, minutesOf } from "../../../../lib/calendarWeek";
import type { CalendarWeek, DayEvent, DayKind } from "../../../../lib/publishingCalendar";
import { topicColor } from "../../../../lib/topic";
import { useTopicLooks } from "../../../../lib/useTopicLooks";
import TopicPill from "../../../ui/TopicPill";
import { KIND_COLOR, KIND_LABEL, LONG_DATE, SHORT_DATE } from "./constants";

type Chip = { value: "all" | DayKind; label: string };
const CHIPS: Chip[] = [
  { value: "all", label: "All" },
  { value: "scheduled", label: "Scheduled" },
  { value: "published", label: "Live" },
  { value: "due", label: "Draft due" },
  { value: "idea", label: "Ideas" },
];

/**
 * The List view (board 32, M335): what is planned this month, grouped by week, with the shared search field
 * (typeahead over titles and topics) and a chip per kind.
 */
export default function MonthList({ weeks, onPick }: { weeks: CalendarWeek[]; onPick: (key: string) => void }) {
  const topicLooks = useTopicLooks();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Chip["value"]>("all");

  const rows = useMemo(
    () =>
      weeks.map((week) => ({
        week,
        rows: week.days
          .filter((day) => day.inMonth)
          .flatMap((day) => day.events.filter((event) => event.kind !== "slot").map((event) => ({ day, event }))),
      })),
    [weeks],
  );
  const everything = rows.flatMap((group) => group.rows);
  const suggestions = useMemo(
    () => [...new Set(everything.flatMap(({ event }) => [event.title ?? "", event.topic ?? ""]).filter(Boolean))].map((value) => ({ value })),
    [everything],
  );
  const needle = query.trim().toLowerCase();
  const matches = (event: DayEvent) =>
    (kind === "all" || event.kind === kind) && (!needle || `${event.title ?? ""} ${event.topic ?? ""}`.toLowerCase().includes(needle));
  const shown = rows.map((group) => ({ ...group, rows: group.rows.filter(({ event }) => matches(event)) })).filter((group) => group.rows.length > 0);
  const countOf = (value: Chip["value"]) => everything.filter(({ event }) => value === "all" || event.kind === value).length;

  return (
    <div className="c-listwrap">
      <div className="c-listbar">
        <label className="k-srch">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5 14 14" />
          </svg>
          <Typeahead value={query} onChange={setQuery} items={suggestions} placeholder="Title or topic…" aria-label="Search this month" />
        </label>
        <div className="c-chips" role="group" aria-label="Show">
          {CHIPS.map((chip) => (
            <button key={chip.value} type="button" className={`c-chip${kind === chip.value ? " on" : ""}`} aria-pressed={kind === chip.value} onClick={() => setKind(chip.value)}>
              {chip.label} <b>{countOf(chip.value)}</b>
            </button>
          ))}
        </div>
      </div>
      {everything.length === 0 ? (
        <EmptyState title="Nothing this month" query="plan WHERE month = :shown" text="Drag a draft onto a day in the month view to schedule it." />
      ) : shown.length === 0 ? (
        <EmptyState title="Nothing matches" text="Clear the search or pick All to see everything planned this month." />
      ) : (
        shown.map(({ week, rows: group }) => (
          <section key={week.number} className="c-listwk" aria-label={`Week ${week.number}`}>
            <h3>
              Week {week.number} · {SHORT_DATE.format(week.days[0].date)} to {SHORT_DATE.format(week.days[6].date)}
            </h3>
            <div className="c-list">
              {group.map(({ day, event }) => (
                <div key={`${day.key}-${event.slug ?? event.ideaId}`}>
                  <button type="button" className="k-num lb-more" onClick={() => onPick(day.key)}>
                    {LONG_DATE.format(day.date)}
                    {event.at && <em className="c-at"> {clock(minutesOf(event.at))}</em>}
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
                  {event.topic ? <TopicPill label={topicLooks[event.topic]?.label ?? event.topic} color={topicColor(event.topic)} /> : <span className="k-cap">—</span>}
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
