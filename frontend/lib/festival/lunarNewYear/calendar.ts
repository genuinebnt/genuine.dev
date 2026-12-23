import { MOVING, inYear, type Day } from "../../festivals";
import { DAY_MS } from "../../dates";

const { days, after } = MOVING.lunar_new_year;
const newYearsDay = (year: number): Day | null => {
  const day = (days as Record<number, string>)[year];
  return day ? inYear(year, day) : null;
};
const yearOf = (day: Day) => new Date(day * DAY_MS).getUTCFullYear();

/** How far the first moon of the year has grown on a day: 0 on New Year's Day, 1 (full) at the Lantern Festival. Out of season it is a young crescent. */
export function moonOfTheYear(day: Day): number {
  const start = newYearsDay(yearOf(day));
  const age = start === null ? -1 : day - start;
  return age < 0 || age > after ? 0.3 : Math.max(0.12, age / after);
}

const ANIMALS = ["rat", "ox", "tiger", "rabbit", "dragon", "snake", "horse", "goat", "monkey", "rooster", "dog", "pig"] as const;
export type Animal = (typeof ANIMALS)[number];
/** Whose year is being welcomed on a day: that of the next New Year whose Lantern Festival is still to come. */
export function animalOfTheYear(day: Day): Animal {
  const next = Object.entries(days).find(([year, date]) => inYear(Number(year), date) + after >= day);
  const welcomed = next ? Number(next[0]) : yearOf(day);
  return ANIMALS[(welcomed - 4) % 12];
}
