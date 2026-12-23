import { DRAWING_TOLD, lightParts, type DrawingTold } from "./diagramPlayer";
import { moveDot } from "./flowDot";
import { followPage } from "./pageFrame";

/**
 * A drawing that follows its text (`:::flow "…" follow`, board DrawingAndMedia.html): it stays in view while its steps are read as
 * paragraphs, and lights what the paragraph being read is about.
 */

/** How far into the room under the drawing a paragraph's first line has to come to be the one being read. */
const READING_LINE = 0.42;

/** The paragraph being read, given where each one starts: the last to have reached the line, or the first. */
export function readStep(tops: readonly number[], line: number): number {
  return Math.max(0, tops.findLastIndex((top) => top <= line));
}

/** What the paragraph being read lights. */
export const litNow = (along: HTMLElement): string[] => along.querySelector<HTMLElement>(".al-step.on")?.dataset.lights?.split(" ") ?? [];

/** Keeps every such drawing under `root` with its text, except in the editor's cards, which show a block whole. Returns the way to stop. */
export function attachFollowers(root: HTMLElement): () => void {
  const all = [...root.querySelectorAll<HTMLElement>(".along")].filter((along) => !along.closest(".nv-render"));
  if (all.length === 0) return () => {};
  for (const along of all) along.toggleAttribute("data-following", true);
  return followPage(
    () => all.map(stepBeingRead),
    (steps) => all.forEach((along, at) => steps[at] !== null && show(along, steps[at])),
  );
}

/** The paragraph being read, or `null` while none of this drawing or its text is on the screen and one has been lit. */
function stepBeingRead(along: HTMLElement): number | null {
  const { top, bottom } = along.getBoundingClientRect();
  if ((bottom <= 0 || top >= window.innerHeight) && along.querySelector(".al-step.on")) return null;
  const under = along.querySelector(".al-stage")?.getBoundingClientRect().bottom ?? 0;
  const line = under + Math.max(0, window.innerHeight - under) * READING_LINE;
  return readStep([...along.querySelectorAll(".al-step")].map((step) => step.getBoundingClientRect().top), line);
}

function show(along: HTMLElement, at: number) {
  const steps = [...along.querySelectorAll<HTMLElement>(".al-step")];
  const before = steps.findIndex((step) => step.classList.contains("on"));
  const figure = along.querySelector<HTMLElement>("figure.flow");
  if (before === at || !figure) return;
  steps.forEach((step, index) => step.classList.toggle("on", index === at));
  along.querySelectorAll(".al-rail > i").forEach((mark, index) => mark.classList.toggle("on", index <= at));
  const lit = litNow(along);
  lightParts(figure, lit);
  moveDot(figure, lit, before === -1);
  figure.dispatchEvent(new CustomEvent<DrawingTold>(DRAWING_TOLD, { bubbles: true, detail: { step: at } }));
}
