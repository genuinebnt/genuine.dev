/**
 * What this browser answered the end-of-post newsletter card (docs/redesign board 40, M427 to M431): the card
 * shows only after a finished post, never to a subscriber, and not for `NOT_NOW_DAYS` days after "Not now".
 */

const STORAGE_KEY = "subscribe-prompt";
export const NOT_NOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type PromptAnswer = { kind: "subscribed" } | { kind: "not-now"; at: number };

/** The answer a stored string holds, or null for nothing, or for text this code does not write (an old "hidden"). */
export function parsePromptAnswer(raw: string | null): PromptAnswer | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { kind, at } = value as { kind?: unknown; at?: unknown };
    if (kind === "subscribed") return { kind };
    if (kind === "not-now" && typeof at === "number" && Number.isFinite(at)) return { kind, at };
    return null;
  } catch {
    return null;
  }
}

/** Whether the card stays away: for good after a sign-up, until the 30 days pass after "Not now". */
export function promptHidden(answer: PromptAnswer | null, now: number): boolean {
  if (answer === null) return false;
  if (answer.kind === "subscribed") return true;
  // A clock set back would hide the card for longer than 30 days, so an answer from the future counts as expired.
  const age = now - answer.at;
  return age >= 0 && age < NOT_NOW_DAYS * DAY_MS;
}

function store(answer: PromptAnswer) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(answer));
  } catch {
    // Private mode: the card may return on the next finished post, which is acceptable.
  }
}

export function promptIsHidden(now = Date.now()): boolean {
  try {
    return promptHidden(parsePromptAnswer(window.localStorage.getItem(STORAGE_KEY)), now);
  } catch {
    return false;
  }
}

export function rememberNotNow(now = Date.now()) {
  store({ kind: "not-now", at: now });
}

/** After a sign-up, or a confirmation or an "already subscribed" answer in this browser. */
export function rememberSubscribed() {
  store({ kind: "subscribed" });
}

/** After leaving through an unsubscribe link: the reader may be asked again. */
export function forgetPromptAnswer() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing stored that could be cleared.
  }
}
