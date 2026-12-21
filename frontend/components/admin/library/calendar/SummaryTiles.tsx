import { goalMeter, goalPhrase, recentMonths } from "../../../../lib/calendarPlan";
import type { AdminItem, PublishingSlot } from "../../../../lib/admin/types";
import { dueDateOf, localSlot, parseDayKey } from "../../../../lib/publishingCalendar";
import { slotLabel } from "../../../../lib/library";

const WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long" });
const SHORT_DATE = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric" });
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The four tiles above the grid (docs/redesign Calendar, M320): the month against the goal, what is
 * queued, drafts with a deadline, and the hours readers open posts.
 */
export default function SummaryTiles({
  items,
  month,
  goal,
  streak,
  queue,
  slots,
  today,
}: {
  items: AdminItem[];
  month: { year: number; month: number };
  /** Posts a month the owner aims for; `null` until the goal has loaded. */
  goal: number | null;
  streak: number;
  queue: AdminItem[];
  slots: PublishingSlot[];
  today: Date;
}) {
  const monthStart = new Date(month.year, month.month, 1);
  const monthEnd = new Date(month.year, month.month + 1, 1);
  const inMonth = (iso: string | null) => !!iso && new Date(iso) >= monthStart && new Date(iso) < monthEnd;
  const posts = items.filter((row) => row.kind === "post");
  const live = posts.filter((row) => row.status === "published" && inMonth(row.published_at)).length;
  const scheduled = posts.filter((row) => row.status === "scheduled" && inMonth(row.scheduled_at)).length;
  const meter = goal === null ? null : goalMeter(goal, live, scheduled, month, today);
  const due = items
    .filter((row) => row.status === "draft" && dueDateOf(row))
    .sort((a, b) => (dueDateOf(a) as string).localeCompare(dueDateOf(b) as string));
  const nextDue = due[0];

  return (
    <div className="c-sum">
      <div className="c-tile big">
        <small>{MONTH.format(monthStart).toUpperCase()}</small>
        <b>
          {live + scheduled} <i>{goal === null ? `post${live + scheduled === 1 ? "" : "s"} out or scheduled` : `of ${goal} posts planned`}</i>
        </b>
        {meter && (
          <span className="c-meter" role="img" aria-label={`${live} live, ${scheduled} scheduled, goal ${goal}`}>
            {meter.segments.map((segment, i) => (
              <i key={i} className={segment === "live" ? "g" : segment === "scheduled" ? "v" : ""} />
            ))}
            {meter.tick !== null && <u className="c-tick" style={{ left: `${Math.round(meter.tick * 100)}%` }} />}
          </span>
        )}
        <span>
          {goal !== null && meter ? `Goal: ${goalPhrase(goal)} · ${meter.state === "met" ? "goal met" : meter.state}` : "No goal loaded"}
          {streak > 0 ? ` · ${streak}-month streak` : " · no streak yet"}
        </span>
        <span className="c-streak" role="img" aria-label="Last twelve months">
          {recentMonths(items, today).map((mark, i) => (
            <i key={i} className={mark === "live" ? "g" : mark === "scheduled" ? "v" : ""} />
          ))}
        </span>
      </div>
      <div className="c-tile">
        <small>SCHEDULED</small>
        <b>{queue.length}</b>
        <span>{queue[0]?.scheduled_at ? `next ${slotLabel(queue[0].scheduled_at, today)}` : "nothing queued"}</span>
      </div>
      <div className="c-tile">
        <small>DRAFTS DUE</small>
        <b>{due.length}</b>
        <span>
          {nextDue ? `${nextDue.title} · ${SHORT_DATE.format(parseDayKey(dueDateOf(nextDue) as string))}` : "no deadlines set"}
        </span>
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
  );
}
