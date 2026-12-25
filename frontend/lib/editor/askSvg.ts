import { answerShape, type Change, type EditedBlock, type Edits } from "./askChanges";
import { drawnWords } from "./drawingRecipe";
import { extractPhoneSvg, extractSvg } from "./svgClean";

/**
 * Changes to a drawing kept as its SVG, for one that is not boxes and arrows (AGENT-PLAN 70.3, board AskDrawing.html, "Your own SVG").
 * Its elements are numbered as they are written, and an answer names the ones it changes; the rest of the drawing stays as it was.
 */

type ElementEdit =
  | { do: "set"; n: number; attrs: Record<string, string | null> }
  | { do: "text"; n: number; text: string }
  | { do: "name"; n: number; id: string; title: string }
  | { do: "after"; n: number; svg: string }
  | { do: "remove"; n: number };

/** For a sequence: other words under a step, a step like the one before it with changes of its own, and a step less. */
type StepEdit = { do: "caption"; step: number; text: string } | { do: "step"; after: number; caption: string; edits: ElementEdit[] } | { do: "drop"; step: number };

export type SvgEdit = ElementEdit | StepEdit;

/** Carries an element's number into the page, so a tap on what is drawn finds what was written. */
export const NUMBER = "data-ask-n";

const SVG = "http://www.w3.org/2000/svg";
const NAME = /^[a-z][a-z0-9-]{0,63}$/;

/**
 * One drawing of a block and what is written before it: for a sequence, the end of the step before and the line that opens this one.
 * `phone` is the same picture laid out for a phone, after what stands between the two.
 */
type Piece = { head: string; root: Element; phone: { gap: string; root: Element } | null };
type Read = { pieces: Piece[]; /** What is written after the last drawing. */ rest: string };

const STEP = /^(:::step\s+)"([^"]*)"/m;
/** What stands between the drawings of two steps when there is nothing else in them. */
const BETWEEN = /^\s*:::\s*:::step\s+"[^"]*"\s*$/;

const isSequence = (block: string) => /^:::step\b/m.test(block);

type Place = { start: number; end: number };

/** Where each drawing starts and ends, and its layout for a phone where it has one: one drawing, or one in every step of a sequence. */
function drawingsIn(block: string): { wide: Place; phone: Place | null }[] {
  const steps = [...block.matchAll(/^:::step\b/gm)].map(({ index }) => index);
  return (steps.length > 0 ? steps : [0]).flatMap((from, at) => {
    const part = block.slice(from, steps[at + 1]);
    const placed = (found: Place): Place => ({ start: from + found.start, end: from + found.end });
    const [wide, phone] = [extractSvg(part), extractPhoneSvg(part)];
    return wide ? [{ wide: placed(wide), phone: phone && placed(phone) }] : [];
  });
}

function readDrawing(block: string): Read | null {
  const pieces: Piece[] = [];
  let at = 0;
  const rootAt = ({ start, end }: Place): Element | null => {
    const parsed = new DOMParser().parseFromString(block.slice(start, end), "image/svg+xml");
    return parsed.querySelector("parsererror") ? null : parsed.documentElement;
  };
  for (const { wide, phone } of drawingsIn(block)) {
    const [root, small] = [rootAt(wide), phone && rootAt(phone)];
    if (!root || (phone && !small)) return null;
    pieces.push({ head: block.slice(at, wide.start), root, phone: phone && small && { gap: block.slice(wide.end, phone.start), root: small } });
    at = (phone ?? wide).end;
  }
  return pieces.length === 0 ? null : { pieces, rest: block.slice(at) };
}

const elementsOf = (root: Element) => [root, ...root.querySelectorAll("*")];
const elementsOfPiece = ({ root, phone }: Piece) => [...elementsOf(root), ...(phone ? elementsOf(phone.root) : [])];
const elementsIn = ({ pieces }: Read) => pieces.flatMap(elementsOfPiece);
/** A drawing as text; the parser gives every element it was handed the namespace anew. */
const markupOf = (root: Element) => new XMLSerializer().serializeToString(root).replaceAll(` xmlns="${SVG}"`, (declared, at: number, all: string) => (at < all.indexOf(">") ? declared : ""));
const written = ({ pieces, rest }: Read) => pieces.map(({ head, root, phone }) => head + markupOf(root) + (phone ? phone.gap + markupOf(phone.root) : "")).join("") + rest;
const numberAll = (read: Read) => elementsIn(read).forEach((element, index) => element.setAttribute(NUMBER, String(index + 1)));

/** The block with a number on every element of its drawings, to be drawn in the editor and never stored. */
export function numberedDrawing(block: string): string {
  const read = readDrawing(block);
  if (!read) return block;
  numberAll(read);
  return written(read);
}

/** The numbers of what is drawn in some parts of a block: `ids` are the parts' ids, for each of its steps. */
export function elementsOfParts(block: string, ids: readonly (readonly string[])[]): number[] {
  const read = readDrawing(block);
  if (!read) return [];
  const wanted = new Set(read.pieces.flatMap((piece, at) => elementsOfPiece(piece).filter((element) => ids[at]?.includes(element.id))));
  return elementsIn(read).flatMap((element, index) => (wanted.has(element) ? [index + 1] : []));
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

/** Makes one edit in a drawing, or says why not; `find` gives the element a number stands for. */
function editElement(edit: ElementEdit, find: (n: number) => Element | { error: string }, touched: Set<Element>): string | null {
  const element = find(edit.n);
  if ("error" in element) return element.error;
  // Its own root, not its document's: a step that was just copied has the document of the one it came from.
  const root = element.closest("svg:not(svg svg)") ?? element;
  if (edit.do === "remove" || edit.do === "after") {
    if (element === root) return `element ${edit.n} is the drawing itself: put new elements after another one, and do not remove it`;
    if (edit.do === "remove") {
      element.remove();
      return null;
    }
    const added = readElements(edit.svg);
    if (!added) return `the new elements after ${edit.n} are not well-formed SVG`;
    element.after(...added);
    added.forEach((one) => touched.add(one));
    return null;
  }
  touched.add(element);
  if (edit.do === "set") {
    for (const [name, value] of Object.entries(edit.attrs)) {
      if (value === null) element.removeAttribute(name);
      else element.setAttribute(name, value);
    }
  } else if (edit.do === "text") {
    if (!["text", "tspan", "title", "desc"].includes(element.localName)) return `element ${edit.n} is a ${element.localName}, which has no words`;
    element.textContent = edit.text;
  } else {
    if (!NAME.test(edit.id)) return `\`${edit.id}\` is not an id: use lower case words joined by hyphens`;
    if (elementsOf(root).some((other) => other !== element && other.id === edit.id)) return `the id \`${edit.id}\` is used twice`;
    element.id = edit.id;
    setTitle(element, edit.title);
  }
  return null;
}

const captionOf = (words: string) => words.replace(/\s+/g, " ").replaceAll('"', "'").trim();

/** Changes the steps of a sequence, or says why not. Steps are named by their place in the block as it was given. */
function editStep(read: Read, given: readonly Piece[], elements: readonly Element[], edit: StepEdit, touched: Set<Element>): string | null {
  const number = edit.do === "step" ? edit.after : edit.step;
  const piece = given[number - 1];
  if (!piece || !STEP.test(piece.head)) return given.some(({ head }) => STEP.test(head)) ? `there is no step ${number}; the sequence has 1 to ${given.length}` : "this drawing has no steps";
  const at = read.pieces.indexOf(piece);
  if (at < 0) return `step ${number} was taken out`;
  const captioned = (head: string, words: string) => head.replace(STEP, (_, opening: string) => `${opening}"${captionOf(words)}"`);
  if (edit.do === "caption") {
    piece.head = captioned(piece.head, edit.text);
    return null;
  }
  if (edit.do === "step") {
    const copied = (root: Element) => root.cloneNode(true) as Element;
    const added: Piece = { head: `\n:::\n:::step "${captionOf(edit.caption)}"\n`, root: copied(piece.root), phone: piece.phone && { gap: piece.phone.gap, root: copied(piece.phone.root) } };
    const copies = elementsOfPiece(added);
    const copyOf = new Map(elementsOfPiece(piece).map((element, index) => [element, copies[index]]));
    for (const change of edit.edits) {
      const refused = editElement(change, (n) => copyOf.get(elements[n - 1]) ?? { error: `element ${n} is not in step ${number}, which the new step is a copy of` }, touched);
      if (refused) return refused;
    }
    // Two steps added after the same one stand in the order they were given.
    let place = at + 1;
    while (place < read.pieces.length && !given.includes(read.pieces[place])) place += 1;
    read.pieces.splice(place, 0, added);
    return null;
  }
  const next = read.pieces[at + 1];
  if (read.pieces.length === 1) return "a sequence keeps at least one step";
  if (next && !BETWEEN.test(next.head)) return `step ${number} holds more than its drawing, so it cannot be taken out`;
  if (at === 0 && next) next.head = captioned(piece.head, STEP.exec(next.head)?.[2] ?? "");
  read.pieces.splice(at, 1);
  return null;
}

const isStepEdit = (edit: SvgEdit): edit is StepEdit => edit.do === "caption" || edit.do === "step" || edit.do === "drop";

/** Makes `changes` in the drawings in `block`, or says which of them cannot be made. */
export function editDrawing(block: string, changes: readonly Change<SvgEdit>[]): { ok: EditedBlock } | { error: string } {
  const read = readDrawing(block);
  if (!read) return { error: "the block has no drawing that can be read" };
  const given = [...read.pieces];
  const elements = elementsIn(read);
  const touched = new Set<Element>();
  const find = (n: number) => elements[n - 1] ?? { error: `there is no element ${n}; the drawing has 1 to ${elements.length}` };
  for (const edit of changes.flatMap((change) => change.edits)) {
    const refused = isStepEdit(edit) ? editStep(read, given, elements, edit, touched) : editElement(edit, find, touched);
    if (refused) return { error: refused };
  }
  const fresh = elementsIn(read).flatMap((element, index) => (touched.has(element) ? [index + 1] : []));
  return { ok: { block: written(read), fresh } };
}

const EDITS = `{"do":"set","n":7,"attrs":{"fill":"var(--acc-bg)","x":"40"}}
{"do":"text","n":8,"text":"New words"}
{"do":"name","n":7,"id":"write-buffer","title":"The write buffer"}
{"do":"after","n":9,"svg":"<text x=\\"40\\" y=\\"60\\">Full</text>"}
{"do":"remove","n":10}`;

const STEP_EDITS = `
{"do":"caption","step":2,"text":"What happens in step 2, in one sentence"}
{"do":"step","after":3,"caption":"What the missing step shows","edits":[{"do":"text","n":21,"text":"full"},{"do":"after","n":21,"svg":"<text x=\\"40\\" y=\\"60\\">waits</text>"}]}
{"do":"drop","step":4}`;

const RULES = `When places in the drawing mean something, such as times along an axis or values up one, start the JSON with "scale", which says where its marks are ("0 s is x 110, 30 s is x 410"), and put what you add where that says it belongs. Every edit uses the numbers of the drawing as it is given. Never write \`n\` in new elements. Colours are the site's variables: var(--fg) and var(--mut) for words, var(--line) for frames, var(--acc), var(--fnc), var(--vio), var(--grn), var(--warn), var(--bad), each with a -bg for fills. A letter is about 0.6 of its font size wide; keep words inside their shapes and the viewBox. On a phone the drawing is 340 wide: to fit it there, make the viewBox at most 460 wide with words of 14 or more, and stack what stood side by side. "name" gives a part an id and words for a screen reader; do not change how it looks.`;

const STEP_RULES = `
A reader sees one step at a time, with its caption. Each step draws the whole picture again, so a part that changes is changed in every step that has it. "step" adds a step that starts as a copy of step "after"; its "edits" are any of the edits above, with the numbers of the step it copies, and change only the copy.`;

const PHONE_RULES = `
A drawing marked "data-for" "phone" is the one before it, laid out for a phone, which a phone shows in its place: whatever you change in one, change in the other too, in the same change.`;

const instructionFor = (hasSteps: boolean, hasPhone: boolean) => `You help the author of an article with ${hasSteps ? "a sequence of drawings in it, which a reader steps through. The text you are given is its steps, each with its caption and its SVG" : "one drawing in it. The text you are given is its SVG"}; \`n\` numbers each element, and ${hasSteps ? "the first of each step" : "element 1"} is the whole drawing.
${answerShape(hasSteps ? EDITS + STEP_EDITS : EDITS, "Name the parts")}
${RULES}${hasSteps ? STEP_RULES : ""}${hasPhone ? PHONE_RULES : ""}`;

/** More than this is not sent whole: paths lose their points first. */
const SVG_LIMIT = 60_000;

function readEdit(value: unknown): SvgEdit | null {
  const edit = value as Record<string, unknown> | null;
  if (!edit || typeof edit !== "object") return null;
  if (edit.do === "caption" && typeof edit.step === "number" && typeof edit.text === "string" && edit.text.trim()) return { do: "caption", step: edit.step, text: edit.text };
  if (edit.do === "drop" && typeof edit.step === "number") return { do: "drop", step: edit.step };
  if (edit.do === "step" && typeof edit.after === "number" && typeof edit.caption === "string" && edit.caption.trim()) {
    const edits = (Array.isArray(edit.edits) ? edit.edits : []).map(readEdit);
    return edits.every((one): one is ElementEdit => one !== null && !isStepEdit(one)) ? { do: "step", after: edit.after, caption: edit.caption, edits } : null;
  }
  if (typeof edit.n !== "number") return null;
  const { n } = edit;
  if (edit.do === "remove") return { do: "remove", n };
  if (edit.do === "text" && typeof edit.text === "string") return { do: "text", n, text: edit.text };
  if (edit.do === "after" && typeof edit.svg === "string") return { do: "after", n, svg: edit.svg };
  if (edit.do === "name" && typeof edit.id === "string" && typeof edit.title === "string" && edit.title.trim()) return { do: "name", n, id: edit.id, title: edit.title.trim() };
  if (edit.do !== "set" || !edit.attrs || typeof edit.attrs !== "object") return null;
  const attrs = Object.entries(edit.attrs).map(([name, set]) => [name, typeof set === "number" ? String(set) : set] as const);
  return attrs.every((pair): pair is readonly [string, string | null] => (typeof pair[1] === "string" || pair[1] === null) && /^[a-zA-Z][\w:-]*$/.test(pair[0])) ? { do: "set", n, attrs: Object.fromEntries(attrs) } : null;
}

/** How the drawings in `block` are changed element by element. */
export function svgEdits(block: string): Edits<SvgEdit> {
  const hasSteps = isSequence(block);
  const numbered = numberedDrawing(block);
  const found = drawingsIn(numbered);
  const captions = [...block.matchAll(/^:::step\s+"([^"]*)"/gm)].map(([, caption]) => caption);
  const whole = found.map(({ wide: { start }, phone, wide }, at) => `${hasSteps ? `Step ${at + 1}: “${captions[at] ?? ""}”\n` : ""}${numbered.slice(start, (phone ?? wide).end)}`).join("\n\n").replaceAll(`${NUMBER}=`, "n=");
  const text = whole.length <= SVG_LIMIT ? whole : whole.replace(/ d="[^"]{80,}"/g, ' d="…"').slice(0, SVG_LIMIT);
  return { instruction: instructionFor(hasSteps, found.some(({ phone }) => phone)), text, where: ({ line, lines = [line] }) => elementsSaid(lines), read: readEdit, apply: (changes) => editDrawing(block, changes) };
}

function elementsSaid(numbers: number[]): string {
  if (numbers.length === 1) return `element ${numbers[0]}`;
  const [first, last] = [numbers[0], numbers[numbers.length - 1]];
  return last - first === numbers.length - 1 ? `elements ${first} to ${last}` : `elements ${numbers.join(", ")}`;
}

/** Whether a drawing is boxes joined by arrows, which its recipe says better than its SVG. The steps of a sequence are more than one drawing. */
export function looksLikeBoxes(block: string): boolean {
  if (isSequence(block)) return false;
  const svg = extractSvg(block)?.svg ?? "";
  const boxes = svg.match(/<rect\b/g)?.length ?? 0;
  const arrows = svg.match(/marker-end\s*[=:]/g)?.length ?? 0;
  // Bars along an axis have one arrowhead between them all; as a recipe they would lose the places that say when.
  return boxes >= 2 && arrows * 3 >= boxes && drawnWords(svg).length >= 2;
}

/** Smaller than this on a phone, words cannot be read there. */
export const READABLE_PX = 10;

/** The width a phone gives a drawing. */
const PHONE_WIDTH = 340;

/** How large a drawing's smallest words are on a phone that shows all of it, in pixels; `null` when it has none or no size. */
export function wordsOnPhone(block: string): number | null {
  const svg = (extractPhoneSvg(block) ?? extractSvg(block))?.svg ?? "";
  const width = Number(/viewBox="[\d.-]+[ ,]+[\d.-]+[ ,]+([\d.]+)/.exec(svg)?.[1]);
  const sizes = [...svg.matchAll(/font-size\s*[:=]\s*"?([\d.]+)/g)].map((match) => Number(match[1]));
  return width > 0 && sizes.length > 0 ? Math.min(...sizes) * Math.min(1, PHONE_WIDTH / width) : null;
}
