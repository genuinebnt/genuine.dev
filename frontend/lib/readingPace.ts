/**
 * The reader's own reading speed, learned in their browser and never sent anywhere.
 *
 * While a post is read, scroll progress is fed to a tracker that counts only time spent
 * actually moving down the page. A finished read becomes one sample: how long this reader
 * took relative to the stock estimate. After `MIN_SAMPLES` reads the median sample turns
 * a post's stock estimate into "~N min for you".
 */

/** A pause longer than this is the reader away, not reading; its time is dropped. */
export const IDLE_GAP_MS = 45_000;
/** Moving further than this in one step is a jump (a contents link, a skim), not reading. */
export const MAX_STEP_PERCENT = 8;
/** Less than this much of a post, or less time on it, says nothing about pace. */
export const MIN_COVERED_PERCENT = 25;
export const MIN_ACTIVE_MS = 20_000;
export const MIN_SAMPLES = 3;
/** With this much of a post moved through, the time on it is the time it took. */
export const WHOLE_READ_PERCENT = 70;
const MAX_SAMPLES = 20;
/** A sample outside this band of the stock estimate is a distracted or skimmed read. */
const RATIO_BAND = { min: 0.3, max: 3 } as const;

const STORAGE_KEY = "folio-pace";
export const PACE_CHANGED_EVENT = "reading-pace-changed";

export type PaceTracker = {
  lastPercent: number;
  lastAt: number;
  /** Percent of the post moved through by reading, excluding jumps and gaps. */
  coveredPercent: number;
  activeMs: number;
  /** Time with the post, going back and jumping included: what the reader would call the time it took. */
  spentMs: number;
};

/** One finished read: this reader's time over the stock estimate, 1 meaning exactly as estimated. */
export type PaceSample = { slug: string; ratio: number; at: number; /** The minutes it took, when nearly all of it was read in one visit. */ took?: number };

export function startTracker(percent: number, now: number): PaceTracker {
  return { lastPercent: percent, lastAt: now, coveredPercent: 0, activeMs: 0, spentMs: 0 };
}

/** The tracker after the reader reached `percent` at `now`. */
export function observe(tracker: PaceTracker, percent: number, now: number): PaceTracker {
  const elapsed = now - tracker.lastAt;
  const moved = percent - tracker.lastPercent;
  const counts = moved > 0 && moved <= MAX_STEP_PERCENT && elapsed > 0 && elapsed <= IDLE_GAP_MS;
  return {
    lastPercent: percent,
    lastAt: now,
    coveredPercent: tracker.coveredPercent + (counts ? moved : 0),
    activeMs: tracker.activeMs + (counts ? elapsed : 0),
    spentMs: tracker.spentMs + Math.min(Math.max(0, elapsed), IDLE_GAP_MS),
  };
}

/** The sample a tracker's read amounts to, or `null` when it was too short or too odd to learn from. */
export function sampleOf(tracker: PaceTracker, slug: string, readingMin: number, now: number): PaceSample | null {
  if (readingMin <= 0 || tracker.coveredPercent < MIN_COVERED_PERCENT || tracker.activeMs < MIN_ACTIVE_MS) return null;
  const wholePostMin = tracker.activeMs / 60_000 / (tracker.coveredPercent / 100);
  const ratio = wholePostMin / readingMin;
  if (ratio < RATIO_BAND.min || ratio > RATIO_BAND.max) return null;
  const took = tracker.coveredPercent >= WHOLE_READ_PERCENT ? { took: Math.max(1, Math.round(tracker.spentMs / 60_000)) } : {};
  return { slug, ratio, at: now, ...took };
}

/** "An 11 minute read. You took 9.", or only its length when this reader's own time is not known. */
export function readSentence(readingMin: number, took: number | null): string {
  const article = /^(8|11$|18$)/.test(String(readingMin)) ? "An" : "A";
  return `${article} ${readingMin} minute read.${took === null ? "" : ` You took ${took}.`}`;
}

/** `samples` with `sample` added; a post keeps only its latest sample (and the time a whole read took), and the list its newest few. */
export function withSample(samples: PaceSample[], sample: PaceSample): PaceSample[] {
  const took = sample.took ?? samples.find((s) => s.slug === sample.slug)?.took;
  return [...samples.filter((s) => s.slug !== sample.slug), { ...sample, ...(took && { took }) }].slice(-MAX_SAMPLES);
}

/** Minutes this reader takes for a post of `readingMin` stock minutes, or `null` until there are enough reads. */
export function personalMinutes(samples: PaceSample[], readingMin: number): number | null {
  if (samples.length < MIN_SAMPLES) return null;
  const ratios = samples.map((s) => s.ratio).sort((a, b) => a - b);
  const middle = Math.floor(ratios.length / 2);
  const median = ratios.length % 2 ? ratios[middle] : (ratios[middle - 1] + ratios[middle]) / 2;
  return Math.max(1, Math.round(readingMin * median));
}

function parseSamples(raw: string | null): PaceSample[] {
  const parsed: unknown = JSON.parse(raw ?? "[]");
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (s): s is PaceSample =>
      !!s && typeof s.slug === "string" && typeof s.ratio === "number" && Number.isFinite(s.ratio) && typeof s.at === "number" && (s.took === undefined || typeof s.took === "number"),
  );
}

export function readPaceSamples(): PaceSample[] {
  try {
    return parseSamples(localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

export function recordPaceSample(sample: PaceSample) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(withSample(readPaceSamples(), sample)));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(PACE_CHANGED_EVENT));
}

/** Forget the learned pace (part of clearing reading history). */
export function clearPace() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
  window.dispatchEvent(new Event(PACE_CHANGED_EVENT));
}
