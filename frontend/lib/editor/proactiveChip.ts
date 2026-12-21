/**
 * The proactive chip (AGENT-PLAN §64.1 S11): after a pause on a selection, one quiet chip with the likeliest action. Off by
 * default; at most one chip at a time; "Never suggest this" is remembered per action. This module is the policy and the
 * stored choices; the component only waits and draws. It never calls the assistant: the chip is a button for the author.
 */

/** How long a selection must sit still before the chip appears. */
export const PAUSE_MS = 2000;
/** A few words at least: a single word or two is not worth a suggestion. */
export const MIN_WORDS = 4;
/** Above this a selection is a section, and any one action is a guess. */
export const MAX_WORDS = 150;

export type ProactiveAction = "Shorten" | "Expand" | "Fix tone";

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;
const LONG_SENTENCE_WORDS = 30;
const THIN_WORDS = 9;

/** Sentences of one long breath, the clearest cue for Shorten; very thin text, for Expand. */
export function likeliestAction(text: string): ProactiveAction | null {
  const words = wordsIn(text);
  if (words < MIN_WORDS || words > MAX_WORDS) return null;
  const longest = Math.max(...text.split(/(?<=[.!?])\s+/).map(wordsIn));
  if (longest > LONG_SENTENCE_WORDS) return "Shorten";
  if (words <= THIN_WORDS) return "Expand";
  return null;
}

export type OfferInput = {
  enabled: boolean;
  /** Only words get a chip; code, images, tables and directive blocks have their own bars. */
  kind: string;
  text: string;
  never: ReadonlySet<string>;
  /** Whether a chip is already showing or was just dismissed for this very selection. */
  alreadyOffered: boolean;
};

/** The action to offer for a selection that has paused, or `null` for none (the setting, the kind, the length, the never list). */
export function offerFor(input: OfferInput): ProactiveAction | null {
  if (!input.enabled || input.alreadyOffered || input.kind !== "text") return null;
  const action = likeliestAction(input.text);
  return action && !input.never.has(action) ? action : null;
}

const ENABLED_KEY = "assist-proactive";
const NEVER_KEY = "assist-never-suggest";

export function proactiveEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) === "on";
  } catch {
    return false;
  }
}

export function setProactiveEnabled(on: boolean): void {
  try {
    localStorage.setItem(ENABLED_KEY, on ? "on" : "off");
  } catch {
    // Private mode: the choice lasts until the page is reloaded.
  }
}

export function neverSuggested(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(NEVER_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

export function neverSuggest(action: string): void {
  try {
    localStorage.setItem(NEVER_KEY, JSON.stringify([...neverSuggested().add(action)]));
  } catch {
    // Private mode: the choice lasts until the page is reloaded.
  }
}

export function resetNeverSuggested(): void {
  try {
    localStorage.removeItem(NEVER_KEY);
  } catch {
    // Nothing stored to reset.
  }
}
