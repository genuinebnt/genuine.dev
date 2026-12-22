import { answerShape, type Change, type EditedBlock, type Edits } from "./askChanges";
import { drawnWords } from "./drawingRecipe";
import { extractSvg, withCleanedSvg } from "./svgClean";

/**
 * Changes to a drawing kept as its SVG, for one that is not boxes and arrows (AGENT-PLAN 70.3, board AskDrawing.html, "Your own SVG").
 * Its elements are numbered as they are written, and an answer names the ones it changes; the rest of the drawing stays as it was.
 */

export type SvgEdit =
  | { do: "set"; n: number; attrs: Record<string, string | null> }
  | { do: "text"; n: number; text: string }
  | { do: "name"; n: number; id: string; title: string }
  | { do: "after"; n: number; svg: string }
  | { do: "remove"; n: number };

/** Carries an element's number into the page, so a tap on what is drawn finds what was written. */
export const NUMBER = "data-ask-n";

const SVG = "http://www.w3.org/2000/svg";
const NAME = /^[a-z][a-z0-9-]{0,63}$/;

type Read = { found: NonNullable<ReturnType<typeof extractSvg>>; root: Element };

function readDrawing(block: string): Read | null {
  const found = extractSvg(block);
  if (!found) return null;
  const parsed = new DOMParser().parseFromString(found.svg, "image/svg+xml");
  return parsed.querySelector("parsererror") ? null : { found, root: parsed.documentElement };
}

const elementsOf = (root: Element) => [root, ...root.querySelectorAll("*")];
const written = (root: Element) => new XMLSerializer().serializeToString(root);
const numberAll = (root: Element) => elementsOf(root).forEach((element, index) => element.setAttribute(NUMBER, String(index + 1)));

/** The block with a number on every element of its drawing, to be drawn in the editor and never stored. */
export function numberedDrawing(block: string): string {
  const read = readDrawing(block);
  if (!read) return block;
  numberAll(read.root);
  return withCleanedSvg(block, read.found, written(read.root));
}

/** New elements, written as SVG without its namespace. */
function readElements(svg: string): Element[] | null {
  const parsed = new DOMParser().parseFromString(`<svg xmlns="${SVG}">${svg}</svg>`, "image/svg+xml");
  return parsed.querySelector("parsererror") || parsed.documentElement.children.length === 0 ? null : [...parsed.documentElement.children];
}

function setTitle(element: Element, words: string) {
  const title = [...element.children].find((child) => child.localName === "title") ?? element.ownerDocument.createElementNS(element.namespaceURI, "title");
  title.textContent = words;
  element.prepend(title);
}

/** Makes `changes` in the drawing in `block`, or says which of them cannot be made. */
export function editDrawing(block: string, changes: readonly Change<SvgEdit>[]): { ok: EditedBlock } | { error: string } {
  const read = readDrawing(block);
  if (!read) return { error: "the block has no drawing that can be read" };
  const { root } = read;
  const elements = elementsOf(root);
  const touched = new Set<Element>();
  for (const edit of changes.flatMap((change) => change.edits)) {
    const element = elements[edit.n - 1];
    if (!element) return { error: `there is no element ${edit.n}; the drawing has 1 to ${elements.length}` };
    if (edit.do === "remove" || edit.do === "after") {
      if (element === root) return { error: "element 1 is the drawing itself: put new elements after another one, and do not remove it" };
      if (edit.do === "remove") {
        element.remove();
        continue;
      }
      const added = readElements(edit.svg);
      if (!added) return { error: `the new elements after ${edit.n} are not well-formed SVG` };
      element.after(...added);
      added.forEach((one) => touched.add(one));
      continue;
    }
    touched.add(element);
    if (edit.do === "set") {
      for (const [name, value] of Object.entries(edit.attrs)) {
        if (value === null) element.removeAttribute(name);
        else element.setAttribute(name, value);
      }
    } else if (edit.do === "text") {
      if (!["text", "tspan", "title", "desc"].includes(element.localName)) return { error: `element ${edit.n} is a ${element.localName}, which has no words` };
      element.textContent = edit.text;
    } else {
      if (!NAME.test(edit.id)) return { error: `\`${edit.id}\` is not an id: use lower case words joined by hyphens` };
      if (elementsOf(root).some((other) => other !== element && other.id === edit.id)) return { error: `the id \`${edit.id}\` is used twice` };
      element.id = edit.id;
      setTitle(element, edit.title);
    }
  }
  const fresh = elementsOf(root).flatMap((element, index) => (touched.has(element) ? [index + 1] : []));
  return { ok: { block: withCleanedSvg(block, read.found, written(root).replaceAll(` xmlns="${SVG}"`, (declared, at: number, all: string) => (at < all.indexOf(">") ? declared : ""))), fresh } };
}

const INSTRUCTION = `You help the author of an article with one drawing in it. The text you are given is its SVG; \`n\` numbers each element, and element 1 is the whole drawing.
${answerShape(
  `{"do":"set","n":7,"attrs":{"fill":"var(--acc-bg)","x":"40"}}
{"do":"text","n":8,"text":"New words"}
{"do":"name","n":7,"id":"write-buffer","title":"The write buffer"}
{"do":"after","n":9,"svg":"<text x=\\"40\\" y=\\"60\\">Full</text>"}
{"do":"remove","n":10}`,
  "Name the parts",
)}
Every edit uses the numbers of the drawing as it is given. Never write \`n\` in new elements. Colours are the site's variables: var(--fg) and var(--mut) for words, var(--line) for frames, var(--acc), var(--fnc), var(--vio), var(--grn), var(--warn), var(--bad), each with a -bg for fills. A letter is about 0.6 of its font size wide; keep words inside their shapes and the viewBox. On a phone the drawing is 340 wide: to fit it there, make the viewBox at most 460 wide with words of 14 or more, and stack what stood side by side. "name" gives a part an id and words for a screen reader; do not change how it looks.`;

/** More than this is not sent whole: paths lose their points first. */
const SVG_LIMIT = 24_000;

function readEdit(value: unknown): SvgEdit | null {
  const edit = value as Record<string, unknown> | null;
  if (!edit || typeof edit !== "object" || typeof edit.n !== "number") return null;
  const { n } = edit;
  if (edit.do === "remove") return { do: "remove", n };
  if (edit.do === "text" && typeof edit.text === "string") return { do: "text", n, text: edit.text };
  if (edit.do === "after" && typeof edit.svg === "string") return { do: "after", n, svg: edit.svg };
  if (edit.do === "name" && typeof edit.id === "string" && typeof edit.title === "string" && edit.title.trim()) return { do: "name", n, id: edit.id, title: edit.title.trim() };
  if (edit.do !== "set" || !edit.attrs || typeof edit.attrs !== "object") return null;
  const attrs = Object.entries(edit.attrs).map(([name, set]) => [name, typeof set === "number" ? String(set) : set] as const);
  return attrs.every((pair): pair is readonly [string, string | null] => (typeof pair[1] === "string" || pair[1] === null) && /^[a-zA-Z][\w:-]*$/.test(pair[0])) ? { do: "set", n, attrs: Object.fromEntries(attrs) } : null;
}

/** How the drawing in `block` is changed element by element. */
export function svgEdits(block: string): Edits<SvgEdit> {
  const whole = (extractSvg(numberedDrawing(block))?.svg ?? "").replaceAll(`${NUMBER}=`, "n=");
  const text = whole.length <= SVG_LIMIT ? whole : whole.replace(/ d="[^"]{80,}"/g, ' d="…"').slice(0, SVG_LIMIT);
  return { instruction: INSTRUCTION, text, where: ({ line, lines = [line] }) => elementsSaid(lines), read: readEdit, apply: (changes) => editDrawing(block, changes) };
}

function elementsSaid(numbers: number[]): string {
  if (numbers.length === 1) return `element ${numbers[0]}`;
  const [first, last] = [numbers[0], numbers[numbers.length - 1]];
  return last - first === numbers.length - 1 ? `elements ${first} to ${last}` : `elements ${numbers.join(", ")}`;
}

/** Whether a drawing is boxes joined by arrows, which its recipe says better than its SVG. */
export function looksLikeBoxes(block: string): boolean {
  const svg = extractSvg(block)?.svg ?? "";
  return (svg.match(/<rect\b/g)?.length ?? 0) >= 2 && /marker-end\s*[=:]/.test(svg) && drawnWords(svg).length >= 2;
}

/** The width a phone gives a drawing. */
const PHONE_WIDTH = 340;

/** How large a drawing's smallest words are on a phone that shows all of it, in pixels; `null` when it has none or no size. */
export function wordsOnPhone(block: string): number | null {
  const svg = extractSvg(block)?.svg ?? "";
  const width = Number(/viewBox="[\d.-]+[ ,]+[\d.-]+[ ,]+([\d.]+)/.exec(svg)?.[1]);
  const sizes = [...svg.matchAll(/font-size\s*[:=]\s*"?([\d.]+)/g)].map((match) => Number(match[1]));
  return width > 0 && sizes.length > 0 ? Math.min(...sizes) * Math.min(1, PHONE_WIDTH / width) : null;
}
