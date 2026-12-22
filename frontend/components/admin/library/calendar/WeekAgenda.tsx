"use client";

import { type RoutineRun } from "../../../../lib/calendarRoutines";
import type { PublishingSlot } from "../../../../lib/admin/types";
import { agendaHours, clock, minutesOf, slotBands, type GhostSlot } from "../../../../lib/calendarWeek";
import type { CalendarDay } from "../../../../lib/publishingCalendar";
import { topicColor } from "../../../../lib/topic";
import type { CSSProperties } from "react";

const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

/**
 * The week on a phone (board 32, M336): a strip of the seven days and the picked day's hours under it. A column
 * for each day would be too narrow to read; moving a post is "Reschedule" on the day card, since dragging fights scrolling.
 */
export default function WeekAgenda({
  days,
  slots,
  ghosts,
  selected,
  digest,
  routines,
  checks,
  onPick,
}: {
  days: CalendarDay[];
  slots: PublishingSlot[];
  ghosts: GhostSlot[];
  selected: string;
  digest: Map<string, string>;
  routines: Map<string, RoutineRun[]>;
  checks: (slug: string) => unknown[];
  onPick: (key: string, at: DOMRect) => void;
}) {
  const day = days.find((candidate) => candidate.key === selected) ?? days[0];
  const column = days.indexOf(day);
  const bands = slotBands(slots).filter((band) => band.column === column);
  const posts = day.events.filter((event) => (event.kind === "scheduled" || event.kind === "published") && event.at);
  const allDay = day.events.filter((event) => event.kind === "idea" || event.kind === "due");
  const sendAt = digest.get(day.key);
  const runs = routines.get(day.key) ?? [];
  const suggested = ghosts.filter((ghost) => ghost.key === day.key);
  const hourOf = (minutes: number) => Math.floor(minutes / 60);
  const rows = agendaHours([
    ...bands.map((band) => band.hour),
    ...suggested.map((ghost) => hourOf(ghost.minutes)),
    ...posts.map((event) => hourOf(minutesOf(event.at as string))),
    ...runs.map((run) => hourOf(minutesOf(run.at))),
    ...(sendAt ? [hourOf(minutesOf(sendAt))] : []),
  ]);

  return (
    <div className="c-wkagenda" role="group" aria-label="Week as a day strip">
      <div className="c-strip">
        {days.map((candidate, i) => (
          <button key={candidate.key} type="button" className={candidate.key === day.key ? "on" : ""} aria-pressed={candidate.key === day.key} onClick={(e) => onPick(candidate.key, e.currentTarget.getBoundingClientRect())}>
            {LETTERS[i]} {candidate.date.getDate()}
          </button>
        ))}
      </div>
      {allDay.length > 0 && (
        <div className="c-ag-row">
          <span>all day</span>
          <div>
            {allDay.map((event) => (
              <span key={event.ideaId ?? event.slug} className={`c-allday-chip ${event.kind}`}>
                {event.kind === "due" ? "Due · " : ""}
                {event.title}
              </span>
            ))}
          </div>
        </div>
      )}
      {rows.map((hour) => {
        const here = posts.filter((event) => hourOf(minutesOf(event.at as string)) === hour);
        const band = bands.find((candidate) => candidate.hour === hour);
        const ghost = suggested.find((candidate) => hourOf(candidate.minutes) === hour);
        const mail = sendAt && hourOf(minutesOf(sendAt)) === hour;
        const routinesHere = runs.filter((run) => hourOf(minutesOf(run.at)) === hour);
        return (
          <div key={hour} className="c-ag-row">
            <span>{clock(hour * 60)}</span>
            <div>
              {here.map((event) => (
                <button
                  key={event.slug}
                  type="button"
                  className={`c-ag-post ${event.kind}`}
                  style={{ "--th": event.topic ? topicColor(event.topic) : "var(--dim)" } as CSSProperties}
                  onClick={(e) => onPick(day.key, e.currentTarget.getBoundingClientRect())}
                >
                  <b>{event.title}</b>
                  <em>
                    {clock(minutesOf(event.at as string))} · {event.kind}
                    {event.slug && checks(event.slug).length > 0 ? " · ⚠ needs checks" : ""}
                  </em>
                </button>
              ))}
              {routinesHere.map((run) => (
                <span key={`${run.name}-${run.at}`} className="c-ag-run">
                  ⟳ {run.name} {clock(minutesOf(run.at))}
                </span>
              ))}
              {mail && <span className="c-ag-mail">✉ Digest goes out {clock(minutesOf(sendAt))}</span>}
              {ghost && (
                <button type="button" className="c-ag-ghost" onClick={(e) => onPick(day.key, e.currentTarget.getBoundingClientRect())}>
                  ✦ {clock(ghost.minutes)} · {ghost.headline}
                </button>
              )}
              {band && here.length === 0 && <span className="c-ag-band">Best slot +{band.lift}%</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
