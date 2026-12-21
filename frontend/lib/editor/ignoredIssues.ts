/**
 * The warnings the author dismissed with "Ignore", kept in this browser (see `ignoreKey` in `grammarMap.ts`). One list
 * serves Harper's grammar underlines, the style underlines and the model passes, so ignoring something once silences it
 * in all three (AGENT-PLAN §65.2 G3).
 */
import { ignoreKey, sentenceAround } from "./grammarMap";

const STORAGE_KEY = "grammar-ignored";

/** The harper rule name a style rule is filed under, so a style rule and a grammar rule can never share an ignore key. */
export const styleRuleName = (kind: string) => `style:${kind}`;

/** The key of the warning on `text.slice(from, to)`: the same function for Harper's underlines, the style underlines and the model passes. */
export function ignoreIdAt(rule: string, text: string, from: number, to: number): string {
  return ignoreKey(rule, text.slice(from, to), sentenceAround(text, from));
}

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
