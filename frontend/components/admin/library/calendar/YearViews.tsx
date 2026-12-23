import { dayKey, type DayEvent } from "../../../../lib/publishingCalendar";
import { weekColumn } from "../../../../lib/dates";
import { plural } from "../../../../lib/plural";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const INITIALS = "JFMAMJJASOND";
const STRIP_BAR_PX = 8;

/** Twelve small bars by the month title (M323): posts per month of the year; click one to jump there. */
export function YearStrip({ counts, year, current, onJump }: { counts: number[]; year: number; current: number; onJump: (month: number) => void }) {
  return (
    <span className="c-yr" role="group" aria-label={`Posts per month, ${year}`}>
      {counts.map((count, month) => (
        <button
          key={month}
          type="button"
          className={`c-ym${month === current ? " on" : ""}`}
          aria-label={`${MONTH_NAMES[month]} ${year}: ${plural(count, "post")}`}
          aria-current={month === current ? "date" : undefined}
          onClick={() => onJump(month)}
        >
          <i style={{ height: Math.max(3, count * STRIP_BAR_PX) }} />
          <b>{INITIALS[month]}</b>
        </button>
      ))}
    </span>
  );
}

/** The Year view (M323): twelve mini months with a dot per day that has a post; click a day to open it. */
export function YearView({
  year,
  events,
  todayKey,
  onPick,
}: {
  year: number;
  events: Map<string, DayEvent[]>;
  todayKey: string;
  onPick: (key: string) => void;
}) {
  return (
    <div className="c-year" role="grid" aria-label={`${year}`}>
      {MONTH_NAMES.map((name, month) => {
        const first = new Date(year, month, 1);
        const lead = weekColumn(first.getDay());
        const days = new Date(year, month + 1, 0).getDate();
        return (
          <section key={name} className="c-mini" aria-label={`${name} ${year}`}>
            <h4>{name}</h4>
            <div className="c-mini-grid">
              {Array.from({ length: lead }, (_, i) => (
                <span key={`b${i}`} />
              ))}
              {Array.from({ length: days }, (_, i) => {
                const key = dayKey(new Date(year, month, i + 1));
                const list = events.get(key) ?? [];
                const kind = list.find((e) => e.kind === "published")
                  ? "pub"
                  : list.find((e) => e.kind === "scheduled")
                    ? "sch"
                    : list.find((e) => e.kind === "due")
                      ? "due"
                      : list.some((e) => e.kind === "idea")
                        ? "idea"
                        : "";
                return (
                  <button
                    key={key}
                    type="button"
                    className={`${kind}${key === todayKey ? " today" : ""}`}
                    aria-label={`${new Date(year, month, i + 1).toDateString()}${list.length ? `, ${list.length} planned` : ""}`}
                    onClick={() => onPick(key)}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
