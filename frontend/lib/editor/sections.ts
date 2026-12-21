import type { Node as ProseNode } from "@tiptap/pm/model";

/** Where a bridge between two sections goes and which sections it joins. */
export interface TransitionPlan {
  /** The position just before the next section's heading, which is the end of the section before it. */
  insertAt: number;
  previous: string;
  next: string;
}

const OPENING = "the opening";

/**
 * The bridge a Transition writes. With a selection that takes in a heading, the sections are the one the selection starts
 * in and the one that heading opens. With the caret in a heading, they are the section before it and that heading's. Anything
 * else is not a place for a bridge, so the caller can say what to select.
 */
export function transitionPlan(doc: ProseNode, from: number, to: number): TransitionPlan | null {
  const headings: { pos: number; text: string }[] = [];
  doc.forEach((node, offset) => {
    if (node.type.name === "heading") headings.push({ pos: offset, text: node.textContent.trim() });
  });
  const before = (pos: number) => headings.filter((heading) => heading.pos < pos).at(-1);
  if (from === to) {
    const here = headings.find((heading) => from > heading.pos && from < heading.pos + doc.nodeAt(heading.pos)!.nodeSize);
    return here ? { insertAt: here.pos, previous: before(here.pos)?.text ?? OPENING, next: here.text } : null;
  }
  // A heading the selection starts in is the section it begins, not one it reaches.
  const reached = headings.find((heading) => heading.pos >= from && heading.pos < to);
  const start = before(from + 1);
  if (!reached) return null;
  return { insertAt: reached.pos, previous: start?.pos !== undefined && start.pos < reached.pos ? start.text : OPENING, next: reached.text };
}

/** The instruction for a bridge from `previous` into `next`. */
export function transitionInstruction(plan: TransitionPlan): string {
  return `Write one or two sentences that bridge from the end of the section “${plan.previous}” into the section “${plan.next}”, so the step between them does not feel abrupt. Insert nothing else.`;
}
