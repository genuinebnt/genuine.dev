/**
 * Which style rules the author has switched off (Settings → AI → Writing style, or "Turn off this rule" on
 * an underline). Kept in this browser, like the grammar popover's "Ignore"; every rule starts on.
 */
import type { StyleKind } from "./styleChecks";

export const STYLE_RULES: { kind: StyleKind; label: string; hint: string }[] = [
  { kind: "hedging", label: "Padding words", hint: "just, simply, really" },
  { kind: "vague-claim", label: "Claims with no number", hint: "“fast”, “scalable”: how much?" },
  { kind: "long-sentence", label: "Long sentences", hint: "over 30 words" },
  { kind: "passive-chain", label: "Passive chains", hint: "two passive verbs in one sentence" },
  { kind: "repeated-opening", label: "Same opening three times", hint: "three sentences in a row start alike" },
  { kind: "consistency", label: "Spelled two ways", hint: "GitHub and Github in one post" },
];

const STORAGE_KEY = "style-rules-off";

export function disabledStyleRules(): Set<StyleKind> {
  try {
    return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as StyleKind[]);
  } catch {
    return new Set();
  }
}

export function setStyleRule(kind: StyleKind, on: boolean): void {
  const off = disabledStyleRules();
  if (on) off.delete(kind);
  else off.add(kind);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...off]));
  } catch {
    // Private mode: the choice lasts until the page is reloaded, which is acceptable.
  }
}
