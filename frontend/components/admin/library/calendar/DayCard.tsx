"use client";

import { holdsImportedWords } from "../../../../lib/imported";
import { type RoutineRun } from "../../../../lib/calendarRoutines";
import { fieldProps } from "@/lib/fieldKinds";
import { DateTimeField } from "@/components/ui/DateTimeField";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { isoFromLocalInput, localInputFromIso, type DocStatus } from "../../../../lib/lifecycle";
import { dueDateOf, parseDayKey, type DayEvent } from "../../../../lib/publishingCalendar";
import type { AdminItem } from "../../../../lib/admin/types";
import { topicOf } from "../../../../lib/library";
import { topicColor } from "../../../../lib/topic";
import type { MonthPlan } from "../../../../lib/calendarPlan";
import { KIND_COLOR, KIND_LABEL, LONG_DATE, SHORT_DATE, ZONE_NAME } from "./constants";
import AskAssistant from "../../assistant/AskAssistant";
import BulkMoves from "./BulkMoves";
import PlanCard from "./PlanCard";
import type { Move } from "../../../../lib/calendarMoves";
import type { PublishingSlot } from "../../../../lib/admin/types";
import { formatTime, formatWeekday } from "../../../../lib/dates";
import { motionIsReduced } from "../../../../lib/motion";
import { DURATION_MS, EASING } from "../../../../lib/motionTokens";
import { usePhone } from "../../../../lib/phone";

/** Events the day card spells out with their actions; the rest of a busy day is a list of links. */
const DETAILED_EVENTS = 3;
/** How many of a busy day's posts are listed before the owner asks for the rest. */
const LISTED_EVENTS = 5;

export type DayCardActions = {
  change: (slug: string, next: DocStatus, at: string | null) => Promise<void>;
  setDue: (slug: string, due: string | null) => Promise<void>;
  addIdea: (title: string, targetDate: string) => Promise<void>;
  startDraft: (ideaId: string) => Promise<void>;
  clearIdeaDate: (ideaId: string) => Promise<void>;
  /** What a scheduled post still lacks before it goes out; empty when it is ready or still being read. */
  checks: (slug: string) => { id: string; label: string }[];
  applyPlan: () => Promise<void>;
  moveMany: (moves: Move[], text: string) => Promise<void>;
  /** Schedules a draft on the picked day at its best slot: what a drag does, for a phone. */
  scheduleHere: (slug: string) => Promise<void>;
  dismissPlan: () => void;
};

/**
 * The right-hand card (docs/redesign Calendar): what the picked day holds and what can be done to it,
 * then Plan the month and the drafts that can be dragged onto a day.
 */
export default function DayCard({
  dayKeyValue,
  events,
  isSlot,
  quietDays,
  plan,
  drafts,
  rows,
  slots,
  todayKey,
  digestAt,
  routines,
  busy,
  actions,
  onDragDraft,
  onDragEnd,
}: {
  dayKeyValue: string;
  events: DayEvent[];
  isSlot: boolean;
  quietDays: number | null;
  plan: MonthPlan | null;
  drafts: AdminItem[];
  /** Every Library row, for the moves that touch several posts. */
  rows: AdminItem[];
  slots: PublishingSlot[];
  todayKey: string;
  /** When the newsletter digest goes out on this day, if it does. */
  digestAt: string | null;
  /** What the assistant's routines will do on this day. */
  routines: RoutineRun[];
  busy: boolean;
  actions: DayCardActions;
  onDragDraft: (slug: string) => void;
  onDragEnd: () => void;
}) {
  const [rescheduling, setRescheduling] = useState<string | null>(null);
  const [when, setWhen] = useState("");
  const [dueEditing, setDueEditing] = useState<string | null>(null);
  const [ideaTitle, setIdeaTitle] = useState("");
  const [wholeDay, setWholeDay] = useState<string | null>(null);
  const listed = wholeDay === dayKeyValue ? events.length : LISTED_EVENTS;
  const date = LONG_DATE.format(parseDayKey(dayKeyValue));
  const isPast = dayKeyValue < todayKey;
  const kind: DayEvent["kind"] | null = events[0]?.kind ?? (isSlot ? "slot" : null);

  const card = useRef<HTMLDivElement>(null);
  const phone = usePhone();
  const drawnDay = useRef(dayKeyValue);

  // On a phone the card stands under the month as its agenda, so another day fades in where the last one was.
  useLayoutEffect(() => {
    if (drawnDay.current === dayKeyValue) return;
    drawnDay.current = dayKeyValue;
    if (phone && !motionIsReduced()) card.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DURATION_MS.slow, easing: EASING.standard });
  }, [dayKeyValue, phone]);

  function submitIdea(event: FormEvent) {
    event.preventDefault();
    const title = ideaTitle.trim();
    if (!title) return;
    setIdeaTitle("");
    void actions.addIdea(title, dayKeyValue);
  }

  return (
    <div ref={card} className="c-card">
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
            {quietDays !== null
              ? `${quietDays} days with no post either side. An idea here keeps the rhythm.`
              : isSlot
                ? "Readers open the most posts around this time. Nothing is planned yet."
                : "Nothing planned."}
          </span>
        )}
      </div>

      {events.slice(0, DETAILED_EVENTS).map((event) => (
        <div key={event.slug ?? event.ideaId} className="c-dd">
          <span style={{ fontSize: 15, fontWeight: 600 }}>{event.title}</span>
          {event.kind === "published" && <span className="c-note">Live. Stats are in Analytics.</span>}
          {event.kind === "scheduled" && <span className="c-note">Goes out automatically, then emails subscribers.</span>}
          {event.kind === "scheduled" && event.slug && actions.checks(event.slug).length > 0 && (
            <div className="c-checks" role="status">
              <span>Before it goes out: {actions.checks(event.slug).map((item) => item.label.toLowerCase()).join(", ")}.</span>
              <Link className="k-btn xs go" href={`/admin/edit/${event.slug}`}>
                Fix in the editor
              </Link>
            </div>
          )}
          {event.kind === "due" && <span className="c-note">Your own due date for this draft.</span>}
          {event.kind === "idea" && <span className="c-note">An idea for this day. Nothing is planned until it becomes a draft.</span>}

          {event.kind === "scheduled" && event.at && event.slug && (
            <>
              <div className="ly-kv">
                <div>
                  <span>Time</span>
                  <b>
                    {formatWeekday(event.at, { local: true })} {formatTime(event.at, { local: true })}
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
                    void actions.change(event.slug, "scheduled", at);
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
                  <button className="k-btn xs" type="button" onClick={() => event.slug && void actions.change(event.slug, "published", null)}>
                    Publish now
                  </button>
                  <button className="k-btn xs ghost" type="button" onClick={() => event.slug && void actions.change(event.slug, "draft", null)}>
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

          {event.kind === "due" && event.slug && (
            <div className="c-acts">
              <Link className="k-btn go xs" href={`/admin/edit/${event.slug}`}>
                Open draft
              </Link>
              <button className="k-btn xs ghost" type="button" onClick={() => event.slug && void actions.setDue(event.slug, null)}>
                Clear due date
              </button>
            </div>
          )}

          {event.kind === "idea" && event.ideaId && (
            <div className="c-acts">
              <button className="k-btn go xs" type="button" disabled={busy} onClick={() => event.ideaId && void actions.startDraft(event.ideaId)}>
                Start draft
              </button>
              <button className="k-btn xs ghost" type="button" onClick={() => event.ideaId && void actions.clearIdeaDate(event.ideaId)}>
                Clear date
              </button>
            </div>
          )}
        </div>
      ))}
      {events.length > DETAILED_EVENTS && (
        <ul className="c-also" aria-label="Also on this day">
          {events.slice(DETAILED_EVENTS, listed).map((event) => (
            <li key={event.slug ?? event.ideaId}>{event.slug ? <Link href={`/admin/edit/${event.slug}`}>{event.title}</Link> : event.title}</li>
          ))}
        </ul>
      )}
      {events.length > listed && (
        <button type="button" className="k-btn xs ghost c-more" onClick={() => setWholeDay(dayKeyValue)}>
          Show {events.length - listed} more
        </button>
      )}

      <form className="c-acts" onSubmit={submitIdea}>
        <input {...fieldProps("text")}
          className="k-inp c-idea-in"
          value={ideaTitle}
          onChange={(e) => setIdeaTitle(e.target.value)}
          placeholder="An idea for this day"
          aria-label={`New idea for ${date}`}
        />
        <button className="k-btn xs" type="submit" disabled={!ideaTitle.trim() || busy}>
          Add idea
        </button>
      </form>

      <AskAssistant
        className="k-btn xs c-ask"
        thing={{
          id: `day:${dayKeyValue}`,
          label: date,
          text: `The owner asks about ${dayKeyValue} on the publishing calendar. ${events.length ? `On that day: ${events.map((event) => `“${event.title}” (${event.kind}${event.slug ? `, slug: ${event.slug}` : ""})`).join("; ")}.` : "Nothing is planned on it."} Drafts in flight: ${drafts.length ? drafts.map((draft) => `“${draft.title}” (slug: ${draft.slug})`).join("; ") : "none"}.`,
          outside: drafts.some(holdsImportedWords),
        }}
        draft={events.length ? `Is everything ready for ${date}?` : `Which of my drafts fits ${date} best, and what does it still need?`}
      />

      {routines.length > 0 && (
        <span className="c-note">
          ⟳ The assistant runs {routines.map((run) => `${run.name} at ${formatTime(run.at, { local: true })}`).join(", ")}. <Link href="/admin/settings/workflows">Workflows</Link>
        </span>
      )}

      {digestAt && (
        <span className="c-note">
          ✉ The newsletter digest goes out at {formatTime(digestAt, { local: true })}. <Link href="/admin/settings/newsletter">Settings</Link>
        </span>
      )}

      <BulkMoves rows={rows} slots={slots} dayKeyValue={dayKeyValue} todayKey={todayKey} busy={busy} onMove={actions.moveMany} />

      {plan && <PlanCard plan={plan} busy={busy} onSchedule={() => void actions.applyPlan()} onDismiss={actions.dismissPlan} />}

      <div className="k-lab">
        Drafts in flight<span className="c-drag-tip">, drag a card onto a day to schedule it</span>
      </div>
      <div className="c-drafts">
        {drafts.length === 0 && <p className="k-cap">No drafts. Start one from New post.</p>}
        {drafts.map((draft) => {
          const topic = topicOf(draft);
          const due = dueDateOf(draft);
          return (
            <div key={draft.slug} className="c-draft">
              <div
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
                  <span>{due ? `due ${SHORT_DATE.format(parseDayKey(due))}` : `${draft.reading_min} min`}</span>
                </div>
              </div>
              <div className="c-due">
                {dueEditing === draft.slug ? (
                  <DateTimeField
                    dateOnly
                    className="c-when"
                    value={due ?? ""}
                    ariaLabel={`Due date for ${draft.title}`}
                    onChange={(value) => {
                      setDueEditing(null);
                      void actions.setDue(draft.slug, value || null);
                    }}
                  />
                ) : (
                  <button type="button" className="k-btn xs ghost" onClick={() => setDueEditing(draft.slug)}>
                    {due ? "Change due date" : "Set due date"}
                  </button>
                )}
                {!isPast && (
                  <button type="button" className="k-btn xs" disabled={busy} onClick={() => void actions.scheduleHere(draft.slug)}>
                    Schedule here
                  </button>
                )}
                {due && dueEditing !== draft.slug && (
                  <button type="button" className="k-btn xs ghost" onClick={() => void actions.setDue(draft.slug, null)}>
                    Clear
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
