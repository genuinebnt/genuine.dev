import { plural } from "../plural";

/**
 * Suggest (AGENT-PLAN §64.1 S2): three versions of a selection from one call, to pick, mix or tweak. The model answers with
 * a JSON array; this file reads it, measures each version and mixes sentences from several into one. No React and no editor.
 */

/** How many versions one call asks for and shows. */
export const VERSION_COUNT = 3;

export const SUGGEST_INSTRUCTION = `Write ${VERSION_COUNT} different versions of this text that each keep every fact, its voice and any Markdown in it. Make them differ in approach (for example tighter, plainer, more concrete), not just in wording. Answer with ONLY a JSON array of ${VERSION_COUNT} strings, nothing before or after it.`;

const FENCE = /^```(?:json)?\s*([\s\S]*?)\s*```$/i;

/**
 * The versions in a model's answer: a JSON array of strings, with or without a code fence round it. Empty strings, repeats
 * and a version equal to the text it would replace are dropped. Fewer than two usable versions is no choice at all, so it is `null`.
 */
export function parseVersions(answer: string, original: string): string[] | null {
  const body = FENCE.exec(answer.trim())?.[1] ?? answer.trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const seen = new Set([original.trim()]);
  const versions: string[] = [];
  for (const entry of parsed) {
    if (typeof entry !== "string") continue;
    const text = entry.trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    versions.push(text);
  }
  return versions.length >= 2 ? versions.slice(0, VERSION_COUNT) : null;
}

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** "−6 words", "+3 words" or "same length": a version's length against the text it would replace. */
export function lengthChange(original: string, version: string): string {
  const delta = words(version) - words(original);
  return delta === 0 ? "same length" : `${delta < 0 ? "−" : "+"}${plural(Math.abs(delta), "word")}`;
}

/** The sentences of a text, each with its closing punctuation, in order. A text with none is one piece. */
export function sentencesOf(text: string): string[] {
  const found = text.match(/[^.!?]+(?:[.!?]+["')\]]*|$)\s*/g)?.map((piece) => piece.trim()).filter(Boolean);
  return found && found.length > 0 ? found : [text.trim()];
}

/** One sentence the author picked for the mix: which version it came from and where in that version. */
export type Pick = { version: number; sentence: number };

/** Picks a sentence, or takes it back when it was picked already. Picks keep the order they were made in. */
export function togglePick(picks: Pick[], pick: Pick): Pick[] {
  const same = (entry: Pick) => entry.version === pick.version && entry.sentence === pick.sentence;
  return picks.some(same) ? picks.filter((entry) => !same(entry)) : [...picks, pick];
}

/** The mixed text: the picked sentences, in pick order, joined with a space. */
export function mixText(versions: string[], picks: Pick[]): string {
  return picks.map((pick) => sentencesOf(versions[pick.version] ?? "")[pick.sentence] ?? "").filter(Boolean).join(" ");
}
