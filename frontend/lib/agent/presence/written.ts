/**
 * What of a change can be shown while the model is still writing it (docs/redesign/AgentMotion.dc.html, "Streaming": old text is
 * struck at once and the new words fade in as they arrive). Pure: where it is drawn is the editor's.
 */
import { partialStrings, type Composing, type Partial } from "../composing";

/** A change being written: words put in place of a passage, or added at the end. */
export type Written = { id: string; slug: string; quote: string | null; text: Partial };

/** Which argument of a tool carries the new words, and which the words they replace. */
const WRITERS: Record<string, { text: string; quote?: string }> = {
  "docs.replace_text": { text: "replacement", quote: "quote" },
  "docs.append_text": { text: "markdown" },
};

/** The changes of an answer as far as they can be placed: the draft is named, and the words to replace are all there. */
export function writtenIn(composing: Composing | undefined, run: string): Written[] {
  return Object.entries(composing?.calls ?? {}).flatMap(([place, call]): Written[] => {
    const writer = WRITERS[call.tool];
    if (!writer) return [];
    const strings = partialStrings(call.json);
    const quote = writer.quote ? strings[writer.quote] : undefined;
    if (!strings.slug?.whole || (writer.quote && !quote?.whole)) return [];
    return [{ id: `${run}-${composing!.answer}-${place}`, slug: strings.slug.text, quote: quote?.text ?? null, text: strings[writer.text] ?? { text: "", whole: false } }];
  });
}

/** Whether a call the run made is the one that was being written. */
export function isCallOf(written: Written, call: { tool: string; args: unknown }): boolean {
  const writer = WRITERS[call.tool];
  if (!writer) return false;
  const args = (call.args ?? {}) as Record<string, unknown>;
  return args.slug === written.slug && args[writer.text] === written.text.text && (!writer.quote || args[writer.quote] === written.quote);
}

/** Half a Markdown mark or link at the end would show its signs for a moment; it is closed, or held back until it is whole. */
export function showable({ text, whole }: Partial, inSentences: boolean): string {
  if (whole) return text;
  // A word is shown once it is finished, so it fades in once and never grows.
  let shown = text.slice(0, text.search(/\S*$/));
  if (inSentences) shown = shown.slice(0, Math.max(...[...shown.matchAll(/[.!?:]\s|\n/g)].map((end) => end.index + end[0].length), 0));
  shown = shown.replace(/!?\[[^\]\n]*(\]\([^)\s]*)?$/, "");
  const marks = (mark: string) => shown.split(mark).length - 1;
  for (const mark of ["**", "`"]) if (marks(mark) % 2 === 1) shown = `${shown.trimEnd()}${mark}`;
  return shown;
}

const SPACES = /\s+$/;

/**
 * How much of the old words still stands while the new ones come, and the words that are new. As long as the new text only
 * repeats the old one nothing is struck; from the first word that differs the rest is, which is what a rewrite does.
 */
export function against(quote: string, soFar: string, whole: boolean): { stands: number; words: string } {
  let same = 0;
  while (same < quote.length && same < soFar.length && quote[same] === soFar[same]) same += 1;
  if (same >= soFar.trimEnd().length && same < quote.length && !whole) return { stands: quote.length, words: "" };
  // Back to the start of the word the two part in.
  const parted = same === quote.length && /^(\s|$)/.test(soFar.slice(same)) ? same : same === soFar.length && /^\s/.test(quote.slice(same)) ? same : quote.slice(0, same).search(/\S*$/);
  return { stands: parted, words: soFar.slice(parted).replace(SPACES, (spaces) => (whole ? "" : spaces)) };
}
