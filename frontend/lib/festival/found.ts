import type { Day, Outfit } from "../festivals";
import type { Found } from "./costume";

/** The day a reader pressed what is hidden in each theme's scene, kept in their own browser. */
const FOUND_KEY = "festivalFound";
/** What came of it stays for this many days, and then the reader can find it anew. */
const LASTS = 21;

type Kept = Partial<Record<Outfit, Day>>;
function readKept(): Kept {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(FOUND_KEY) ?? "{}");
    return typeof kept === "object" && kept !== null ? (kept as Kept) : {};
  } catch {
    return {};
  }
}

const foundSince = (day: Day | undefined, today: Day): Found => {
  if (typeof day !== "number" || day > today || today - day > LASTS) return 0;
  return day === today ? 1 : 2;
};
export const foundOn = (outfit: Outfit, today: Day): Found => foundSince(readKept()[outfit], today);

/** Keeps that it was pressed today. Returns whether anything is different for it: what has come of an earlier day stays. */
export function markFound(outfit: Outfit, today: Day): boolean {
  if (foundOn(outfit, today)) return false;
  try {
    localStorage.setItem(FOUND_KEY, JSON.stringify({ ...readKept(), [outfit]: today }));
    return true;
  } catch {
    return false;
  }
}
