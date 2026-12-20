"use client";

import { DateTimeField } from "@/components/ui/DateTimeField";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  adminChangeLifecycle,
  adminList,
  adminPublishingSlots,
  failureReason,
} from "../../../lib/admin/client";
import type { AdminItem, PublishingSlot } from "../../../lib/admin/types";
import { getToken } from "../../../lib/auth";
import { isoFromLocalInput, localInputFromIso, type DocStatus } from "../../../lib/lifecycle";
import { isStaleDraft, slotLabel, topicOf, upNext } from "../../../lib/library";
import {
  dayKey,
  eventsByDay,
  localSlot,
  monthWeeks,
  moveToDay,
  parseDayKey,
  publishingStreak,
  slotTimeOn,
  type CalendarDay,
  type DayEvent,
} from "../../../lib/publishingCalendar";
import { adminIdeas, adminUpdateIdea, type IdeasLane as IdeasLaneData } from "../../../lib/contentTools";
import { topicColor } from "../../../lib/topic";
import IdeasLane from "./IdeasLane";
import EmptyState from "../../ui/EmptyState";

type View = "month" | "week" | "list";

const KIND_LABEL: Record<DayEvent["kind"], string> = {
  published: "PUBLISHED",
  scheduled: "SCHEDULED",
  slot: "BEST SLOT",
};
const KIND_COLOR: Record<DayEvent["kind"], string> = {
  published: "var(--grn)",
  scheduled: "var(--vio)",
  slot: "var(--grn)",
};
const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Events the day card spells out with their actions; the rest of a busy day is a list of links. */
const DETAILED_EVENTS = 3;
const LONG_DATE = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
const MONTH_YEAR = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long" });
/** The zone every time here is shown in: the browser's, named in full so "09:00" is never ambiguous. */
const ZONE_NAME = Intl.DateTimeFormat().resolvedOptions().timeZone;
const pad = (n: number) => String(n).padStart(2, "0");

/** What's being dragged onto a day: a scheduled post to move, or a draft to schedule. */
type Dragged = { slug: string; scheduledAt: string | null };

/**
 * The publishing Calendar (docs/redesign Calendar): a month of published and scheduled
 * posts with the readers' best slots marked. Drag a scheduled post or a draft onto a
 * day to (re)schedule it; pick a day to see and act on what's there.
 */
export default function PublishingCalendar() {
  const router = useRouter();
  const [items, setItems] = useState<AdminItem[] | null>(null);
  const [slots, setSlots] = useState<PublishingSlot[]>([]);
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [view, setView] = useState<View>("month");
  const [selected, setSelected] = useState(() => dayKey(new Date()));
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [dropOn, setDropOn] = useState<string | null>(null);
  const [lane, setLane] = useState<IdeasLaneData>({ ideas: [], cadence: { days_since_last: null, usual_gap_days: null } });
  const [draggedIdea, setDraggedIdea] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    adminList().then(setItems, () => router.push("/admin/login"));
    adminPublishingSlots().then(setSlots, () => setSlots([]));
    adminIdeas().then(setLane, () => undefined);
  }, [router]);

  useEffect(() => {
    if (!getToken()) {
      router.push("/admin/login");
      return;
    }
    load();
  }, [load, router]);

  const today = new Date();
  const events = useMemo(() => eventsByDay(items ?? [], topicOf), [items]);
  const weeks = useMemo(
    () => monthWeeks(month.year, month.month, events, slots, new Date()),
    [month, events, slots],
  );

  async function change(slug: string, next: DocStatus, at: string | null) {
    try {
      await adminChangeLifecycle(slug, next, at);
      setError(null);
    } catch (e) {
      setError(failureReason(e, "That didn't work. Try again."));
    }
    load();
  }

  function dropOnDay(key: string) {
    const what = dragged;
    const idea = lane.ideas.find((candidate) => candidate.id === draggedIdea);
    setDragged(null);
    setDraggedIdea(null);
    setDropOn(null);
    if (idea) {
      adminUpdateIdea(idea.id, { title: idea.title, topic: idea.topic, target_date: key, note: idea.note }).then(
        () => {
          setError(null);
          load();
        },
        (e) => setError(failureReason(e, "That idea wasn't moved.")),
      );
      setSelected(key);
      return;
    }
    if (!what) return;
    const at = what.scheduledAt ? moveToDay(what.scheduledAt, key) : slotTimeOn(key, slots);
    void change(what.slug, "scheduled", at);
    setSelected(key);
  }

  if (items === null) return <div className="c-page" aria-busy="true" />;

  const monthStart = new Date(month.year, month.month, 1);
  const monthEnd = new Date(month.year, month.month + 1, 1);
  const inMonth = (iso: string | null) => !!iso && new Date(iso) >= monthStart && new Date(iso) < monthEnd;
  const postsThisMonth = items.filter(
    (r) => r.kind === "post" && (inMonth(r.published_at) || inMonth(r.scheduled_at)),
  ).length;
  const streak = publishingStreak(items, today);
  const queue = upNext(items);
  const drafts = items.filter((r) => r.status === "draft");
  const stale = drafts.filter((r) => isStaleDraft(r, today)).length;
  const shownWeeks = view === "week" ? weeks.filter((w) => w.days.some((d) => d.key === selected)).slice(0, 1) : weeks;

  function shiftMonth(delta: number) {
    const d = new Date(month.year, month.month + delta, 1);
    setMonth({ year: d.getFullYear(), month: d.getMonth() });
  }

  function goToday() {
    const now = new Date();
    setMonth({ year: now.getFullYear(), month: now.getMonth() });
    setSelected(dayKey(now));
  }

  return (
    <div className="c-page">
      <div className="c-wrap">
        <div className="c-title">
          <div>
            <div className="ly-crumb">
              <span>Library</span>
              <i>/</i>
              <span>Calendar</span>
            </div>
            <h1 className="c-h1">
              Publishing <em className="rgb">calendar.</em>
            </h1>
          </div>
          <Link className="c-link" href="/admin">
            Library →
          </Link>
        </div>

        <div className="c-sum">
          <div className="c-tile big">
            <small>{MONTH.format(monthStart).toUpperCase()}</small>
            <b>
              {postsThisMonth} <i>post{postsThisMonth === 1 ? "" : "s"} out or scheduled</i>
            </b>
            <span>{streak > 0 ? `${streak}-month streak` : "No streak yet: publish one this month"}</span>
          </div>
          <div className="c-tile">
            <small>SCHEDULED</small>
            <b>{queue.length}</b>
            <span>{queue[0]?.scheduled_at ? `next ${slotLabel(queue[0].scheduled_at, today)}` : "nothing queued"}</span>
          </div>
          <div className="c-tile">
            <small>DRAFTS</small>
            <b>{drafts.length}</b>
            <span>{stale > 0 ? `${stale} untouched 14 d+` : "all touched this fortnight"}</span>
          </div>
          <div className="c-tile">
            <small>BEST SLOTS</small>
            {slots.length > 0 ? (
              <div className="c-tcs">
                {slots.map((slot) => {
                  const local = localSlot(slot);
                  return (
                    <span key={`${slot.weekday}-${slot.hour}`} className="c-tc">
                      <i />
                      {WEEKDAY_NAMES[local.weekday - 1]} {pad(local.hour)}:00 <b>+{slot.lift_percent}%</b>
                    </span>
                  );
                })}
              </div>
            ) : (
              <b style={{ fontSize: 15 }}>Not enough reads yet</b>
            )}
            <span>from when readers open posts</span>
          </div>
        </div>

        <div className="c-top">
          <h2>{MONTH_YEAR.format(monthStart)}</h2>
          <div className="c-nav">
            <button className="c-nb" type="button" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
              ‹
            </button>
            <button className="c-tb" type="button" onClick={goToday}>
              Today
            </button>
            <button className="c-nb" type="button" aria-label="Next month" onClick={() => shiftMonth(1)}>
              ›
            </button>
          </div>
          <span className="sp" />
          <div className="c-views">
            {(["month", "week", "list"] as View[]).map((v) => (
              <button key={v} type="button" className={view === v ? "on" : ""} onClick={() => setView(v)}>
                {v[0].toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="lb-err" role="alert">{error}</p>}

        <div className="c-layout">
          <div className="c-main">
            {view === "list" ? (
              <MonthList weeks={weeks} onPick={setSelected} />
            ) : (
              <div className="c-grid" role="grid" aria-label={MONTH_YEAR.format(monthStart)}>
                <div className="c-row">
                  <span />
                  {WEEKDAYS.map((d) => (
                    <span key={d} className="c-dh">
                      {d}
                    </span>
                  ))}
                </div>
                {shownWeeks.map((week) => (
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
                        tall={view === "week"}
                        selected={day.key === selected}
                        dropTarget={day.key === dropOn}
                        dragging={dragged?.slug}
                        onPick={() => setSelected(day.key)}
                        onDragStart={(d) => setDragged(d)}
                        onDragEnd={() => {
                          setDragged(null);
                          setDropOn(null);
                        }}
                        onDragOver={() => (dragged || draggedIdea) && !day.isPast && setDropOn(day.key)}
                        onDrop={() => !day.isPast && dropOnDay(day.key)}
                      />
                    ))}
                  </div>
                ))}
              </div>
            )}
            <div className="c-key">
              <span className="sw pub" />
              <span>Published</span>
              <span className="sw sch" />
              <span>Scheduled</span>
              <span className="sw slot" />
              <span>Best slot</span>
              <span className="sw td" />
              <span>Today</span>
            </div>
          </div>

          <div className="c-rail">
            <DayCard
              dayKeyValue={selected}
              events={events.get(selected) ?? []}
              isSlot={weeks.flatMap((w) => w.days).find((d) => d.key === selected)?.events[0]?.kind === "slot"}
              drafts={drafts}
              onChange={change}
              onDragDraft={(slug) => setDragged({ slug, scheduledAt: null })}
              onDragEnd={() => {
                setDragged(null);
                setDropOn(null);
              }}
            />
            <IdeasLane
              lane={lane}
              onDragIdea={setDraggedIdea}
              onDragEnd={() => {
                setDraggedIdea(null);
                setDropOn(null);
              }}
              onChanged={load}
              onError={setError}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function DayCell({
  day,
  tall,
  selected,
  dropTarget,
  dragging,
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
  dragging: string | undefined;
  onPick: () => void;
  onDragStart: (d: Dragged) => void;
  onDragEnd: () => void;
  onDragOver: () => void;
  onDrop: () => void;
}) {
  const event = day.events[0];
  const movable = event?.kind === "scheduled" && event.slug;
  const kindClass = event ? ({ published: " has pub", scheduled: " has sch", slot: " slot" } as const)[event.kind] : "";
  const label = `${day.date.toDateString()}${event ? `, ${KIND_LABEL[event.kind].toLowerCase()}${event.title ? `: ${event.title}` : ""}` : ""}`;
  const cls =
    "c-day" +
    (day.inMonth ? "" : " out") +
    kindClass +
    (day.isToday ? " today" : "") +
    (selected ? " sel" : "") +
    (dropTarget ? " drop" : "") +
    (tall ? " week" : "") +
    (movable && dragging === event.slug ? " drag" : "");
  const time = event?.at ? new Date(event.at) : null;
  return (
    <button
      type="button"
      className={cls}
      style={{ "--th": event?.topic ? topicColor(event.topic) : "var(--dim)" } as CSSProperties}
      aria-label={label}
      aria-pressed={selected}
      onClick={onPick}
      draggable={Boolean(movable)}
      onDragStart={(e) => {
        if (!movable || !event.slug) return;
        e.dataTransfer.effectAllowed = "move";
        onDragStart({ slug: event.slug, scheduledAt: event.at ?? null });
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
        {event?.kind === "scheduled" && time && (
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
    </button>
  );
}

function DayCard({
  dayKeyValue,
  events,
  isSlot,
  drafts,
  onChange,
  onDragDraft,
  onDragEnd,
}: {
  dayKeyValue: string;
  events: DayEvent[];
  isSlot: boolean;
  drafts: AdminItem[];
  onChange: (slug: string, next: DocStatus, at: string | null) => Promise<void>;
  onDragDraft: (slug: string) => void;
  onDragEnd: () => void;
}) {
  const [rescheduling, setRescheduling] = useState<string | null>(null);
  const [when, setWhen] = useState("");
  const date = LONG_DATE.format(parseDayKey(dayKeyValue));
  const kind: DayEvent["kind"] | null = events[0]?.kind ?? (isSlot ? "slot" : null);

  return (
    <div className="c-card">
      <div className="c-dd">
        <span
          className="chip"
          style={kind ? ({ color: KIND_COLOR[kind], borderColor: KIND_COLOR[kind] } as CSSProperties) : undefined}
        >
          {kind ? KIND_LABEL[kind] : "OPEN DAY"}
        </span>
        <span className="big">{date}</span>
        {events.length === 0 && (
          <span style={{ fontSize: 13, color: "var(--mut)" }}>
            {isSlot ? "Readers open the most posts around this time. Nothing is planned yet." : "Nothing planned."}
          </span>
        )}
      </div>

      {events.slice(0, DETAILED_EVENTS).map((event) => (
        <div key={event.slug} className="c-dd">
          <span style={{ fontSize: 15, fontWeight: 600 }}>{event.title}</span>
          <span style={{ fontSize: 13, color: "var(--mut)" }}>
            {event.kind === "published" ? "Live. Stats are in Analytics." : "Goes out automatically, then emails subscribers."}
          </span>
          {event.kind === "scheduled" && event.at && event.slug && (
            <>
              <div className="ly-kv">
                <div>
                  <span>Time</span>
                  <b>
                    {new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(event.at))}
                    {" · "}
                    {ZONE_NAME}
                  </b>
                </div>
              </div>
              {rescheduling === event.slug ? (
                <form
                  className="c-acts"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const at = isoFromLocalInput(when);
                    if (!at || !event.slug) return;
                    setRescheduling(null);
                    void onChange(event.slug, "scheduled", at);
                  }}
                >
                  <DateTimeField className="c-when" value={when} onChange={setWhen} ariaLabel="New time" />
                  <button className="k-btn xs go" type="submit">
                    Save
                  </button>
                  <button className="k-btn xs ghost" type="button" onClick={() => setRescheduling(null)}>
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="c-acts">
                  <Link className="k-btn go xs" href={`/admin/edit/${event.slug}`}>
                    Open draft
                  </Link>
                  <button
                    className="k-btn xs"
                    type="button"
                    onClick={() => {
                      setWhen(localInputFromIso(event.at));
                      setRescheduling(event.slug ?? null);
                    }}
                  >
                    Reschedule
                  </button>
                  <button className="k-btn xs" type="button" onClick={() => event.slug && void onChange(event.slug, "published", null)}>
                    Publish now
                  </button>
                  <button className="k-btn xs ghost" type="button" onClick={() => event.slug && void onChange(event.slug, "draft", null)}>
                    Unschedule
                  </button>
                </div>
              )}
            </>
          )}
          {event.kind === "published" && event.slug && (
            <div className="c-acts">
              <Link className="k-btn xs" href={`/admin/edit/${event.slug}`}>
                Open
              </Link>
              <Link className="k-btn ghost xs" href="/admin/settings/analytics">
                Analytics
              </Link>
            </div>
          )}
        </div>
      ))}
      {events.length > DETAILED_EVENTS && (
        <ul className="c-also" aria-label="Also on this day">
          {events.slice(DETAILED_EVENTS).map((event) => (
            <li key={event.slug}>
              <Link href={`/admin/edit/${event.slug}`}>{event.title}</Link>
            </li>
          ))}
        </ul>
      )}

      <div className="k-lab">Drag a card onto a day to schedule it; drafts in flight</div>
      <div className="c-drafts">
        {drafts.length === 0 && <p className="k-cap">No drafts. Start one from New post.</p>}
        {drafts.map((draft) => {
          const topic = topicOf(draft);
          return (
            <div
              key={draft.slug}
              className="ly-it"
              style={{ "--c": topic ? topicColor(topic) : "var(--warn)" } as CSSProperties}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                onDragDraft(draft.slug);
              }}
              onDragEnd={onDragEnd}
            >
              <div className="ly-itt">
                <h5>{draft.title}</h5>
                <span>{draft.reading_min} min</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MonthList({
  weeks,
  onPick,
}: {
  weeks: { days: CalendarDay[] }[];
  onPick: (key: string) => void;
}) {
  const rows = weeks
    .flatMap((w) => w.days)
    .filter((d) => d.inMonth)
    .flatMap((d) => d.events.filter((e) => e.kind !== "slot").map((e) => ({ day: d, event: e })));
  if (rows.length === 0) {
    return (
      <EmptyState title="Nothing this month" text="Drag a draft onto a day in the month view to schedule it." />
    );
  }
  return (
    <div className="c-list">
      {rows.map(({ day, event }) => (
        <div key={`${day.key}-${event.slug}`}>
          <button type="button" className="k-num lb-more" onClick={() => onPick(day.key)}>
            {LONG_DATE.format(day.date)}
          </button>
          <span className="c-k" style={{ font: "700 11px var(--mono)", letterSpacing: ".12em", color: KIND_COLOR[event.kind] }}>
            {KIND_LABEL[event.kind]}
          </span>
          <Link className="k-pt" href={`/admin/edit/${event.slug}`}>
            {event.title}
          </Link>
          <span className="k-tp" style={{ "--c": event.topic ? topicColor(event.topic) : "var(--dim)" } as CSSProperties}>
            {event.topic || "—"}
          </span>
        </div>
      ))}
    </div>
  );
}
