"use client";

import { type RoutineRun } from "../../../../lib/calendarRoutines";
import { useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type PointerEvent } from "react";
import type { PublishingSlot } from "../../../../lib/admin/types";
import { usePhone } from "../../../../lib/phone";
import WeekAgenda from "./WeekAgenda";
import {
  HOUR_PX,
  BLOCK_MINUTES,
  clock,
  columnHeight,
  type GhostSlot,
  hours,
  laneLayout,
  liftAt,
  minutesAt,
  minutesOf,
  offsetOf,
  drawnMinutes,
  slotBands,
  timeOnDayAt,
} from "../../../../lib/calendarWeek";
import type { CalendarDay, DayEvent } from "../../../../lib/publishingCalendar";
import { topicColor } from "../../../../lib/topic";
import { weekOrder, weekdayName } from "../../../../lib/dates";

const weekdayHeads = () => weekOrder().map((weekday) => weekdayName(weekday).toUpperCase());
/** A pointer that moved less than this is a click on the block, not a drag. */
const DRAG_THRESHOLD_PX = 4;

type Moving = { slug: string; title: string; fromKey: string; key: string; minutes: number; valid: boolean };

/**
 * The week with hours (board 32, M329): seven columns from 07:00 to 20:00 with the readers' best slots
 * as bands, posts as time blocks and drafts that are due and ideas in an all-day row. A scheduled block
 * drags to a new time and day, snapping to 15 minutes, with the time and the slot's lift shown before the
 * drop (M328). Arrow keys move a focused block too: Up and Down by 15 minutes, with Shift by an hour,
 * Left and Right by a day.
 */
export default function WeekView({
  days,
  slots,
  selected,
  topic,
  now,
  externalDrag,
  digest,
  routines,
  checks,
  ghosts,
  onHover,
  onLeave,
  onPick,
  onReschedule,
  onDropExternal,
}: {
  days: CalendarDay[];
  slots: PublishingSlot[];
  selected: string;
  topic: string | null;
  now: Date;
  /** A draft or idea from the day card or the ideas lane is being dragged over the week. */
  externalDrag: boolean;
  /** The days the newsletter digest goes out, with the send time. */
  digest: Map<string, string>;
  /** What the assistant's routines will do, by day. */
  routines: Map<string, RoutineRun[]>;
  checks: (slug: string) => unknown[];
  /** Times the engine suggests for a post (board 38 L): dashed, never a scheduled post; choosing one opens that day. */
  ghosts: GhostSlot[];
  onHover: (slug: string, element: HTMLElement) => void;
  onLeave: () => void;
  onPick: (key: string, at: DOMRect) => void;
  /** A scheduled block was moved to this time. */
  onReschedule: (slug: string, title: string, at: string) => void;
  /** A draft or idea was dropped on a day; `minutes` is the time under the pointer. */
  onDropExternal: (key: string, minutes: number) => void;
}) {
  const phone = usePhone();
  const columnsRef = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; started: boolean } | null>(null);
  const [moving, setMoving] = useState<Moving | null>(null);
  const [hover, setHover] = useState<{ key: string; minutes: number } | null>(null);
  const bands = slotBands(slots);
  const nowKey = days.find((day) => day.isToday)?.key;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  /** The day and time under a pointer; `null` outside the columns. */
  function targetAt(clientX: number, clientY: number): { key: string; minutes: number } | null {
    const box = columnsRef.current?.getBoundingClientRect();
    if (!box) return null;
    const column = Math.min(6, Math.max(0, Math.floor(((clientX - box.left) / box.width) * 7)));
    return { key: days[column].key, minutes: minutesAt(clientY - box.top) };
  }

  const isPast = (key: string, minutes: number) => key < (nowKey ?? "") || (key === nowKey && minutes < nowMinutes);

  function onBlockDown(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0) return;
    press.current = { x: event.clientX, y: event.clientY, started: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onBlockMove(event: PointerEvent<HTMLElement>, block: DayEvent, fromKey: string) {
    const start = press.current;
    if (!start || !block.slug) return;
    if (!start.started && Math.hypot(event.clientX - start.x, event.clientY - start.y) < DRAG_THRESHOLD_PX) return;
    start.started = true;
    const target = targetAt(event.clientX, event.clientY);
    if (!target) return;
    setMoving({ slug: block.slug, title: block.title ?? block.slug, fromKey, ...target, valid: !isPast(target.key, target.minutes) });
  }

  function onBlockUp(event: PointerEvent<HTMLElement>, fromKey: string) {
    const start = press.current;
    press.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const drop = moving;
    setMoving(null);
    if (!start?.started) {
      onPick(fromKey, event.currentTarget.getBoundingClientRect());
      return;
    }
    if (drop?.valid) onReschedule(drop.slug, drop.title, timeOnDayAt(drop.key, drop.minutes));
  }

  function onBlockKey(event: KeyboardEvent<HTMLElement>, block: DayEvent, key: string) {
    if (!block.slug || !block.at || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onPick(key, event.currentTarget.getBoundingClientRect());
      return;
    }
    const step = event.shiftKey ? 60 : 15;
    const moves: Record<string, { minutes: number; days: number }> = {
      ArrowUp: { minutes: -step, days: 0 },
      ArrowDown: { minutes: step, days: 0 },
      ArrowLeft: { minutes: 0, days: -1 },
      ArrowRight: { minutes: 0, days: 1 },
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const index = days.findIndex((day) => day.key === key) + move.days;
    if (index < 0 || index > 6) return;
    const minutes = minutesAt(((minutesOf(block.at) + move.minutes - 7 * 60) / 60) * HOUR_PX);
    if (isPast(days[index].key, minutes)) return;
    onReschedule(block.slug, block.title ?? block.slug, timeOnDayAt(days[index].key, minutes));
  }

  function onColumnOver(event: DragEvent<HTMLElement>) {
    if (!externalDrag) return;
    event.preventDefault();
    const target = targetAt(event.clientX, event.clientY);
    if (target) setHover(target);
  }

  function onColumnDrop(event: DragEvent<HTMLElement>) {
    if (!externalDrag) return;
    event.preventDefault();
    const target = targetAt(event.clientX, event.clientY);
    setHover(null);
    if (target && !isPast(target.key, target.minutes)) onDropExternal(target.key, target.minutes);
  }

  /** The preview of where a drop would land: the block being dragged here, or the pointer's time for a draft. */
  const preview = moving ?? (externalDrag && hover ? { ...hover, slug: "", title: "", fromKey: "", valid: !isPast(hover.key, hover.minutes) } : null);

  if (phone) return <WeekAgenda days={days} slots={slots} ghosts={ghosts} selected={selected} digest={digest} routines={routines} checks={checks} onPick={onPick} />;

  return (
    <div className="c-wkgrid" role="group" aria-label="Week with hours">
      <div className="c-wkhead">
        <span />
        {days.map((day, i) => (
          <button key={day.key} type="button" className={day.key === selected ? "on" : ""} aria-pressed={day.key === selected} onClick={(e) => onPick(day.key, e.currentTarget.getBoundingClientRect())}>
            <b>{weekdayHeads()[i]}</b>
            {day.date.getDate()}
          </button>
        ))}
      </div>
      <div className="c-allday">
        <span>all day</span>
        {days.map((day) => (
          <span key={day.key}>
            {day.events
              .filter((event) => event.kind === "idea" || event.kind === "due")
              .map((event) => (
                <button
                  key={event.ideaId ?? event.slug}
                  type="button"
                  className={`c-allday-chip ${event.kind}${topic && event.topic !== topic ? " c-fade" : ""}`}
                  onClick={(e) => onPick(day.key, e.currentTarget.getBoundingClientRect())}
                >
                  {event.kind === "due" ? "Due · " : ""}
                  {event.title}
                </button>
              ))}
            {(routines.get(day.key) ?? []).map((run) => (
              <span key={`${run.name}-${run.at}`} className="c-allday-chip routine">
                ⟳ {clock(minutesOf(run.at))} {run.name}
              </span>
            ))}
          </span>
        ))}
      </div>
      <div className="c-wkbody" style={{ height: columnHeight() }}>
        <div className="c-hrs" aria-hidden="true">
          {hours().map((hour) => (
            <span key={hour} style={{ height: HOUR_PX }}>
              {clock(hour * 60)}
            </span>
          ))}
        </div>
        <div
          ref={columnsRef}
          className="c-cols"
          onClick={(e) => {
            if (e.target !== e.currentTarget && !(e.target as HTMLElement).classList.contains("c-col") && !(e.target as HTMLElement).classList.contains("c-hl")) return;
            const target = targetAt(e.clientX, e.clientY);
            if (target) onPick(target.key, new DOMRect(e.clientX, e.clientY, 0, 0));
          }}
          onDragOver={onColumnOver} onDragLeave={() => setHover(null)} onDrop={onColumnDrop}>
          {days.map((day) => (
            <i key={day.key} className={`c-col${day.key === selected ? " sel" : ""}${day.isPast ? " past" : ""}`} />
          ))}
          {hours().map((hour) => (
            <i key={hour} className="c-hl" style={{ top: (hour - 7) * HOUR_PX }} />
          ))}
          {bands.map((band) => {
            const time = clock(band.hour * 60);
            const outside = drawnMinutes(band.hour * 60) !== band.hour * 60;
            return (
              <i
                key={`${band.column}-${band.hour}`}
                className="c-band"
                style={{ left: `calc(${band.column} * (100% / 7))`, top: offsetOf(drawnMinutes(band.hour * 60)), height: HOUR_PX }}
                data-tip={`Readers peak at ${time}: ${band.lift}% above your usual`}
              >
                <b>
                  +{band.lift}%{outside && ` · ${time}`}
                </b>
              </i>
            );
          })}
          {nowKey && nowMinutes >= 7 * 60 && nowMinutes <= 21 * 60 && (
            <i
              className="c-now"
              style={{ left: `calc(${days.findIndex((d) => d.key === nowKey)} * (100% / 7))`, top: offsetOf(nowMinutes) }}
              aria-hidden="true"
            />
          )}
          {days.map((day, column) => {
            const posts = day.events.filter((event) => (event.kind === "scheduled" || event.kind === "published") && event.at);
            const lanes = laneLayout(posts.map((event) => minutesOf(event.at as string)));
            return posts.map((event, i) => {
              const minutes = minutesOf(event.at as string);
              const { lane, lanes: count } = lanes[i];
              const movable = event.kind === "scheduled" && !!event.slug;
              const style = {
                left: `calc(${column} * (100% / 7) + 3px + ${lane} * (100% / 7 - 6px) / ${count})`,
                width: `calc((100% / 7 - 6px) / ${count})`,
                top: offsetOf(minutes),
                height: (BLOCK_MINUTES / 60) * HOUR_PX,
                "--th": event.topic ? topicColor(event.topic) : "var(--dim)",
              } as CSSProperties;
              const faded = topic !== null && event.topic !== topic;
              return (
                <div
                  key={event.slug}
                  role="button"
                  tabIndex={0}
                  className={`c-blk ${event.kind === "published" ? "pub" : "sch"}${moving?.slug === event.slug ? " lifted" : ""}${faded ? " c-fade" : ""}${movable ? " movable" : ""}`}
                  style={style}
                  aria-label={`${event.title}, ${event.kind} ${clock(minutes)}${movable ? ". Arrow keys move it" : ""}`}
                  onPointerDown={movable ? onBlockDown : undefined}
                  onPointerMove={movable ? (e) => onBlockMove(e, event, day.key) : undefined}
                  onPointerUp={movable ? (e) => onBlockUp(e, day.key) : undefined}
                  onPointerCancel={() => {
                    press.current = null;
                    setMoving(null);
                  }}
                  onClick={movable ? undefined : (e) => onPick(day.key, e.currentTarget.getBoundingClientRect())}
                  onPointerEnter={(e) => event.slug && e.pointerType === "mouse" && !moving && onHover(event.slug, e.currentTarget)}
                  onPointerLeave={onLeave}
                  onKeyDown={(e) => (movable ? onBlockKey(e, event, day.key) : undefined)}
                >
                  <span>
                    ◷ {clock(minutes)}{event.notify ? " · ✉" : ""}
                    {event.slug && checks(event.slug).length > 0 && <i className="c-blk-chk" data-tip="Still needs something before it goes out"> ⚠</i>}
                  </span>
                  <b>{event.title}</b>
                  {event.topic && <em>{event.topic}</em>}
                </div>
              );
            });
          })}
          {days.map((day, column) => {
            const sendAt = digest.get(day.key);
            if (!sendAt) return null;
            return (
              <div
                key={`digest-${day.key}`}
                className="c-blk mail"
                style={{ left: `calc(${column} * (100% / 7) + 3px)`, width: "calc(100% / 7 - 6px)", top: offsetOf(minutesOf(sendAt)), height: HOUR_PX }}
              >
                <span>✉ {clock(minutesOf(sendAt))}</span>
                <b>Digest goes out</b>
              </div>
            );
          })}
          {ghosts.map((ghost) => {
            const column = days.findIndex((day) => day.key === ghost.key);
            if (column < 0 || isPast(ghost.key, ghost.minutes)) return null;
            return (
              <button
                key={`${ghost.key}-${ghost.minutes}`}
                type="button"
                className="c-blk suggested"
                style={{ left: `calc(${column} * (100% / 7) + 3px)`, width: "calc(100% / 7 - 6px)", top: offsetOf(drawnMinutes(ghost.minutes)), height: HOUR_PX }}
                aria-label={`Suggested time ${clock(ghost.minutes)}: ${ghost.headline}`}
                data-tip={ghost.headline}
                onClick={(e) => onPick(ghost.key, e.currentTarget.getBoundingClientRect())}
              >
                <span>✦ {clock(ghost.minutes)}</span>
              </button>
            );
          })}
          {preview && (
            <div
              className={`c-blk ghost${preview.valid ? "" : " bad"}`}
              style={{
                left: `calc(${days.findIndex((day) => day.key === preview.key)} * (100% / 7) + 3px)`,
                width: "calc(100% / 7 - 6px)",
                top: offsetOf(preview.minutes),
                height: (BLOCK_MINUTES / 60) * HOUR_PX,
              }}
              aria-hidden="true"
            >
              <span>
                {preview.valid ? clock(preview.minutes) : "Already past"}
                {preview.valid && liftAt(preview.key, preview.minutes, slots) !== null ? ` · best slot +${liftAt(preview.key, preview.minutes, slots)}%` : ""}
              </span>
              {preview.title && <b>{preview.title}</b>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
