"use client";

import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";
import type { CalendarDay, CalendarWeek, DayEvent } from "../../../../lib/publishingCalendar";
import { topicColor } from "../../../../lib/topic";
import { KIND_COLOR, KIND_LABEL, pad, type Dragged } from "./constants";

const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

const KIND_CLASS: Record<DayEvent["kind"], string> = {
  published: " has pub",
  scheduled: " has sch",
  due: " has due",
  idea: " idea",
  slot: " slot",
};

/**
 * The month grid (docs/redesign Calendar): six Monday-first weeks. It is one roving-focus grid (M332):
 * Tab enters on the picked day, the arrow keys move between days, and Page Up and Page Down change month.
 */
export default function MonthGrid({
  label,
  weeks,
  tall,
  selected,
  dropTarget,
  draggingSlug,
  draggingIdea,
  topic,
  onPick,
  onMove,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: {
  label: string;
  weeks: CalendarWeek[];
  tall: boolean;
  selected: string;
  dropTarget: string | null;
  draggingSlug: string | undefined;
  draggingIdea: string | null;
  /** Posts of other topics fade while one topic is picked. */
  topic: string | null;
  onPick: (key: string) => void;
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
        {WEEKDAYS.map((d) => (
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
              tall={tall}
              selected={day.key === selected}
              dropTarget={day.key === dropTarget}
              draggingSlug={draggingSlug}
              draggingIdea={draggingIdea}
              faded={topic !== null && !!day.events[0] && day.events[0].kind !== "slot" && day.events[0].topic !== topic}
              onPick={() => onPick(day.key)}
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
  tall,
  selected,
  dropTarget,
  draggingSlug,
  draggingIdea,
  faded,
  onPick,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: {
  day: CalendarDay;
  tall: boolean;
  selected: boolean;
  dropTarget: boolean;
  draggingSlug: string | undefined;
  draggingIdea: string | null;
  faded: boolean;
  onPick: () => void;
  onDragStart: (event: DayEvent) => void;
  onDragEnd: () => void;
  onDragOver: () => void;
  onDrop: () => void;
}) {
  const event = day.events[0];
  const movable = (event?.kind === "scheduled" && !!event.slug) || (event?.kind === "idea" && !!event.ideaId);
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
    (tall ? " week" : "") +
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
      onClick={onPick}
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
            ◷ {pad(time.getHours())}:{pad(time.getMinutes())}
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
