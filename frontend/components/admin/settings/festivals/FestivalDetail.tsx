"use client";

import { useState } from "react";
import { FESTIVAL_NAME, previewAddress, type Festival, type Season } from "../../../../lib/festivals";
import { useLightMode } from "../../../../lib/useLightMode";
import { Select } from "../../../ui/Select";
import SettingField from "../SettingField";
import { Segmented } from "../controls";
import { monthName } from "./words";

const VIEWS = ["home", "article", "footer"] as const;
type View = (typeof VIEWS)[number];
const VIEW_LABEL: Record<View, string> = { home: "Home", article: "Article", footer: "Footer" };

/** What each festival does to the page, in the order the list below shows it. */
const DOES: Record<Festival, { where: string; what: string }[]> = {
  christmas: [
    { where: "Home", what: "Snowy valley, lit trees, a far train and sleigh" },
    { where: "Cards", what: "Snow, which slides off when you point at it" },
    { where: "Progress ring", what: "A wreath with small lights" },
    { where: "Footer", what: "Snow and a row of small firs" },
  ],
  new_year: [
    { where: "Home", what: "A harbour at five to twelve, with fireworks" },
    { where: "Cards", what: "Confetti, which jumps when you point at it" },
    { where: "Progress ring", what: "A clock; its marks light up as you read" },
    { where: "Footer", what: "A row of lit houses, and the odd rocket" },
  ],
};

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const two = (n: number) => String(n).padStart(2, "0");
const MONTH_OPTIONS = DAYS_IN_MONTH.map((_, i) => ({ value: two(i + 1), label: monthName(i) }));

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

/** One festival up close: how it looks on three pages, what it does, and its dates. */
export function FestivalDetail({
  festival,
  season,
  changed,
  onReset,
  onDates,
}: {
  festival: Festival;
  season: Season;
  changed: boolean;
  onReset: () => void;
  onDates: (change: Partial<Season>) => void;
}) {
  const [view, setView] = useState<View>("home");
  const light = useLightMode();
  const name = FESTIVAL_NAME[festival];
  return (
    <section className="ly-pn set-pn fst-det" aria-label={name}>
      <h5 className="ly-pnh">
        <span>{name}</span>
        <Segmented label="Page shown" value={view} options={VIEWS.map((value) => ({ value, label: VIEW_LABEL[value] }))} onChange={setView} />
      </h5>
      <div className="fst-view">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/festivals/${festival}-${view}-${light ? "light" : "dark"}.webp`} width={960} height={600} alt={`${VIEW_LABEL[view]} at ${name}`} />
      </div>
      <dl className="fst-does">
        {DOES[festival].map(({ where, what }) => (
          <div key={where}>
            <dt>{where}</dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
      <SettingField id="festival-dates" label="Dates" help="The same every year." changed={changed} onReset={onReset}>
        <div className="fst-dates">
          <MonthDayField label="First day" value={season.from} onChange={(from) => onDates({ from })} />
          <span>to</span>
          <MonthDayField label="Last day" value={season.to} onChange={(to) => onDates({ to })} />
        </div>
      </SettingField>
      <div className="fst-go">
        <a className="k-btn" href={previewAddress(festival)} target="_blank" rel="noreferrer">
          See it on the site
        </a>
        <small className="set-help">Only you, in that tab.</small>
      </div>
    </section>
  );
}
