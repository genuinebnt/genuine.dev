import { NO_PICK, PACES, SCENERY, SCENERY_PICK_KEY, VISIT_ENDS_AFTER, VISIT_KEY, endPreview, type Clock, type FestivalSettings, type Scenery, type SceneryPick } from "./festivals";

/**
 * A reader's own scenery, kept in this browser like their theme. The boot script reads the same value before the first paint
 * (`festivalBootScript`).
 */
const SCENERY_PICK_EVENT = "scenery-pick-changed";

declare global {
  interface Window {
    /** The owner's settings, put there by the boot script for the Appearance menu, and only where readers may choose. */
    __siteFestivals?: FestivalSettings;
  }
}
export const siteFestivals = (): FestivalSettings | null => window.__siteFestivals ?? null;

export function parseSceneryPick(raw: string | null): SceneryPick {
  try {
    const { scenery, turns, holidays } = (JSON.parse(raw ?? "{}") ?? {}) as Partial<Record<keyof SceneryPick, unknown>>;
    return { scenery: SCENERY.find((each) => each === scenery) ?? null, turns: PACES.find((each) => each === turns) ?? null, holidays: holidays !== false };
  } catch {
    return NO_PICK;
  }
}

export function readSceneryPick(): SceneryPick {
  try {
    return parseSceneryPick(localStorage.getItem(SCENERY_PICK_KEY));
  } catch {
    return NO_PICK;
  }
}

export function writeSceneryPick(change: Partial<SceneryPick>) {
  try {
    localStorage.setItem(SCENERY_PICK_KEY, JSON.stringify({ ...readSceneryPick(), ...change }));
  } catch {
    return;
  }
  endPreview();
  window.dispatchEvent(new Event(SCENERY_PICK_EVENT));
}

/** Calls back when the reader picks, in this tab or another. Returns how to stop. */
export function onSceneryPick(changed: () => void): () => void {
  const inOtherTab = (event: StorageEvent) => {
    if (event.key === SCENERY_PICK_KEY || event.key === null) changed();
  };
  window.addEventListener(SCENERY_PICK_EVENT, changed);
  window.addEventListener("storage", inOtherTab);
  return () => {
    window.removeEventListener(SCENERY_PICK_EVENT, changed);
    window.removeEventListener("storage", inOtherTab);
  };
}

/** What a reader can choose from: the seasons only where the owner lets any of the festivals show. */
export const offeredScenery = ({ on }: FestivalSettings): readonly Scenery[] => SCENERY.filter((scenery) => on || scenery !== "seasons");

/** The visit this page is part of, by the time since the last one. */
function visitNow(now: number): number {
  try {
    const { count, last } = (JSON.parse(localStorage.getItem(VISIT_KEY) ?? "{}") ?? {}) as Partial<Record<"count" | "last", number>>;
    return (count || 0) + (now - (last ?? now) > VISIT_ENDS_AFTER ? 1 : 0);
  } catch {
    return 0;
  }
}
/** Keeps that this page was opened. Only worlds that change with each visit need it. */
export function countVisit() {
  const now = Date.now();
  try {
    localStorage.setItem(VISIT_KEY, JSON.stringify({ count: visitNow(now), last: now }));
  } catch {
    // Storage refused: then every page is part of the first visit.
  }
}
export function clockNow(): Clock {
  const now = new Date();
  return { hour: now.getHours(), visit: visitNow(now.getTime()) };
}
