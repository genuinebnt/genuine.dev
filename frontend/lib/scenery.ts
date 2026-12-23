import { DEFAULT_FESTIVALS, NO_PICK, SCENERY, SCENERY_PICK_KEY, endPreview, type FestivalSettings, type Scenery, type SceneryPick } from "./festivals";

/**
 * A reader's own scenery, kept in this browser like their theme. The boot script reads the same value before the first paint
 * (`festivalBootScript`).
 */
const SCENERY_PICK_EVENT = "scenery-pick-changed";

declare global {
  interface Window {
    /** The owner's settings, put there by the boot script for the parts of the page that never see the server's props. */
    __siteFestivals?: FestivalSettings;
  }
}
export const siteFestivals = (): FestivalSettings => window.__siteFestivals ?? DEFAULT_FESTIVALS;

export function parseSceneryPick(raw: string | null): SceneryPick {
  try {
    const { scenery, holidays } = (JSON.parse(raw ?? "{}") ?? {}) as Partial<Record<keyof SceneryPick, unknown>>;
    return { scenery: SCENERY.find((each) => each === scenery) ?? null, holidays: holidays !== false };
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
