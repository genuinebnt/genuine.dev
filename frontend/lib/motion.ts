import { DURATION_MS } from "./motionTokens";

/**
 * The reader's Motion switches in the Appearance popover (Themes board). Kept in
 * this browser, like the reading prefs. Animated accent words defaults to what the
 * owner set; reduce motion is the reader's alone, for when the OS setting isn't
 * the whole story.
 */
export const MOTION_PREFS_KEY = "motionPrefs";

export type MotionPrefs = {
  /** `null` until the reader picks: the owner's setting stands. */
  accentWords: boolean | null;
  reduceMotion: boolean;
  /** Whether the festival drawings move. `null` until the reader picks: the owner's setting stands. */
  festivalAnimation: boolean | null;
};

export function parseMotionPrefs(raw: string | null): MotionPrefs {
  let stored: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object") stored = parsed as Record<string, unknown>;
  } catch {
    // An unreadable value is the same as none.
  }
  return {
    accentWords: typeof stored.accentWords === "boolean" ? stored.accentWords : null,
    reduceMotion: stored.reduceMotion === true,
    festivalAnimation: typeof stored.festivalAnimation === "boolean" ? stored.festivalAnimation : null,
  };
}

export function readMotionPrefs(): MotionPrefs {
  if (typeof window === "undefined") return parseMotionPrefs(null);
  try {
    return parseMotionPrefs(localStorage.getItem(MOTION_PREFS_KEY));
  } catch {
    return parseMotionPrefs(null);
  }
}

/** Mirrored by the boot script, which applies the same before first paint. */
export function applyMotion(prefs: MotionPrefs, siteAccentWords: boolean) {
  const root = document.documentElement;
  if (prefs.accentWords ?? siteAccentWords) delete root.dataset.accentWords;
  else root.dataset.accentWords = "off";
  // The owner's "Off" (data-site-motion) is the same switch chosen for everyone, so a reader's own change leaves it on.
  if (prefs.reduceMotion || root.dataset.siteMotion === "off") root.dataset.motion = "reduce";
  else delete root.dataset.motion;
}

/** Whether festival drawings move here: the reader's own pick, or what the owner set (`data-festival-still` on the page). */
export const festivalMoves = (prefs: MotionPrefs) => prefs.festivalAnimation ?? document.documentElement.dataset.festivalStill === undefined;

export function writeMotionPrefs(change: Partial<MotionPrefs>, siteAccentWords: boolean) {
  const next = { ...readMotionPrefs(), ...change };
  try {
    localStorage.setItem(MOTION_PREFS_KEY, JSON.stringify(next));
  } catch {
    // Storage refused: the change still applies to this page.
  }
  applyMotion(next, siteAccentWords);
  // Tells the drawings on the page, and an open Appearance panel, that the pick changed.
  document.documentElement.dataset.festivalMotion = festivalMoves(next) ? "on" : "off";
}

/** Ease-out cubic: the curve anneal's count-ups use. `progress` is elapsed / duration, clamped to 0–1. */
export function easeOutCubic(progress: number): number {
  const clamped = Math.min(1, Math.max(0, progress));
  return 1 - (1 - clamped) ** 3;
}

/**
 * The value a count-up shows `elapsedMs` after it started. Driven by elapsed time, never by
 * frames, so it takes the same wall-clock time at 60, 120 and 144Hz.
 */
export function countUpValue(from: number, to: number, elapsedMs: number, durationMs: number): number {
  return Math.round(from + (to - from) * easeOutCubic(elapsedMs / durationMs));
}

/** The site's speed setting for script-driven motion: the same `--motion-scale` the stylesheet's tokens use. */
export function motionScale(): number {
  return Number(getComputedStyle(document.documentElement).getPropertyValue("--motion-scale")) || 1;
}

export function motionIsReduced(): boolean {
  if (typeof window === "undefined") return false;
  return document.documentElement.dataset.motion === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Slow at both ends: the site's own curve starts at full speed, which threw the circle over the page in its first few frames. */
const REVEAL_EASING = "cubic-bezier(0.35, 0, 0.25, 1)";

let opening: Promise<unknown> = Promise.resolve();

/** Resolves once no new look is opening over the page. Heavy work that can wait asks this first, or the circle stands still under it. */
export function revealSettled(): Promise<unknown> {
  return opening;
}

/**
 * Repaints the whole page as a circle opening from the control that asked for it (M80), where the browser
 * can; otherwise, and under reduced motion, the change simply happens. A shortcut or the palette has no control: the circle
 * opens from the header's corner.
 */
export function revealChange(change: () => void, control?: Element) {
  if (typeof document === "undefined" || !document.startViewTransition || motionIsReduced()) return change();
  const root = document.documentElement;
  const box = control?.getBoundingClientRect();
  const at = box ? `${box.left + box.width / 2}px ${box.top + box.height / 2}px` : `${window.innerWidth - 40}px 26px`;
  root.dataset.reveal = "";
  const transition = document.startViewTransition(change);
  // Handed to the browser here and not through custom properties on the page, which every element inherits: those made it restyle
  // the whole page before the circle could start. 142% is the page's diagonal, so the circle covers it from any corner.
  const open = () =>
    root.animate({ clipPath: [`circle(0 at ${at})`, `circle(142% at ${at})`] }, {
      pseudoElement: "::view-transition-new(root)", duration: 2 * DURATION_MS.slow * motionScale(), easing: REVEAL_EASING,
    });
  const settled = Promise.all([transition.ready.then(open), transition.finished]).catch(() => undefined).then(() => {
    // Swapped again before the circle was done: the newer one is playing now, and clears up after itself.
    if (opening !== settled) return;
    delete root.dataset.reveal;
    delete root.dataset.recolour;
  });
  opening = settled;
}
