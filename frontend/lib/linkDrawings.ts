import { textBlocks } from "./citationDom";
import { DRAWING_TOLD, lightParts, stopPlayer, type DrawingTold } from "./diagramPlayer";
import { boxMentions, boxNames, matchSteps, sentences, telling, type DrawnBox } from "./drawingWords";
import { shownDrawing } from "./figures";
import { litNow } from "./followText";
import { motionIsReduced } from "./motion";

/**
 * A drawing and the text around it answer each other (AGENT-PLAN 70.2, board AskDrawing.html): tapping a word that names a box lights the
 * box, tapping the box lights its words, and while the drawing is played the sentence that tells the step stands out.
 */

const DRAWINGS = "figure.flow, figure.pl:has(.flow)";
/** The blocks of an article that hold its running text. */
const RUNNING = "p, ul, ol, dl, blockquote, .callout, .aside";
/** Where a word already does something else, or stands for itself. */
const TAKEN = "a, button, [role=button], .gl-term, .fig-ref, figcaption, sup";
/** How many blocks on either side of a drawing are about it, when no heading or other drawing comes first. */
const NEARBY = 6;
const QUIET = "drawing-quiet";

/** Links every drawing under `root` to its text. Returns the way to take the links out again. */
export function linkDrawings(root: HTMLElement): () => void {
  const undo = [...root.querySelectorAll<HTMLElement>(DRAWINGS)].map((figure) => linkDrawing(root, figure));
  return () => undo.reverse().forEach((unlink) => unlink());
}

function linkDrawing(root: HTMLElement, figure: HTMLElement): () => void {
  const boxes = boxesOf(figure);
  const names = boxNames(boxes);
  /** Its text goes with it already (`followText.ts`): the paragraphs it lights are its own. */
  const along = figure.closest<HTMLElement>(".along");
  const text = nearbyText(root, figure);
  const words = text.flatMap((block) => markWords(block, names, boxes));
  const named = new Set(words.map((word) => word.dataset.box));
  for (const part of figure.querySelectorAll<SVGGElement>("[data-part]")) part.toggleAttribute("data-named", named.has(part.dataset.part));

  let picked: string | null = null;
  const light = (ids: readonly string[] | null) => {
    // Of the paragraphs a drawing follows only the one being read is lit.
    const readNow = (word: HTMLElement) => word.closest(".al-step:not(.on)") === null;
    for (const word of words) word.setAttribute("aria-pressed", String((ids?.includes(word.dataset.box ?? "") && readNow(word)) ?? false));
  };
  const pick = (box: string | null) => {
    stopPlayer(figure);
    CSS.highlights?.delete(QUIET);
    picked = box;
    lightParts(figure, box !== null ? [box] : along ? litNow(along) : null);
    light(box === null ? null : [box]);
  };

  const onDrawing = (event: MouseEvent) => {
    const part = event.target instanceof Element ? event.target.closest<SVGGElement>("[data-named]")?.dataset.part : undefined;
    if (!part) return;
    // Its words are what a tap shows here; the drawing opens larger from anywhere else on it, and from its button.
    event.preventDefault();
    pick(picked === part ? null : part);
    const own = words.filter((word) => word.dataset.box === part);
    if (picked !== null && !own.some(isOnScreen)) bringIntoView(own[0]);
  };
  const onWord = (word: HTMLElement) => {
    const box = word.dataset.box ?? null;
    pick(picked === box ? null : box);
    const drawn = [...figure.querySelectorAll(`[data-part="${CSS.escape(picked ?? "")}"]`)].find((part) => part.getClientRects().length > 0);
    if (drawn && !isOnScreen(drawn)) bringIntoView(drawn);
  };
  const onClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    const word = target?.closest<HTMLElement>(".dw");
    if (word && words.includes(word)) onWord(word);
    else if (picked !== null && !(target && figure.contains(target))) pick(null);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && picked !== null) return pick(null);
    const word = event.target instanceof HTMLElement && event.target.matches(".dw") && words.includes(event.target) ? event.target : null;
    if (!word || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    onWord(word);
  };

  const story = lazily(() => storyOf(figure, text, names));
  const onTold = (event: Event) => {
    const { step } = (event as CustomEvent<DrawingTold>).detail;
    picked = null;
    light(step === null ? null : along ? litNow(along) : litBy(figure, step));
    if (along) return;
    quietAllBut(step === null ? null : (story().told[step] ?? null), story().sentences);
  };

  figure.addEventListener("click", onDrawing);
  figure.addEventListener(DRAWING_TOLD, onTold);
  document.addEventListener("click", onClick);
  document.addEventListener("keydown", onKeyDown);
  return () => {
    figure.removeEventListener("click", onDrawing);
    figure.removeEventListener(DRAWING_TOLD, onTold);
    document.removeEventListener("click", onClick);
    document.removeEventListener("keydown", onKeyDown);
    CSS.highlights?.delete(QUIET);
    figure.querySelectorAll("[data-named]").forEach((part) => part.removeAttribute("data-named"));
    for (const word of words) {
      const parent = word.parentNode;
      word.replaceWith(...word.childNodes);
      parent?.normalize();
    }
  };
}

/** A box as it is drawn: its label is the only text in its part. */
function boxesOf(figure: HTMLElement): (DrawnBox & { colour: string })[] {
  return [...(shownDrawing(figure)?.querySelectorAll<SVGGElement>('[data-part^="node-"]') ?? [])].map((part) => ({
    id: part.dataset.part ?? "",
    label: part.querySelector("text")?.textContent ?? "",
    colour: part.querySelector("rect")?.getAttribute("stroke") ?? "",
  }));
}

/** The running text on either side of a drawing, up to the next heading or the next drawing. */
function nearbyText(root: HTMLElement, figure: HTMLElement): HTMLElement[] {
  let block: Element = figure;
  while (block.parentElement && block.parentElement !== root) block = block.parentElement;
  const side = (next: (from: Element) => Element | null) => {
    const found: HTMLElement[] = [];
    let at = next(block);
    for (let n = 0; at && n < NEARBY && !/^H[1-6]$/.test(at.tagName) && !at.matches(DRAWINGS); n += 1) {
      if (at instanceof HTMLElement && at.matches(RUNNING)) found.push(at);
      at = next(at);
    }
    return found;
  };
  const own = block.querySelectorAll<HTMLElement>(".al-step");
  return [...side((from) => from.previousElementSibling).reverse(), ...own, ...side((from) => from.nextElementSibling)];
}

/** Turns the first mention of each box in each paragraph into a button. */
function markWords(element: HTMLElement, names: ReadonlyMap<string, string>, boxes: readonly { id: string; colour: string }[]): HTMLElement[] {
  return textBlocks(element).flatMap((block) => {
    const seen = new Set<string>();
    const marks: { node: Text; start: number; end: number; box: string }[] = [];
    for (const { box, start, end } of boxMentions(block.text, names)) {
      if (seen.has(box)) continue;
      const place = within(block.nodes, start, end);
      if (!place || place.node.parentElement?.closest(TAKEN)) continue;
      seen.add(box);
      marks.push({ ...place, box });
    }
    // From the end, so that splitting a text node leaves the places before it where they were.
    return marks
      .reverse()
      .map(({ node, start, end, box }) => {
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, end);
        const word = document.createElement("span");
        word.className = "dw";
        word.setAttribute("role", "button");
        word.setAttribute("aria-pressed", "false");
        word.setAttribute("aria-description", "Shows it in the drawing");
        word.tabIndex = 0;
        word.dataset.box = box;
        word.style.setProperty("--c", boxes.find((drawn) => drawn.id === box)?.colour ?? "");
        range.surroundContents(word);
        return word;
      })
      .reverse();
  });
}

/** The text node that holds characters `start` to `end` of a block whole, and where in it they are. */
function within(nodes: readonly Text[], start: number, end: number): { node: Text; start: number; end: number } | null {
  let before = 0;
  for (const node of nodes) {
    if (start < before + node.length) return end <= before + node.length ? { node, start: start - before, end: end - before } : null;
    before += node.length;
  }
  return null;
}

type Story = { sentences: Range[]; /** For each step, which sentence tells it. */ told: (number | null)[] };

function storyOf(figure: HTMLElement, text: readonly HTMLElement[], names: ReadonlyMap<string, string>): Story {
  const found = text.flatMap(textBlocks).flatMap((block) => sentences(block.text).map(({ start, end }) => ({ range: rangeOf(block.nodes, start, end), words: block.text.slice(start, end) })));
  const steps = [...figure.querySelectorAll<HTMLElement>(".pl-line")].map((line, step) => telling(line.querySelector("span")?.textContent ?? "", names, litBy(figure, step).filter((id) => id.startsWith("node-"))));
  return { sentences: found.map(({ range }) => range), told: matchSteps(steps, found.map(({ words }) => telling(words, names))) };
}

const litBy = (figure: HTMLElement, step: number) => figure.querySelectorAll<HTMLElement>(".pl-line")[step]?.dataset.lights?.split(" ") ?? [];

function rangeOf(nodes: readonly Text[], start: number, end: number): Range {
  const range = document.createRange();
  let before = 0;
  for (const node of nodes) {
    if (start >= before && start <= before + node.length) range.setStart(node, start - before);
    if (end <= before + node.length) {
      range.setEnd(node, end - before);
      break;
    }
    before += node.length;
  }
  return range;
}

/** Lets every sentence but `told` recede. A browser without highlights, or a step no sentence tells, leaves the text as it is. */
function quietAllBut(told: number | null, all: readonly Range[]) {
  if (told === null) CSS.highlights?.delete(QUIET);
  else CSS.highlights?.set(QUIET, new Highlight(...all.filter((_, index) => index !== told)));
}

function lazily<T extends object>(make: () => T): () => T {
  let made: T | undefined;
  return () => (made ??= make());
}

function isOnScreen(element: Element): boolean {
  const { top, bottom } = element.getBoundingClientRect();
  const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
  return top >= nav && bottom <= window.innerHeight;
}

function bringIntoView(element: Element | undefined) {
  element?.scrollIntoView({ block: "center", behavior: motionIsReduced() ? "instant" : "smooth" });
}
