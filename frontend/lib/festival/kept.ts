import { withEveryFestival, type FestivalSettings, type SentFestivals } from "../festivals";

const KEY = "siteFestivals";

/** Keeps the owner's choice of themes in the browser, for a page that has to do without the server's answer. */
export function keepFestivals(settings: FestivalSettings) {
  try {
    const now = JSON.stringify(settings);
    if (localStorage.getItem(KEY) !== now) localStorage.setItem(KEY, now);
  } catch {
    // Storage refused: such a page is then a plain one.
  }
}

/** The owner's choice as this browser last saw it, or `null` where it never did. */
export function keptFestivals(): FestivalSettings | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as SentFestivals | null;
    return kept?.seasons ? withEveryFestival(kept) : null;
  } catch {
    return null;
  }
}
