/**
 * The warnings the author dismissed with "Ignore", kept in this browser (see `ignoreKey` in `grammarMap.ts`). One list
 * serves Harper's grammar underlines, the style underlines and the model passes, so ignoring something once silences it
 * in all three (AGENT-PLAN §65.2 G3).
 */
const STORAGE_KEY = "grammar-ignored";

export function readIgnored(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

export function rememberIgnored(ignored: Set<string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...ignored].slice(-500)));
  } catch {
    // Private mode: the dismissal lasts until the next check, which is acceptable.
  }
}
