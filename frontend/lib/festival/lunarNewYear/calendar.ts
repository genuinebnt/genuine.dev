/**
 * New Year's Day of the Chinese calendar. The browser's own Chinese calendar is a day out in some years (it puts 2027 on 7 February), so the
 * days are written down.
 */
export const NEW_YEARS: Record<number, string> = { 2027: "02-06", 2028: "01-26", 2029: "02-13", 2030: "02-03", 2031: "01-23", 2032: "02-11", 2033: "01-31", 2034: "02-19", 2035: "02-08", 2036: "01-28" };
/** The Lantern Festival is on the fifteenth day, under the full moon. */
export const LAST_DAY = 15;

/** How far the first moon of the year has grown on a day: 0 on New Year's Day, 1 (full) at the Lantern Festival. Out of season it is a young crescent. */
export function moonOfTheYear(now: Date): number {
  const start = NEW_YEARS[now.getFullYear()];
  if (!start) return 0.3;
  const [month, day] = start.split("-").map(Number);
  const age = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(now.getFullYear(), month - 1, day).getTime()) / 86_400_000);
  return age < 0 || age >= LAST_DAY ? 0.3 : Math.max(0.12, age / (LAST_DAY - 1));
}
