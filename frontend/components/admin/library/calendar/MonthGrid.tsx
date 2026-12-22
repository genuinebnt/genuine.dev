"use client";

import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";
import type { CalendarDay, CalendarWeek, DayEvent } from "../../../../lib/publishingCalendar";
import { routineLine, type RoutineRun } from "../../../../lib/calendarRoutines";
import { usePhone } from "../../../../lib/phone";
import { useLongPress } from "../../../../hooks/useLongPress";
import { topicColor } from "../../../../lib/topic";
import { KIND_COLOR, KIND_LABEL, type Dragged } from "./constants";
import { formatTime, weekOrder, weekdayName } from "../../../../lib/dates";

const weekdayHeads = () => weekOrder().map((weekday) => weekdayName(weekday).toUpperCase());

const KIND_CLASS: Record<DayEvent["kind"], string> = {
  published: " has pub",
  scheduled: " has sch",
  due: " has due",
  idea: " idea",
  slot: " slot",
};

/**
 * The month grid (docs/redesign Calendar): six weeks from the owner's first day of the week. It is one roving-focus grid (M332):
 * Tab enters on the picked day, the arrow keys move between days, and Page Up and Page Down change month.
 */
export default function MonthGrid({
  label,
  weeks,
  dropHint,
  digest,
  routines,
  checks,
  onHover,
  onLeave,
  selected,
  dropTarget,
  draggingSlug,
  draggingIdea,
  topic,
  onPick,
  onHold,
  onMove,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: {
  label: string;
  weeks: CalendarWeek[];
  /** What dropping on the highlighted day would do (its time and lift), shown on that day. */
  dropHint: string | null;
  /** The days the newsletter digest goes out (M330), by day, with the send time. */
  digest: Map<string, string>;
  /** What the assistant's routines will do, by day: ghost items, never posts. */
  routines: Map<string, RoutineRun[]>;
  /** What a scheduled post still lacks before it goes out (M334). */
  checks: (slug: string) => unknown[];
  /** The pointer rests on a day's post (M333); `onLeave` when it goes. */
  onHover: (slug: string, element: HTMLElement) => void;
  onLeave: () => void;
  selected: string;
  dropTarget: string | null;
  draggingSlug: string | undefined;
  draggingIdea: string | null;
  /** Posts of other topics fade while one topic is picked. */
  topic: string | null;
  onPick: (key: string, at: DOMRect) => void;
  /** A finger rests on a day: add something there, whatever it already holds. */
  onHold: (key: string, at: DOMRect) => void;
  /** A key moved the pick by days or months; the page decides where that lands. */
  onMove: (move: { days?: number; months?: number }) => void;
  onDragStart: (event: DayEvent) => void;
  onDragEnd: () => void;
  onDragOver: (day: CalendarDay) => void;
  onDrop: (day: CalendarDay) => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const focusAfterMove = useRef(false);

  useEffect(() => {
    if (!focusAfterMove.current) return;
    focusAfterMove.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-day="${selected}"]`)?.focus();
  }, [selected]);

  function onKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const moves: Record<string, { days?: number; months?: number }> = {
      ArrowLeft: { days: -1 },
      ArrowRight: { days: 1 },
      ArrowUp: { days: -7 },
      ArrowDown: { days: 7 },
      PageUp: { months: -1 },
      PageDown: { months: 1 },
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    focusAfterMove.current = true;
    onMove(move);
  }

  return (
    <div ref={gridRef} className="c-grid" role="grid" aria-label={label} onKeyDown={onKeyDown}>
      <div className="c-row">
        <span />
        {weekdayHeads().map((d) => (
          <span key={d} className="c-dh">
            {d}
          </span>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week.number} className="c-row">
          <div className="c-wk">
            <b>W{week.number}</b>
            <span>
              <i />
              {week.planned}
            </span>
          </div>
          {week.days.map((day) => (
            <DayCell
              key={day.key}
              day={day}
              selected={day.key === selected}
              dropTarget={day.key === dropTarget}
              dropHint={day.key === dropTarget ? dropHint : null}
              digest={digest.get(day.key) ?? null}
              routines={routines.get(day.key) ?? []}
              draggingSlug={draggingSlug}
              draggingIdea={draggingIdea}
              faded={topic !== null && !!day.events[0] && day.events[0].kind !== "slot" && day.events[0].topic !== topic}
              missing={day.events[0]?.slug ? checks(day.events[0].slug).length : 0}
              onHover={onHover}
              onLeave={onLeave}
              onPick={(at) => onPick(day.key, at)}
              onHold={(at) => onHold(day.key, at)}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onDragOver={() => onDragOver(day)}
              onDrop={() => onDrop(day)}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function DayCell({
  day,
  selected,
  dropTarget,
  dropHint,
  digest,
  routines,
  draggingSlug,
  draggingIdea,
  faded,
  missing,
  onHover,
  onLeave,
  onPick,
  onHold,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: {
  day: CalendarDay;
  selected: boolean;
  dropTarget: boolean;
  dropHint: string | null;
  digest: string | null;
  routines: RoutineRun[];
  draggingSlug: string | undefined;
  draggingIdea: string | null;
  faded: boolean;
  missing: number;
  onHover: (slug: string, element: HTMLElement) => void;
  onLeave: () => void;
  onPick: (at: DOMRect) => void;
  onHold: (at: DOMRect) => void;
  onDragStart: (event: DayEvent) => void;
  onDragEnd: () => void;
  onDragOver: () => void;
  onDrop: () => void;
}) {
  const event = day.events[0];
  const hold = useLongPress((element) => onHold(element.getBoundingClientRect()));
  const phone = usePhone();
  // On a phone holding a day adds to it, and "Schedule here" moves a post; the browser would start its own drag on the same hold.
  const movable = !phone && ((event?.kind === "scheduled" && !!event.slug) || (event?.kind === "idea" && !!event.ideaId));
  const beingDragged = event?.kind === "idea" ? draggingIdea === event.ideaId : event?.slug !== undefined && draggingSlug === event.slug && event?.kind === "scheduled";
  const label = `${day.date.toDateString()}${event ? `, ${KIND_LABEL[event.kind].toLowerCase()}${event.title ? `: ${event.title}` : ""}` : ""}${day.quietDays !== null ? `, ${day.quietDays} days with no post` : ""}`;
  const cls =
    "c-day" +
    (day.inMonth ? "" : " out") +
    (event ? KIND_CLASS[event.kind] : "") +
    (day.quietDays !== null && !event ? " gapday" : "") +
    (day.isToday ? " today" : "") +
    (selected ? " sel" : "") +
    (dropTarget ? " drop" : "") +
    (faded ? " c-fade" : "") +
    (movable && beingDragged ? " drag" : "");
  const time = event?.at && event.kind === "scheduled" ? new Date(event.at) : null;
  const showQuiet = day.quietDays !== null && (!event || event.kind === "slot");
  return (
    <button
      type="button"
      className={cls}
      data-day={day.key}
      tabIndex={selected ? 0 : -1}
      style={{ "--th": event?.topic ? topicColor(event.topic) : "var(--dim)" } as CSSProperties}
      aria-label={label}
      aria-pressed={selected}
      {...hold}
      onClick={(e) => onPick(e.currentTarget.getBoundingClientRect())}
      onPointerEnter={(e) => event?.slug && event.kind !== "due" && e.pointerType === "mouse" && onHover(event.slug, e.currentTarget)}
      onPointerLeave={onLeave}
      draggable={movable}
      onDragStart={(e) => {
        if (!movable || !event) return;
        e.dataTransfer.effectAllowed = "move";
        onDragStart(event);
      }}
      onDragEnd={onDragEnd}
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver();
      }}
      onDrop={(e) => {
        e.preventDefault();
        onDrop();
      }}
    >
      <span className="n">
        <span>{day.date.getDate()}</span>
        {time && (
          <em className="pin">
            ◷ {formatTime(time, { local: true })}{event?.notify ? " ✉" : ""}
          </em>
        )}
      </span>
      {(event || day.isToday) && (
        <span className="k" style={{ color: event ? KIND_COLOR[event.kind] : undefined }}>
          {event ? KIND_LABEL[event.kind] : "TODAY"}
        </span>
      )}
      {event?.title && <span className="t">{event.title}</span>}
      {event?.topic && (
        <span className="tg">
          <i />
          {event.topic}
        </span>
      )}
      {digest && <span className="c-mail">✉ Digest {formatTime(digest, { local: true })}</span>}
      {routines.length > 0 && <span className="c-run">⟳ {routineLine(routines, (at) => formatTime(at, { local: true }))}</span>}
      {missing > 0 && event?.kind === "scheduled" && <span className="c-chk">⚠ {missing} to fix</span>}
      <span className="c-dots" aria-hidden="true">
        {day.events
          .filter((e) => e.kind !== "slot")
          .slice(0, 3)
          .map((e, i) => (
            <i key={i} className={e.kind} />
          ))}
        {digest && <i className="mail" />}
        {routines.length > 0 && <i className="routine" />}
      </span>
      {dropHint && <span className="c-drophint">{dropHint}</span>}
      {day.events.length > 1 && <span className="flag">+{day.events.length - 1} more</span>}
      {showQuiet && (
        <>
          <span className="c-gap">{day.quietDays} days quiet</span>
          <span className="c-fill">+ Fill with an idea</span>
        </>
      )}
    </button>
  );
}
