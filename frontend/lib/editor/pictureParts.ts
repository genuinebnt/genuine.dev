import type { DrawnPart } from "./askKinds";
import { NUMBER } from "./askSvg";

/** What can be tapped in a drawing that was not made from a recipe, read from the numbered drawing as the page shows it. */

const SHAPES = "rect, circle, ellipse, line, polyline, polygon, path, text, image, use";
/** Definitions and words that are not on show themselves. */
const UNSEEN = "defs, title, desc, style, marker, clipPath, mask, symbol, pattern, linearGradient, radialGradient, filter";
/** A group with more shapes than this is a layer rather than a thing; one with a name of its own may hold more. */
const GROUP_LIMIT = 4;
const NAMED_LIMIT = 10;
/** A shape that covers this much of the drawing either way is its background. */
const BACKGROUND = 0.9;

const CALLED: Record<string, string> = { rect: "a box", circle: "a circle", ellipse: "a circle", line: "a line", polyline: "a line", image: "a picture", text: "a label" };

/** This many shapes of one kind in a row, with nothing written on them, are one thing: the dots of a plot, the cells of a grid. */
const RUN = 5;
const MANY: Record<string, string> = { rect: "the boxes", circle: "the circles", ellipse: "the circles", line: "the lines", polyline: "the lines" };

const NAMELESS = new Set([...Object.values(CALLED), "a group", "an arrow", "a shape"]);
const RUNS = new Set([...Object.values(MANY), "the shapes"]);

/** Whether a part's name says only what it looks like. */
export const isNameless = (name: string): boolean => NAMELESS.has(name);

/** Whether a part is a row of shapes rather than one. */
export const isRun = (name: string): boolean => RUNS.has(name);

const wordsOf = (element: Element) => (element.textContent ?? "").replace(/\s+/g, " ").trim();
const childTitle = (element: Element) => [...element.children].find((child) => child.localName === "title");
/** The words drawn in an element, without the ones only a screen reader says. */
const shownWords = (element: Element) => (element.localName === "text" ? wordsOf(element) : [...element.querySelectorAll("text")].map(wordsOf).join(" ").trim());
const size = (element: Element, name: string) => Number(element.getAttribute(name) ?? Number.NaN);
const shorten = (words: string) => (words.length > 40 ? `${words.slice(0, 38).trimEnd()}…` : words);
const saidId = (id: string) => id.replace(/^(?:node|edge|part)-/, "").replace(/[-_]+/g, " ").trim();

function nameOf(element: Element, words: string): string {
  const title = childTitle(element);
  if (title && wordsOf(title)) return shorten(wordsOf(title));
  if (words) return shorten(words);
  if (element.id) return shorten(saidId(element.id));
  if (element.localName === "g") return "a group";
  if (element.getAttribute("marker-end")) return "an arrow";
  return CALLED[element.localName] ?? "a shape";
}

export function pictureParts(drawn: Element): DrawnPart[] {
  const svg = drawn.querySelector(`svg[${NUMBER}]`);
  if (!svg) return [];
  const [, , width, height] = (svg.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  const isBackground = (element: Element) => {
    const covers = (name: string, whole: number) => element.getAttribute(name) === "100%" || size(element, name) >= whole * BACKGROUND;
    return element.localName === "rect" && covers("width", width) && covers("height", height);
  };
  const numberOf = (element: Element) => Number(element.getAttribute(NUMBER));

  const parts: DrawnPart[] = [];
  const add = (elements: Element[], words: string, many?: string) => {
    const [first] = elements;
    const lines = elements.flatMap((element) => [element, ...element.querySelectorAll(`[${NUMBER}]`)].map(numberOf));
    const name = many ?? nameOf(first, words);
    parts.push({ id: `drawn-${first.id || name}`, name, line: numberOf(first), lines, elements });
  };
  const visit = (parent: Element) => {
    const shown = [...parent.children].filter((child) => !child.matches(UNSEEN));
    // Words written over a box, beside it in the source, are the box's.
    const inBox = new Map<Element, Element>();
    for (const box of shown.filter((child) => child.localName === "rect" && !isBackground(child))) {
      for (const label of shown.filter((child) => child.localName === "text")) {
        const [x, y] = [size(label, "x") - size(box, "x"), size(label, "y") - size(box, "y")];
        if (x >= 0 && y >= 0 && x <= size(box, "width") && y <= size(box, "height")) inBox.set(label, box);
      }
    }
    const boxes = new Set(inBox.values());
    const isPlain = (child: Element) => child.matches(SHAPES) && child.localName !== "text" && !isBackground(child) && !boxes.has(child) && nameOf(child, "") === (CALLED[child.localName] ?? "a shape");
    let after = 0;
    for (const [index, child] of shown.entries()) {
      if (index < after) continue;
      if (child.matches(SHAPES)) {
        if (isBackground(child) || inBox.has(child)) continue;
        const end = shown.findIndex((next, at) => at >= index && !(isPlain(next) && next.localName === child.localName));
        const run = shown.slice(index, end === -1 ? undefined : end);
        if (run.length >= RUN) {
          add(run, "", MANY[child.localName] ?? "the shapes");
          after = index + run.length;
          continue;
        }
        const labels = shown.filter((label) => inBox.get(label) === child);
        add([child, ...labels], [child, ...labels].map(shownWords).filter(Boolean).join(" "));
        continue;
      }
      const shapes = child.querySelectorAll(SHAPES).length;
      if (shapes === 0) continue;
      const isNamed = child.id !== "" || childTitle(child) !== undefined;
      const isThing = shapes <= (isNamed ? NAMED_LIMIT : GROUP_LIMIT) && shown.length > 1;
      if (isThing) add([child], shownWords(child));
      else visit(child);
    }
  };
  visit(svg);
  return parts;
}
