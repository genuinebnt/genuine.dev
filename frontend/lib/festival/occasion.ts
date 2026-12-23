import { easterSunday, inYear, partsOf, type Day, type Festival } from "../festivals";
import { plural } from "../plural";

/** The day a festival is about, by its name in a sentence. Seasons and meteor nights have none. */
const OCCASIONS: Partial<Record<Festival, { name: string; on: (year: number) => Day }>> = {
  christmas: { name: "Christmas", on: (year) => inYear(year, "12-25") },
  new_year: { name: "New Year", on: (year) => inYear(year, "01-01") },
  valentine: { name: "Valentine's Day", on: (year) => inYear(year, "02-14") },
  easter: { name: "Easter", on: easterSunday },
  halloween: { name: "Halloween", on: (year) => inYear(year, "10-31") },
};
/** From further away than this nobody counts the days, and after the day itself the next one is a year away. */
const COUNTED = 40;

/** How long until the festival's own day, in words. */
export function untilOccasion(festival: Festival, today: Day): string | null {
  const occasion = OCCASIONS[festival];
  if (!occasion) return null;
  const { year } = partsOf(today);
  const days = Math.min(...[year, year + 1].map((each) => occasion.on(each) - today).filter((away) => away >= 0));
  if (days > COUNTED) return null;
  return days === 0 ? occasion.name : `${plural(days, "day")} to ${occasion.name}`;
}
