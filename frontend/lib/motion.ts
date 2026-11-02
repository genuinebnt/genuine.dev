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
  if (prefs.reduceMotion) root.dataset.motion = "reduce";
  else delete root.dataset.motion;
}

export function writeMotionPrefs(change: Partial<MotionPrefs>, siteAccentWords: boolean) {
  const next = { ...readMotionPrefs(), ...change };
  try {
    localStorage.setItem(MOTION_PREFS_KEY, JSON.stringify(next));
  } catch {
    // Storage refused: the change still applies to this page.
  }
  applyMotion(next, siteAccentWords);
}
