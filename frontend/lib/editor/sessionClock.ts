/**
 * The session never eats a draft (M355): where the sign-in stands against its end, so the editor
 * can warn five minutes ahead and ask for the passphrase over the draft when it has ended.
 */

export const WARN_BEFORE_MS = 5 * 60 * 1000;

export type SessionPhase =
  | { kind: "open" }
  /** `minutes` is whole minutes left, rounded up, so the strip never says "0 more minutes". */
  | { kind: "ending"; minutes: number }
  | { kind: "ended" };

/** Where the session stands. `expiresAt` is `null` for a token the app cannot read: no warning, the server decides. */
export function sessionPhase(expiresAt: number | null, now: number): SessionPhase {
  if (expiresAt === null) return { kind: "open" };
  const left = expiresAt - now;
  if (left <= 0) return { kind: "ended" };
  if (left <= WARN_BEFORE_MS) return { kind: "ending", minutes: Math.ceil(left / 60_000) };
  return { kind: "open" };
}

/** The strip's sentence: "Signed in for 5 more minutes". */
export function endingSentence(minutes: number): string {
  return `Signed in for ${minutes} more ${minutes === 1 ? "minute" : "minutes"}`;
}

/** The sheet's reassurance: what the editor keeps while the author signs in again. */
export function keptSentence(words: number, savedAt: number | null): string {
  const saved = savedAt === null ? "not saved yet" : `saved ${new Date(savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}`;
  return `Your draft is kept: ${words.toLocaleString("en-US")} words, ${saved}`;
}
