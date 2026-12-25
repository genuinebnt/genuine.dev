/**
 * The words of an article that name a box of a drawing nearby (AGENT-PLAN 70.2, board AskDrawing.html). Nothing is stored for it: the
 * boxes' own labels are looked for in the text, so a drawing or a sentence can change and the links follow.
 */

export type DrawnBox = { id: string; label: string };
export type BoxMention = { box: string; start: number; end: number };

/** Labels that are ordinary words in any sentence and say nothing about the drawing. */
const EVERYDAY = new Set(["yes", "no", "ok", "start", "end", "other", "else", "then", "true", "false", "in", "out", "on", "off", "all", "none", "the", "this"]);
const SHORTEST = 2;
/** The last word of a label stands for the box only when it says enough on its own: "queue" of "Job queue", not "b" of "Node b". */
const SHORTEST_LAST_WORD = 4;

/** What a box may be called. `short`: by the last word of its label alone. */
export type BoxName = { box: string; short: boolean };
export type BoxNames = ReadonlyMap<string, BoxName>;

/** What each box may be called in the text, by the lower-case name. A name two boxes share names neither. */
export function boxNames(boxes: readonly DrawnBox[]): Map<string, BoxName> {
  const owners = new Map<string, Map<string, BoxName>>();
  const claim = (name: string, box: string, short = false) => {
    const key = singular(name.trim().toLowerCase());
    if (key.length < (short ? SHORTEST_LAST_WORD : SHORTEST) || EVERYDAY.has(key) || !/\p{L}/u.test(key)) return;
    const claimed = owners.get(key) ?? new Map<string, BoxName>();
    if (!claimed.has(box)) claimed.set(box, { box, short });
    owners.set(key, claimed);
  };
  for (const { id, label } of boxes) {
    // "Few timers, or most fire?" asks something; the words in it are not what the box is called.
    if (label.trimEnd().endsWith("?")) continue;
    // "Queue, max 100" and "Cache (LRU)" are called "queue" and "cache".
    const name = label.split(/[,(:]/)[0].trim();
    claim(label, id);
    claim(name, id);
    const words = name.split(/\s+/);
    if (words.length > 1) claim(words[words.length - 1], id, true);
  }
  return new Map([...owners].flatMap(([name, claimed]) => (claimed.size === 1 ? [[name, [...claimed.values()][0]] as const] : [])));
}

/** "queues" and "queue" are one name; "status" and "process" are not plurals. */
function singular(word: string): string {
  if (/(?:ss|us|is)$/.test(word) || word.length < 4) return word;
  if (/(?:ch|sh|x|ss)es$/.test(word)) return word.slice(0, -2);
  return word.replace(/s$/, "");
}

/** What may stand before a last word that means the box: "the queue" is the drawn "FIFO queue", "a priority queue" is another. */
const POINTS_AT_IT = /(?:^|[^\p{L}\p{N}\s]\s*|(?<![\p{L}\p{N}])(?:a|an|the|this|that|these|those|its|your|our|their|each|every|one|same)\s+)$/iu;

const escaped = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Every place `text` names a box, in order. The longest name wins where one holds another. */
export function boxMentions(text: string, names: BoxNames): BoxMention[] {
  if (names.size === 0) return [];
  const alternatives = [...names.keys()].sort((a, b) => b.length - a.length).map((name) => escaped(name).replace(/ /g, "\\s+"));
  const found = new RegExp(`(?<![\\p{L}\\p{N}_-])(${alternatives.join("|")})(?:e?s)?(?![\\p{L}\\p{N}_-])`, "giu");
  return [...text.matchAll(found)].flatMap((match) => {
    const name = names.get(match[1].toLowerCase().replace(/\s+/g, " "));
    if (!name || (name.short && !POINTS_AT_IT.test(text.slice(0, match.index)))) return [];
    return [{ box: name.box, start: match.index, end: match.index + match[0].length }];
  });
}

/** Where each sentence of `text` starts and ends. */
export function sentences(text: string): { start: number; end: number }[] {
  return [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(text)].map(({ index, segment }) => ({ start: index, end: index + segment.trimEnd().length }));
}

export type Telling = { boxes: ReadonlySet<string>; words: ReadonlySet<string> };

/** What a sentence or a step is about: the boxes it names and the other words that carry its meaning. */
export function telling(text: string, names: BoxNames, lit: readonly string[] = []): Telling {
  const boxes = new Set([...boxMentions(text, names).map((mention) => mention.box), ...lit]);
  const words = new Set((text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).map(singular));
  return { boxes, words };
}

/** Below this a sentence and a step only share an everyday word. */
const SAME_STORY = 2;

/** For each step, the sentence of the text that tells it, or `null`: the one with the most boxes and words in common, the earlier one when two are as close. */
export function matchSteps(steps: readonly Telling[], text: readonly Telling[]): (number | null)[] {
  const shared = (a: ReadonlySet<string>, b: ReadonlySet<string>) => [...a].filter((item) => b.has(item)).length;
  return steps.map((step) => {
    let best: number | null = null;
    let most = SAME_STORY - 0.5;
    text.forEach((sentence, index) => {
      const boxes = shared(step.boxes, sentence.boxes);
      if (boxes === 0) return;
      // A sentence that names every box in the drawing sums it up; it does not tell this step.
      const others = [...sentence.boxes].filter((box) => !step.boxes.has(box)).length;
      const score = boxes + shared(step.words, sentence.words) - others / 2;
      if (score > most) [best, most] = [index, score];
    });
    return best;
  });
}
