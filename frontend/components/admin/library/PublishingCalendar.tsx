"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  adminChangeLifecycle,
  adminRestoreLifecycle,
  adminDigestSettings,
  adminDocumentViews,
  adminList,
  adminPublishingSlots,
  adminSetDueDate,
  failureReason,
  type DigestSettings,
} from "../../../lib/admin/client";
import type { AdminItem, PublishingSlot } from "../../../lib/admin/types";
import { writingStats } from "../../../lib/admin/authorTools";
import { hasSession } from "../../../lib/auth";
import type { DocStatus } from "../../../lib/lifecycle";
import { shiftDate, shiftMonth as shiftIsoMonth } from "../../../lib/dateTime";
import { clock, liftAt, minutesOf, slotBands, timeOnDayAt } from "../../../lib/calendarWeek";
import { topicOf, upNext } from "../../../lib/library";
import { listMissing, missingOfDoc } from "../../../lib/calendarChecks";
import type { Move } from "../../../lib/calendarMoves";
import { digestDays } from "../../../lib/calendarNewsletter";
import { routineDays, type RoutineRun } from "../../../lib/calendarRoutines";
import { adminWorkflowRuns } from "../../../lib/admin/workflows";
import { planTheMonth, postsPerMonth } from "../../../lib/calendarPlan";
import {
  dayKey,
  eventsByDay,
  monthWeeks,
  moveToDay,
  parseDayKey,
  publishingStreak,
  quietGaps,
  slotTimeOn,
  type CalendarDay,
  type DayEvent,
} from "../../../lib/publishingCalendar";
import {
  adminCreateIdea,
  adminIdeas,
  adminStartDraftFromIdea,
  adminUpdateIdea,
  type IdeasLane as IdeasLaneData,
} from "../../../lib/contentTools";
import { showUndoToast } from "../../../lib/toast";
import { topicColor } from "../../../lib/topic";
import IdeasLane from "./IdeasLane";
import DayCard from "./calendar/DayCard";
import MonthGrid from "./calendar/MonthGrid";
import MonthSwipe from "./calendar/MonthSwipe";
import MonthList from "./calendar/MonthList";
import SummaryTiles from "./calendar/SummaryTiles";
import FeedPanel from "./calendar/FeedPanel";
import HoverPreview, { PREVIEW_DELAY_MS, type PreviewTarget } from "./calendar/HoverPreview";
import QuickAdd from "./calendar/QuickAdd";
import WeekView from "./calendar/WeekView";
import { InsightLines } from "../InsightLines";
import LoadError from "../LoadError";
import PageContextOf from "../assistant/PageContextOf";
import ScrollStrip from "../../ui/ScrollStrip";
import { useAskPublish } from "../../../hooks/useAskPublish";
import { useLoadError } from "../../../hooks/useLoadError";
import { motionIsReduced } from "../../../lib/motion";
import { useAgentInsights } from "../../../lib/admin/useAgentInsights";
import { calendarLink, ghostSlots } from "../../../lib/calendarWeek";
import { useDocs } from "./calendar/useDocs";
import { YearStrip, YearView } from "./calendar/YearViews";
import { SHORT_DATE, ZONE_NAME, type Dragged } from "./calendar/constants";
import { formatDay, formatMonth, getTimeSettings, formatTime, formatWallTime, monthName, weekOrder, weekdayName } from "../../../lib/dates";
import type { Anchor } from "../../../hooks/useBeside";
import { useSiteChanges } from "../../../hooks/useSiteChanges";
import { plural } from "../../../lib/plural";
import LineIcon from "../../ui/LineIcon";
import ErrorNote from "../../ui/ErrorNote";
import { RowsWaiting } from "../../ui/Skeleton";

type View = "month" | "week" | "year" | "list";

const VIEW_KEYS: Record<string, View> = { m: "month", w: "week", y: "year", l: "list" };
const MONTH_YEAR = { format: (date: Date): string => formatMonth(date.getFullYear(), date.getMonth() + 1, "long") };
/** "14–20 Dec", or the two whole dates when the owner writes days as 2026-12-14. */
function weekRange(first: Date, last: Date): string {
  if (getTimeSettings().date_style === "iso" || first.getMonth() !== last.getMonth()) return `${formatDay(dayKey(first))}–${formatDay(dayKey(last))}`;
  return `${first.getDate()}–${formatDay(dayKey(last))}`;
}
const TIME_OF_DAY = (iso: string) => {
  const at = new Date(iso);
  return `${SHORT_DATE.format(at)}, ${formatTime(at, { local: true })}`;
};

/** A key press meant for typing, not for the Calendar's shortcuts (listed on the `?` sheet in `lib/shortcuts.ts`). */
function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

/**
 * The publishing Calendar (docs/redesign Calendar and board 32): a month of published and scheduled
 * posts with draft due dates, ideas and the readers' best slots marked. Drag a scheduled post, a draft
 * or an idea onto a day to (re)plan it; pick a day to see and act on what's there.
 */
export default function PublishingCalendar() {
  const router = useRouter();
  const askPublish = useAskPublish();
  const { reason: loadError, failed, loaded } = useLoadError();
  const [items, setItems] = useState<AdminItem[] | null>(null);
  const [slots, setSlots] = useState<PublishingSlot[]>([]);
  const insights = useAgentInsights("calendar");
  const [goal, setGoal] = useState<number | null>(null);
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
  const [topic, setTopic] = useState<string | null>(null);
  const [dismissedPlans, setDismissedPlans] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quick, setQuick] = useState<{ key: string; at: Anchor } | null>(null);
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  const [digest, setDigest] = useState<DigestSettings | null>(null);
  const [runs, setRuns] = useState<RoutineRun[]>([]);
  const [reach, setReach] = useState<Map<string, number> | null>(null);
  const previewTimer = useRef<number | undefined>(undefined);
  const search = useSearchParams();
  const layout = useRef<HTMLDivElement>(null);
  const [reveal, setReveal] = useState(false);
  const { docOf, ensure } = useDocs(items);

  const load = useCallback(() => {
    adminList().then(
      (list) => {
        loaded();
        setItems(list);
      },
      failed,
    );
    adminPublishingSlots().then(setSlots, () => setSlots([]));
    adminIdeas().then(setLane, () => undefined);
    adminDigestSettings().then(setDigest, () => setDigest(null));
    writingStats().then((stats) => setGoal(stats.posts_per_month), () => setGoal(null));
  }, [failed, loaded]);
  useSiteChanges(["documents", "ideas", "series", "settings"], load);

  useEffect(() => {
    if (!hasSession()) {
      router.push("/admin/login");
      return;
    }
    load();
  }, [load, router]);

  const today = new Date();
  const todayKey = dayKey(today);
  const events = useMemo(() => eventsByDay(items ?? [], topicOf, lane.ideas), [items, lane.ideas]);
  const quiet = useMemo(() => quietGaps(events, new Date(), lane.cadence.usual_gap_days), [events, lane.cadence.usual_gap_days]);
  const weeks = useMemo(() => monthWeeks(month.year, month.month, events, slots, new Date(), quiet), [month, events, slots, quiet]);
  const drafts = useMemo(() => (items ?? []).filter((r) => r.status === "draft"), [items]);
  const suggestion = planTheMonth(drafts, weeks, slots, todayKey);
  const lastShown = dayKey(new Date(month.year, month.month + (view === "year" ? 12 : 2), 1));
  const routines = useMemo(() => routineDays(runs), [runs]);
  const digestOn = digest?.enabled ? digestDays(digest.next_send, digest.cadence, lastShown) : new Map<string, string>();
  const firstShown = dayKey(new Date(month.year, month.month, -7));
  useEffect(() => {
    // The ghost items are a bonus: a server without workflows, or with AI off, just shows none.
    adminWorkflowRuns(parseDayKey(firstShown), parseDayKey(lastShown)).then(setRuns, () => setRuns([]));
  }, [firstShown, lastShown]);
  const plan = suggestion && !dismissedPlans.includes(`${suggestion.slug}|${suggestion.dayKey}`) ? suggestion : null;

  /** Runs a change and tells the owner what happened; Undo puts the post back where it was. */
  async function run(work: () => Promise<unknown>, failure: string, report?: { text: string; undo: () => Promise<unknown> }) {
    setBusy(true);
    try {
      await work();
      setError(null);
      if (report) {
        showUndoToast(report.text, async () => {
          await report.undo();
          load();
        });
      }
    } catch (e) {
      setError(failureReason(e, failure));
    } finally {
      setBusy(false);
      load();
    }
  }

  /** What a post still lacks before it goes out, from its stored document; empty while that is being read. */
  const missingFor = (slug: string) => {
    const doc = docOf(items?.find((row) => row.slug === slug));
    return doc ? missingOfDoc(doc) : [];
  };

  /** Moving a post onto a day says what it still needs before then (M334); the move itself is never held back. */
  async function reschedule(slug: string, title: string, next: DocStatus, at: string | null, before: { status: DocStatus; at: string | null; published: string | null }) {
    let note = "";
    const row = items?.find((candidate) => candidate.slug === slug);
    const answer = next === "published" ? await askPublish([row ?? { slug, title, kind: "post" }]) : { email: true };
    if (!answer) return;
    if (next === "scheduled" && before.status !== "scheduled" && row) {
      const doc = await ensure(row);
      const missing = doc ? missingOfDoc(doc) : missingFor(slug);
      if (missing.length) note = `. Still needs ${listMissing(missing).toLowerCase()}`;
    }
    return run(() => adminChangeLifecycle(slug, next, at, answer), "That didn't work. Try again.", {
      text:
        (next === "scheduled" && at ? `Moved “${title}” to ${TIME_OF_DAY(at)}` : next === "draft" ? `Moved “${title}” back to drafts` : `Published “${title}”`) + note,
      undo: () => adminRestoreLifecycle({ slug, status: before.status, scheduled_at: before.at, published_at: before.published }),
    });
  }

  function dropOnDay(key: string, minutes?: number, draftSlug?: string) {
    const what = draftSlug ? { slug: draftSlug, scheduledAt: null } : dragged;
    const idea = lane.ideas.find((candidate) => candidate.id === draggedIdea);
    setDragged(null);
    setDraggedIdea(null);
    setDropOn(null);
    setSelected(key);
    if (idea) {
      const fields = { title: idea.title, topic: idea.topic, note: idea.note };
      void run(() => adminUpdateIdea(idea.id, { ...fields, target_date: key }), "That idea wasn't moved.", {
        text: `Moved the idea “${idea.title}” to ${SHORT_DATE.format(parseDayKey(key))}`,
        undo: () => adminUpdateIdea(idea.id, { ...fields, target_date: idea.target_date }),
      });
      return;
    }
    if (!what) return;
    const row = items?.find((candidate) => candidate.slug === what.slug);
    const at = minutes !== undefined ? timeOnDayAt(key, minutes) : what.scheduledAt ? moveToDay(what.scheduledAt, key) : slotTimeOn(key, slots);
    void reschedule(what.slug, row?.title ?? what.slug, "scheduled", at, {
      status: what.scheduledAt ? "scheduled" : "draft",
      at: what.scheduledAt,
      published: null,
    });
  }

  /** What a drop on `key` would do, said on the day before the pointer lets go (M328). */
  function dropHint(key: string): string | null {
    if (draggedIdea) return "Date the idea";
    if (!dragged) return null;
    const at = dragged.scheduledAt ? moveToDay(dragged.scheduledAt, key) : slotTimeOn(key, slots);
    const minutes = minutesOf(at);
    const lift = liftAt(key, minutes, slots);
    return `${clock(minutes)}${lift !== null ? ` · +${lift}%` : ""}`;
  }

  function showPreview(slug: string, element: HTMLElement) {
    window.clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(() => {
      const row = items?.find((candidate) => candidate.slug === slug);
      if (!row) return;
      void ensure(row);
      if (row.status === "published" && reach === null) {
        adminDocumentViews().then(
          (views) => setReach(new Map(views.documents.map((entry) => [entry.slug, entry.views_30d]))),
          () => setReach(new Map()),
        );
      }
      setPreview({ row, at: element });
    }, PREVIEW_DELAY_MS);
  }

  function hidePreview() {
    window.clearTimeout(previewTimer.current);
    setPreview(null);
  }

  function pickDay(key: string, at: Anchor) {
    setSelected(key);
    hidePreview();
    const day = weeks.flatMap((w) => w.days).find((candidate) => candidate.key === key);
    const open = !!day && !day.isPast && !day.events.some((event) => event.kind !== "slot");
    setQuick(open ? { key, at } : null);
  }

  /** Holding a finger on a day adds to it whatever it already holds; a day that is over takes nothing more. */
  function holdDay(key: string, at: Anchor) {
    setSelected(key);
    if (key >= todayKey) setQuick({ key, at });
  }

  /** Moves several posts and puts them all back on Undo; if one fails, the ones already moved go back at once. */
  function moveMany(moves: Move[], text: string) {
    const revert = (move: Move) => adminChangeLifecycle(move.slug, move.from ? "scheduled" : "draft", move.from);
    return run(
      async () => {
        const done: Move[] = [];
        try {
          for (const move of moves) {
            await adminChangeLifecycle(move.slug, "scheduled", move.to);
            done.push(move);
          }
        } catch (failure) {
          for (const move of done.reverse()) await revert(move).catch(() => undefined);
          throw failure;
        }
      },
      "Nothing was moved. Try again.",
      {
        text,
        undo: async () => {
          for (const move of moves) await revert(move);
        },
      },
    );
  }

  function applyPlan() {
    if (!plan) return Promise.resolve();
    return reschedule(plan.slug, plan.title, "scheduled", plan.at, { status: "draft", at: null, published: null });
  }

  const dayActions = {
    change: (slug: string, next: DocStatus, at: string | null) => {
      const row = items?.find((candidate) => candidate.slug === slug);
      return reschedule(slug, row?.title ?? slug, next, at, {
        status: row?.status ?? "draft",
        at: row?.scheduled_at ?? null,
        published: row?.published_at ?? null,
      });
    },
    setDue: (slug: string, due: string | null) =>
      run(() => adminSetDueDate(slug, due), "The due date wasn't saved."),
    checks: missingFor,
    addIdea: (title: string, targetDate: string) =>
      run(() => adminCreateIdea({ title, topic: null, target_date: targetDate, note: "" }), "That idea wasn't saved."),
    startDraft: (ideaId: string) =>
      run(async () => {
        const { slug } = await adminStartDraftFromIdea(ideaId);
        router.push(`/admin/edit/${slug}`);
      }, "That draft wasn't started."),
    clearIdeaDate: (ideaId: string) => {
      const idea = lane.ideas.find((candidate) => candidate.id === ideaId);
      if (!idea) return Promise.resolve();
      return run(() => adminUpdateIdea(ideaId, { title: idea.title, topic: idea.topic, note: idea.note, target_date: null }), "That idea wasn't changed.");
    },
    applyPlan,
    moveMany,
    scheduleHere: (slug: string) => Promise.resolve(dropOnDay(selected, undefined, slug)),
    dismissPlan: () => plan && setDismissedPlans((current) => [...current, `${plan.slug}|${plan.dayKey}`]),
  };

  function show(key: string) {
    setSelected(key);
    const date = parseDayKey(key);
    setMonth((current) =>
      current.year === date.getFullYear() && current.month === date.getMonth() ? current : { year: date.getFullYear(), month: date.getMonth() },
    );
  }

  function moveSelection({ days = 0, months = 0 }: { days?: number; months?: number }) {
    let next = selected;
    if (days) next = shiftDate(next, days);
    if (months) next = shiftIsoMonth(next, months);
    show(next);
  }

  function shiftMonth(delta: number) {
    if (view === "week") {
      show(shiftDate(selected, delta * 7));
      return;
    }
    const step = view === "year" ? 12 : 1;
    const d = new Date(month.year, month.month + delta * step, 1);
    setMonth({ year: d.getFullYear(), month: d.getMonth() });
  }

  /** A swipe turns the month and takes the picked day along, so the day's agenda under the grid is one of the month in view. */
  function turnMonth(delta: -1 | 1) {
    const { year, month: index } = month;
    const day = parseDayKey(selected).getDate();
    const last = new Date(year, index + delta + 1, 0).getDate();
    show(dayKey(new Date(year, index + delta, Math.min(day, last))));
  }

  function goToday() {
    const now = new Date();
    setMonth({ year: now.getFullYear(), month: now.getMonth() });
    setSelected(dayKey(now));
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if (event.defaultPrevented) return;
      if (key === ".") {
        goToday();
      } else if (VIEW_KEYS[key]) {
        setView(VIEW_KEYS[key]);
      } else if (key === "i") {
        const field = document.querySelector<HTMLInputElement>(".c-idea-in");
        if (field) {
          event.preventDefault();
          field.focus();
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // A tip's button links here with a week or a moment to show.
  useEffect(() => {
    const link = calendarLink(search);
    if (!link) return;
    setView("week");
    if (link.day) show(link.day);
    setReveal(true);
    // Spent, so the same link works again.
    router.replace("/admin/calendar", { scroll: false });
  }, [search, router]);

  // The tips sit above the grid, so the scroll waits for them as well as the posts.
  const settled = items !== null && insights.state.mode !== "checking";
  useEffect(() => {
    if (!reveal || !settled) return;
    layout.current?.scrollIntoView({ block: "start", behavior: motionIsReduced() ? "auto" : "smooth" });
    setReveal(false);
  }, [reveal, settled]);

  const head = (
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
      <div className="c-title-links">
        <FeedPanel />
        <Link className="c-link" href="/admin">
          Library →
        </Link>
      </div>
    </div>
  );
  if (items === null && loadError) {
    return (
      <div className="c-page">
        <div className="c-wrap">
          {head}
          <LoadError title="The calendar could not be loaded" reason={loadError} onRetry={load} />
        </div>
      </div>
    );
  }
  if (items === null) {
    return (
      <div className="c-page" aria-busy="true">
        <div className="c-wrap">
          {head}
          <RowsWaiting count={1} height={72} />
          <div className="c-grid">
            <RowsWaiting of="the calendar" count={5} height={96} />
          </div>
        </div>
      </div>
    );
  }

  const monthStart = new Date(month.year, month.month, 1);
  const monthEnd = new Date(month.year, month.month + 1, 1);
  const streak = publishingStreak(items, today);
  const queue = upNext(items);
  const shownWeeks = view === "week" ? weeks.filter((w) => w.days.some((d) => d.key === selected)).slice(0, 1) : weeks;
  const selectedDay = weeks.flatMap((w) => w.days).find((d) => d.key === selected);
  const dayEvents = events.get(selected) ?? [];

  const inThisMonth = [...events.entries()]
    .filter(([key]) => key >= dayKey(monthStart) && key < dayKey(monthEnd))
    .flatMap(([, list]) => list);
  const monthIsEmpty = inThisMonth.length === 0 && monthEnd.getTime() > new Date(today.getFullYear(), today.getMonth(), 1).getTime();
  const byTopic = new Map<string, number>();
  for (const event of inThisMonth) if (event.topic) byTopic.set(event.topic, (byTopic.get(event.topic) ?? 0) + 1);
  const weekDays = view === "week" ? (shownWeeks[0]?.days ?? []) : [];
  const title =
    view === "year"
      ? String(month.year)
      : view === "week" && weekDays.length
        ? `Week ${shownWeeks[0].number} · ${weekRange(weekDays[0].date, weekDays[6].date)}`
        : MONTH_YEAR.format(monthStart);
  const peaks = slotBands(slots)
    .sort((a, b) => b.lift - a.lift)
    .slice(0, 2)
    .map((band) => `${weekdayName(weekOrder()[band.column])} ${formatWallTime(band.hour, 0)}`);

  /** The month in view, or one beside it while a finger drags them. */
  const monthGrid = (offset: -1 | 0 | 1) => (
    <MonthGrid
      label={MONTH_YEAR.format(new Date(month.year, month.month + offset, 1))}
      weeks={offset === 0 ? weeks : monthWeeks(month.year, month.month + offset, events, slots, today, quiet)}
      dropHint={dropOn ? dropHint(dropOn) : null}
      digest={digestOn}
      routines={routines}
      checks={missingFor}
      onHover={showPreview}
      onLeave={hidePreview}
      selected={selected}
      dropTarget={dropOn}
      draggingSlug={dragged?.slug}
      draggingIdea={draggedIdea}
      topic={topic}
      onPick={pickDay}
      onHold={holdDay}
      onMove={moveSelection}
      onDragStart={(event: DayEvent) => {
        hidePreview();
        if (event.kind === "idea" && event.ideaId) setDraggedIdea(event.ideaId);
        else if (event.slug) setDragged({ slug: event.slug, scheduledAt: event.at ?? null });
      }}
      onDragEnd={() => {
        setDragged(null);
        setDraggedIdea(null);
        setDropOn(null);
      }}
      onDragOver={(day: CalendarDay) => (dragged || draggedIdea) && !day.isPast && setDropOn(day.key)}
      onDrop={(day: CalendarDay) => !day.isPast && dropOnDay(day.key)}
    />
  );

  return (
    <div className="c-page">
      <div className="c-wrap">
        {head}

        <PageContextOf
          id="calendar"
          label={title}
          tip="The dates on screen and the day that is open"
          text={`The publishing calendar shows ${title}${topic ? `, only the topic ${topic}` : ""}, with ${plural(inThisMonth.length, "thing")} on it. The open day is ${selected}: ${dayEvents.length ? dayEvents.map((event) => `“${event.title}” (${event.kind})`).join(", ") : "nothing planned"}.`}
          outside={false}
        />
        <SummaryTiles items={items} month={month} goal={goal} streak={streak} queue={queue} slots={slots} today={today} />

        <div className="c-top">
          <h2>{title}</h2>
          <div className="c-nav">
            <button className="c-nb" type="button" aria-label={view === "year" ? "Previous year" : view === "week" ? "Previous week" : "Previous month"} onClick={() => shiftMonth(-1)}>
              <LineIcon name="previous" />
            </button>
            <button className="c-tb" type="button" onClick={goToday}>
              Today
            </button>
            <button className="c-nb" type="button" aria-label={view === "year" ? "Next year" : view === "week" ? "Next week" : "Next month"} onClick={() => shiftMonth(1)}>
              <LineIcon name="next" />
            </button>
          </div>
          <YearStrip
            counts={postsPerMonth(items, month.year)}
            year={month.year}
            current={view === "year" ? -1 : month.month}
            onJump={(m) => {
              setMonth({ year: month.year, month: m });
              if (view === "year") setView("month");
            }}
          />
          <span className="sp" />
          {view === "week" && (
            <span className="c-meta">
              Times in {ZONE_NAME}
              {peaks.length > 0 && ` · readers peak ${peaks.join(" and ")}`}
            </span>
          )}
          <div className="c-views">
            {(["month", "week", "year", "list"] as View[]).map((v) => (
              <button key={v} type="button" className={view === v ? "on" : ""} aria-pressed={view === v} onClick={() => setView(v)}>
                {v[0].toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {byTopic.size > 0 && view !== "year" && (
          <ScrollStrip className="c-chips" label="Filter by topic" selected={topic}>
            <button type="button" className={`c-chip${topic === null ? " on" : ""}`} aria-pressed={topic === null} onClick={() => setTopic(null)}>
              All <b>{inThisMonth.length}</b>
            </button>
            {[...byTopic.entries()].map(([name, count]) => (
              <button key={name} type="button" className={`c-chip${topic === name ? " on" : ""}`} aria-pressed={topic === name} onClick={() => setTopic(topic === name ? null : name)}>
                <i style={{ background: topicColor(name) }} />
                {name} <b>{count}</b>
              </button>
            ))}
            <span className="sp" />
            <span className="c-meta">Topic mix this month</span>
            <span className="c-mix" role="img" aria-label={[...byTopic.entries()].map(([name, count]) => `${name} ${count}`).join(", ")}>
              {[...byTopic.entries()].map(([name, count]) => (
                <i key={name} style={{ flex: count, background: topicColor(name) }} />
              ))}
            </span>
          </ScrollStrip>
        )}

        {view === "month" && monthIsEmpty && (
          <div className="c-empty" role="status">
            <b>Nothing planned in {monthName(monthStart.getMonth() + 1)}</b>
            <span>{plan ? `“${plan.title}” can go on ${SHORT_DATE.format(parseDayKey(plan.dayKey))}.` : "Start with an idea, or write a draft to schedule."}</span>
            <span className="sp" />
            {plan && (
              <button type="button" className="k-btn xs go" disabled={busy} onClick={() => void applyPlan()}>
                Plan {monthName(monthStart.getMonth() + 1)}
              </button>
            )}
            <button type="button" className="k-btn xs" onClick={() => document.querySelector<HTMLInputElement>(".c-idea-in")?.focus()}>
              New idea
            </button>
          </div>
        )}

        {error && <ErrorNote>{error}</ErrorNote>}
        <InsightLines insights={insights} />

        <div className="c-layout" ref={layout}>
          <div className="c-main" data-panel-main>
            {view === "list" ? (
              <MonthList weeks={weeks} onPick={show} />
            ) : view === "year" ? (
              <YearView
                year={month.year}
                events={events}
                todayKey={todayKey}
                onPick={(key) => {
                  show(key);
                  setView("month");
                }}
              />
            ) : view === "week" ? (
              <WeekView
                days={weekDays}
                slots={slots}
                selected={selected}
                topic={topic}
                now={today}
                externalDrag={(!!dragged && !dragged.scheduledAt) || draggedIdea !== null}
                digest={digestOn}
                routines={routines}
                checks={missingFor}
                ghosts={ghostSlots(insights.state.mode === "agent" ? insights.state.data.insights : [], weekDays.map((day) => day.key))}
                onHover={showPreview}
                onLeave={hidePreview}
                onPick={pickDay}
                onReschedule={(slug, title, at) => {
                  const row = items.find((candidate) => candidate.slug === slug);
                  void reschedule(slug, title, "scheduled", at, { status: "scheduled", at: row?.scheduled_at ?? null, published: null });
                }}
                onDropExternal={(key, minutes) => dropOnDay(key, minutes)}
              />
            ) : (
              <MonthSwipe shown={dayKey(monthStart)} onStep={turnMonth} beside={monthGrid}>
                {monthGrid(0)}
              </MonthSwipe>
            )}
            <div className="c-key">
              <span className="sw pub" />
              <span>Published</span>
              <span className="sw sch" />
              <span>Scheduled</span>
              <span className="sw due" />
              <span>Draft due</span>
              <span className="sw idea" />
              <span>Idea</span>
              <span className="sw slot" />
              <span>Best slot</span>
              <span className="sw td" />
              <span>Today</span>
            </div>
          </div>

          <div className="c-rail" data-panel="right">
            <div className="c-rail-in">
              <DayCard
                dayKeyValue={selected}
                events={dayEvents}
                isSlot={selectedDay?.events[0]?.kind === "slot"}
                quietDays={selectedDay?.quietDays ?? null}
                plan={view === "year" ? null : plan}
                drafts={drafts}
                rows={items}
                slots={slots}
                todayKey={todayKey}
                digestAt={digestOn.get(selected) ?? null}
                routines={routines.get(selected) ?? []}
                busy={busy}
                actions={dayActions}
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
      {quick && (
        <QuickAdd
          dayKeyValue={quick.key}
          at={quick.at}
          drafts={drafts}
          busy={busy}
          onClose={() => setQuick(null)}
          onSchedule={(slug) => {
            setQuick(null);
            dropOnDay(quick.key, undefined, slug);
          }}
          onIdea={(ideaTitle) => {
            setQuick(null);
            void dayActions.addIdea(ideaTitle, quick.key);
          }}
          onNewPost={() => router.push(`/admin/new?due=${quick.key}`)}
        />
      )}
      {preview && <HoverPreview target={preview} doc={docOf(preview.row)} reach={preview.row.status === "published" ? (reach === null ? undefined : (reach.get(preview.row.slug) ?? null)) : undefined} />}
    </div>
  );
}
