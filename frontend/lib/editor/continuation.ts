/**
 * Joining what a model wrote at the caret to the words on both sides of it. Models often start by repeating the end of what they
 * were given, or run on into the words that already follow; both would land in the draft twice. No React and no editor.
 */

/** A repeat shorter than this may be chance ("the "), so it is kept. */
const MIN_REPEAT = 12;
/** How far back a repeat is looked for. */
const LOOK_BACK = 600;

/** How many characters of `left`'s end are also `right`'s start. */
function overlap(left: string, right: string): number {
  for (let size = Math.min(left.length, right.length, LOOK_BACK); size >= MIN_REPEAT; size -= 1) {
    if (left.endsWith(right.slice(0, size))) return size;
  }
  return 0;
}

const OPENS_TIGHT = /^[\s.,;:!?)\]}’”%…]/;
const ENDS_OPEN = /[\s([{“‘/–—-]$/;

/**
 * `answer` ready to go between `before` and `after`: without the words it repeats from either side, and with a space where two words
 * would touch. Empty when it added nothing.
 */
export function joined(before: string, answer: string, after: string): string {
  let text = answer.trim();
  text = text.slice(overlap(before.trimEnd(), text)).trimStart();
  const run = overlap(text, after.trimStart());
  if (run > 0) text = text.slice(0, text.length - run).trimEnd();
  if (!text) return "";
  const lead = before && !ENDS_OPEN.test(before) && !OPENS_TIGHT.test(text) ? " " : "";
  const tail = after && !/^\s/.test(after) && !OPENS_TIGHT.test(after) && !ENDS_OPEN.test(text) ? " " : "";
  return lead + text + tail;
}

/** What the model is asked for at the caret: the next sentences, or the words that lead into what already follows. */
export function continueInstruction(place: { before: string; after: string }): string {
  const task = place.after.trim()
    ? "Write what belongs at the writer's cursor: at most two sentences that carry on from the text just before it and lead into the text just after it."
    : "Write what comes next at the writer's cursor: one or two sentences that carry on the text just before it.";
  return `${task} Keep the writer's voice. Use only facts, numbers and names the text already gives. Answer with the new words only, starting exactly where the text before the cursor stops.`;
}
