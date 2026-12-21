import { SHORT_DATE } from "./constants";
import { parseDayKey } from "../../../../lib/publishingCalendar";
import type { MonthPlan } from "../../../../lib/calendarPlan";

/**
 * "Plan the month" (docs/redesign Calendar, M322): the next draft to schedule and the open best slot to
 * put it on. A rule over drafts and slots, so it works with the assistant off; one tap schedules.
 */
export default function PlanCard({ plan, busy, onSchedule, onDismiss }: { plan: MonthPlan; busy: boolean; onSchedule: () => void; onDismiss: () => void }) {
  const day = SHORT_DATE.format(parseDayKey(plan.dayKey));
  const dueNote = plan.due ? ` It is due ${SHORT_DATE.format(parseDayKey(plan.due))}.` : "";
  return (
    <div className="k-ai-card">
      <div className="h">
        <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
        </svg>
        Plan the month
      </div>
      <p>
        “{plan.title}” is next in line.{dueNote} {day} is open and one of your best slots; schedule it there?
      </p>
      <div className="k-ai-acts">
        <button className="go" type="button" disabled={busy} onClick={onSchedule}>
          Schedule {day}
        </button>
        <button type="button" onClick={onDismiss}>
          Not yet
        </button>
      </div>
    </div>
  );
}
