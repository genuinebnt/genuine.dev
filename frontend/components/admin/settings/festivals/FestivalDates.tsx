"use client";

import { useState, type ReactNode } from "react";
import { MOVING, SHOWERS, dayIn, easterSunday, isMoving, nextSpan, partsOf, yearsAhead, type Day, type EasterSeason, type Festival, type MovingFestival, type Season, type Seasons, type Shower } from "../../../../lib/festivals";
import { Select } from "../../../ui/Select";
import SettingField from "../SettingField";
import { Segmented } from "../controls";
import { dayWords, monthName, spanWords, writtenDay, writtenDayWords } from "./words";

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const two = (n: number) => String(n).padStart(2, "0");
const MONTH_OPTIONS = DAYS_IN_MONTH.map((_, i) => ({ value: two(i + 1), label: monthName(i) }));
const EASTER_LENGTHS: { value: EasterSeason["lasts"]; label: string }[] = [
  { value: "weekend", label: "Weekend" },
  { value: "week", label: "Whole week" },
];

/** A day of any year. A month too short for the day takes its last one. */
function MonthDayField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [month, day] = value.split("-");
  const days = DAYS_IN_MONTH[Number(month) - 1];
  return (
    <span className="fst-day">
      <Select ariaLabel={`${label}, day`} value={day} options={Array.from({ length: days }, (_, i) => ({ value: two(i + 1), label: String(i + 1) }))} onChange={(next) => onChange(`${month}-${next}`)} />
      <Select ariaLabel={`${label}, month`} value={month} options={MONTH_OPTIONS} onChange={(next) => onChange(`${next}-${two(Math.min(Number(day), DAYS_IN_MONTH[Number(next) - 1]))}`)} />
    </span>
  );
}

function YearlyDates({ season, onChange }: { season: Season; onChange: (change: Partial<Season>) => void }) {
  return (
    <div className="fst-dates">
      <MonthDayField label="First day" value={season.from} onChange={(from) => onChange({ from })} />
      <span>to</span>
      <MonthDayField label="Last day" value={season.to} onChange={(to) => onChange({ to })} />
    </div>
  );
}

/** The day of a festival that moves, one year at a time. A year that is set back to the calendar's own day is no longer a correction. */
function MovingDates({ festival, seasons, today, onChange }: { festival: MovingFestival; seasons: Seasons; today: Day; onChange: (days: Record<string, string>) => void }) {
  const next = nextSpan(seasons, festival, today);
  const years = yearsAhead(festival, partsOf(next?.last ?? today).year);
  const [picked, setPicked] = useState<number | null>(null);
  if (years.length === 0) return <span className="set-help">No dates are written down for the years ahead.</span>;
  const year = picked !== null && years.includes(picked) ? picked : years[0];
  const { [year]: corrected, ...others } = seasons[festival].days;
  const written = writtenDay(festival, year);
  return (
    <div className="fst-dates">
      <Select ariaLabel="Year" value={String(year)} options={years.map((each) => ({ value: String(each), label: String(each) }))} onChange={(value) => setPicked(Number(value))} />
      <MonthDayField label={MOVING[festival].day} value={corrected ?? written} onChange={(day) => onChange(day === written ? others : { ...others, [year]: day })} />
      {corrected && (
        <button type="button" className="k-btn xs" onClick={() => onChange(others)}>
          Use {writtenDayWords(festival, year)}
        </button>
      )}
    </div>
  );
}

function movingWords(festival: MovingFestival, seasons: Seasons, today: Day | null): string {
  const next = today === null ? null : nextSpan(seasons, festival, today);
  if (!next) return "Moves every year.";
  const day = dayIn(seasons, festival, partsOf(next.last).year)!;
  return `Moves every year. ${MOVING[festival].day} is ${dayWords(day)} ${partsOf(day).year}, and the site is dressed from ${spanWords(next)}. Correct a year here if your calendar says another day.`;
}

function ShowerPicks({ picked, onChange }: { picked: Shower[]; onChange: (showers: Shower[]) => void }) {
  // Kept in the order they come in the year, whatever order they were picked in.
  const toggle = (shower: Shower) => onChange((Object.keys(SHOWERS) as Shower[]).filter((each) => (each === shower) !== picked.includes(each)));
  return (
    <div className="k-chips" role="group" aria-label="Meteor showers">
      {(Object.keys(SHOWERS) as Shower[]).map((shower) => (
        <button key={shower} type="button" className={`k-chip${picked.includes(shower) ? " on" : ""}`} aria-pressed={picked.includes(shower)} onClick={() => toggle(shower)}>
          {SHOWERS[shower].name}
        </button>
      ))}
    </div>
  );
}

function easterWords(seasons: Seasons, today: Day | null): string {
  const next = today === null ? null : nextSpan(seasons, "easter", today);
  if (!next) return "Moves every year.";
  const { year } = partsOf(next.last);
  return `Moves every year. Easter Sunday is ${dayWords(easterSunday(year))} ${year}.`;
}

/** When a festival shows: two days, a day for each year, how much of Easter, or which meteor showers. */
export function FestivalDates({
  festival,
  seasons,
  today,
  changed,
  onReset,
  onChange,
}: {
  festival: Festival;
  seasons: Seasons;
  today: Day | null;
  changed: boolean;
  onReset: () => void;
  onChange: <F extends Festival>(festival: F, change: Partial<Seasons[F]>) => void;
}) {
  const { help, field } = dateField();
  return (
    <SettingField id="festival-dates" label="Dates" changed={changed} onReset={onReset} help={help} wide={festival === "night_sky"}>
      {field}
    </SettingField>
  );

  function dateField(): { help: string; field: ReactNode } {
    if (festival === "easter") {
      return {
        help: easterWords(seasons, today),
        field: <Segmented label="How long Easter shows" value={seasons.easter.lasts} options={EASTER_LENGTHS} onChange={(lasts) => onChange("easter", { lasts })} />,
      };
    }
    if (festival === "night_sky") {
      return {
        help: "The two nights each meteor shower is at its best.",
        field: <ShowerPicks picked={seasons.night_sky.showers} onChange={(showers) => onChange("night_sky", { showers })} />,
      };
    }
    if (isMoving(festival)) {
      return {
        help: movingWords(festival, seasons, today),
        // Another festival starts at its own next year.
        field: today !== null && <MovingDates key={festival} festival={festival} seasons={seasons} today={today} onChange={(days) => onChange(festival, { days })} />,
      };
    }
    return { help: "The same every year.", field: <YearlyDates season={seasons[festival]} onChange={(change) => onChange(festival, change)} /> };
  }
}
