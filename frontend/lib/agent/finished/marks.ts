import type { Place } from "./read";

/**
 * Finds the changed words again in the drawn page. The renderer turns Markdown into HTML and keeps no offsets, so each place
 * gets a pair of private-use characters around it before it is drawn; where those come out is where the change stands. A pair
 * that would alter what is drawn (inside an address, a table row, a drawing) is moved out to the whole block instead, and one
 * that still does is not marked at all, so the owner never reads a page that differs from the one Apply makes.
 */

/** Which side of a changed place some words are: what stands there, or the old and the new words beside each other. */
export type Side = "text" | "del" | "ins";

/** `inline`: around the words. `block`: around the whole block. `none`: the page shows no mark for it. */
export type Mode = "inline" | "block" | "none";

type Draw = (markdown: string) => string;

const FIRST = 0xe000;
const SIDES: Side[] = ["text", "del", "ins"];
/** Every place has a pair of characters for each side it may show. */
const PER_PLACE = SIDES.length * 2;
const MOST_PLACES = Math.floor((0xf8ff - FIRST) / PER_PLACE);
const MARKS = /[\ue000-\uf8ff]/g;

type Pair = { open: string; close: string };
const pairOf = (place: number, side: Side): Pair => {
  const at = FIRST + place * PER_PLACE + SIDES.indexOf(side) * 2;
  return { open: String.fromCharCode(at), close: String.fromCharCode(at + 1) };
};

/** What stands where a change left nothing to read. */
const GONE = "(taken out)";
const LEFT_OUT = "(not added)";

/** The marks that make a line a heading, an item or a quote; a sentinel before them would make it plain text. */
const LINE_START = /^(?:[ \t]*(?:#{1,6}[ \t]+|[-*+][ \t]+(?:\[[ xX]\][ \t]+)?|\d+[.)][ \t]+|>[ \t]?))+/;

/** `words` between the two characters, with a line's own marks and blank edges left outside them. */
function wrapped(words: string, { open, close }: Pair, startsLine: boolean): string {
  const lead = /^\s*/.exec(words)?.[0] ?? "";
  const afterLead = words.slice(lead.length);
  const marks = startsLine || lead.includes("\n") ? (LINE_START.exec(afterLead)?.[0] ?? "") : "";
  const rest = afterLead.slice(marks.length);
  const tail = /\s*$/.exec(rest)?.[0] ?? "";
  return `${lead}${marks}${open}${rest.slice(0, rest.length - tail.length)}${close}${tail}`;
}

/** A place to mark and how. `both` shows the old words beside the new ones. */
type Cut = { place: Place; index: number; mode: Mode; both: boolean };

const paragraph = (text: string) => `\n\n${text}\n\n`;

type Edit = { from: number; to: number; text: string };

/** What has to be written into `body` to mark one place. */
function editsFor(body: string, { place, index, mode, both }: Cut): Edit[] {
  if (mode === "none") return [];
  const { from, to } = place;
  const [text, old, added] = SIDES.map((side) => pairOf(index, side));
  const shown = body.slice(from, to);
  const startsLine = from === 0 || body[from - 1] === "\n";

  if (shown.trim() === "" && !both) {
    // Nothing stands here to press, so a few words say so.
    const said = `${text.open}${place.now.trim() === "" ? GONE : LEFT_OUT}${text.close}`;
    const ownLine = /\n\n/.test(place.was) || /\n\n/.test(place.now) || body.trim() === "";
    return [{ from, to: from, text: ownLine ? paragraph(said) : `${said} ` }];
  }
  if (mode === "inline") {
    if (!both) return [{ from, to, text: wrapped(shown, text, startsLine) }];
    const was = place.was.trim() ? wrapped(place.was, old, startsLine) : "";
    const now = place.now.trim() ? wrapped(place.now, added, startsLine && was === "") : "";
    return [{ from, to, text: was + now }];
  }
  if (!place.block) return [];
  const [start, end] = place.block;
  const block = body.slice(start, end);
  if (!both) return [{ from: start, to: start, text: paragraph(text.open) }, { from: end, to: end, text: paragraph(text.close) }];
  const before = body.slice(start, from) + place.was + body.slice(to, end);
  return [
    { from: start, to: start, text: before.trim() ? `${paragraph(old.open)}${before}${paragraph(old.close)}${paragraph(added.open)}` : paragraph(added.open) },
    { from: end, to: end, text: block.trim() ? paragraph(added.close) : "" },
  ];
}

/** The Markdown with every cut's marks in it; `null` when two of them rewrite the same words. */
function assembled(body: string, cuts: Cut[]): string | null {
  const edits = cuts
    .flatMap((cut) => editsFor(body, cut).map((edit, order) => ({ ...edit, index: cut.index, closes: order > 0 })))
    // At one spot what closes comes before what opens, what opened last closes first, and a block opens before the words in it.
    .sort((a, b) => a.from - b.from || Number(b.closes) - Number(a.closes) || (a.closes ? b.index - a.index : Math.sign(a.to - a.from) - Math.sign(b.to - b.from) || a.index - b.index));
  let made = "";
  let at = 0;
  for (const { from, to, text } of edits) {
    if (from < at) return null;
    made += body.slice(at, from) + text;
    at = to;
  }
  return made + body.slice(at);
}

const MARKER_PARAGRAPH = /<p[^>]*>([\ue000-\uf8ff])<\/p>/g;
const flat = (html: string) => html.replace(MARKER_PARAGRAPH, "").replace(MARKS, "").replace(/\s+/g, " ").replace(/> </g, "><").trim();

/** Elements whose text is a program's input: a mark in one would break it. */
const NOT_PROSE = "svg, math, script, style, template, textarea, .mermaid, [data-math], [data-math-style], [data-code-project], .trace";

/** Which marks came out of drawing as words on the page, each once and in order. */
function survivors(html: string): Set<string> {
  const template = document.createElement("template");
  template.innerHTML = html;
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const seen = new Map<string, number>();
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    const found = text.data.match(MARKS);
    if (!found || text.parentElement?.closest(NOT_PROSE)) continue;
    for (const one of found) seen.set(one, (seen.get(one) ?? 0) + 1);
  }
  return new Set([...seen].filter(([, count]) => count === 1).map(([mark]) => mark));
}

/** Whether every pair `cut` puts in is on the page. */
function stands(cut: Cut, alive: Set<string>, markdown: string): boolean {
  return SIDES.every((side) => {
    const { open, close } = pairOf(cut.index, side);
    return !markdown.includes(open) || (alive.has(open) && alive.has(close));
  });
}

/** `body` drawn with `cuts` marked, or `null` when the marks change what is drawn or one of them is lost. */
function drawn(body: string, cuts: Cut[], draw: Draw): string | null {
  const markdown = assembled(body, cuts);
  if (markdown === null) return null;
  const html = draw(markdown);
  // The same words without the marks, which is what the owner has to see.
  const plain = draw(markdown.replace(/\n\n[\ue000-\uf8ff]\n\n/g, "\n\n").replace(MARKS, ""));
  if (flat(html) !== flat(plain)) return null;
  const alive = survivors(html);
  return cuts.every((cut) => stands(cut, alive, markdown)) ? html : null;
}

/** A link, a picture, a piece of code or stressed words: a place that begins or ends inside one is widened to all of it. */
const SPANS = /!?\[[^\]\n]*\]\([^)\n]*\)|\[\[[^\]\n]+\]\]|`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|<[^>\n]+>/g;

/** `place` with its ends moved out of any span they cut through; the same place when they cut through none. */
export function widened(body: string, place: Place): Place {
  const start = body.lastIndexOf("\n", place.from - 1) + 1;
  const after = body.indexOf("\n", place.to);
  const line = body.slice(start, after < 0 ? undefined : after);
  let { from, to } = place;
  for (const match of line.matchAll(SPANS)) {
    const [spanFrom, spanTo] = [start + match.index, start + match.index + match[0].length];
    if (spanFrom < to && from < spanTo && !(from <= spanFrom && spanTo <= to)) [from, to] = [Math.min(from, spanFrom), Math.max(to, spanTo)];
  }
  if (from === place.from && to === place.to) return place;
  return { ...place, from, to, was: body.slice(from, place.from) + place.was + body.slice(place.to, to), now: body.slice(from, place.from) + place.now + body.slice(place.to, to) };
}

/** A picture has no words to put a mark on, so its block carries it. */
const isPicture = ({ place }: Cut) => [place.was, place.now].some((words) => /!\[/.test(words) && !words.replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, "").trim());

export type Marked = { html: string; /** The changes with no mark on the page. */ unmarked: string[] };

/**
 * `body` drawn with a mark at each of `places` (see `pressable` for what the marks become). `both` names the changes whose
 * old words are shown beside the new ones.
 */
export function markedHtml(body: string, places: Place[], draw: Draw, both: (change: string) => boolean = () => false): Marked {
  const own = places.filter((place) => place.part === "body");
  const plain = () => ({ html: draw(body), unmarked: own.map((place) => place.change) });
  if (own.length === 0) return plain();
  // A post that uses private-use characters itself, or more changes than there are characters: read it unmarked.
  if (own.length > MOST_PLACES || body.search(MARKS) >= 0) return plain();

  const asIs = own.map((place, index): Cut => ({ place: widened(body, place), index, mode: "inline", both: both(place.change) }));
  const all = asIs.some(isPicture) ? null : drawn(body, asIs, draw);
  if (all !== null) return { html: all, unmarked: [] };

  const settled: Cut[] = [];
  for (const cut of asIs) {
    const tries: Cut[] = [cut, { ...cut, mode: "block" }, { ...cut, mode: "block", both: false }];
    const good = tries.find((one) => (one.mode === "inline" ? !isPicture(one) : one.place.block) && drawn(body, [...settled, one], draw) !== null);
    if (good) settled.push(good);
  }
  const kept = new Set(settled.map((cut) => cut.index));
  const html = settled.length > 0 ? drawn(body, settled, draw) : null;
  if (html === null) return plain();
  return { html, unmarked: own.filter((_, index) => !kept.has(index)).map((place) => place.change) };
}

const isMark = (node: Node | null): string | null => {
  const text = node instanceof HTMLParagraphElement ? (node.textContent ?? "") : "";
  return text.length === 1 && text.search(MARKS) === 0 ? text : null;
};

const readMark = (mark: string): { index: number; side: Side; closes: boolean } => {
  const code = mark.charCodeAt(0) - FIRST;
  return { index: Math.floor(code / PER_PLACE), side: SIDES[Math.floor((code % PER_PLACE) / 2)], closes: code % 2 === 1 };
};

/** The element a press on a change lands on. Only its first piece is a stop for the keyboard. */
function button(tag: string, change: string, side: Side, block: boolean, first: boolean, nameOf: (change: string) => string): HTMLElement {
  const element = document.createElement(tag);
  element.className = `rfn-ch${block ? " rfn-blk" : ""}`;
  element.dataset.change = change;
  if (side !== "text") element.dataset.side = side;
  if (first) {
    element.tabIndex = 0;
    // A block keeps the controls it has, so it is a group with a name rather than a button around buttons.
    element.setAttribute("role", block ? "group" : "button");
    if (block) element.setAttribute("aria-label", nameOf(change));
  }
  return element;
}

/** The marks of `markedHtml` made into elements that say which change they are (`data-change`) and can be pressed. */
export function pressable(html: string, places: Place[], nameOf: (change: string) => string): DocumentFragment {
  const own = places.filter((place) => place.part === "body");
  const template = document.createElement("template");
  template.innerHTML = html;
  const root = template.content;
  for (const element of root.querySelectorAll("*")) {
    for (const attribute of [...element.attributes]) if (attribute.value.search(MARKS) >= 0) attribute.value = attribute.value.replace(MARKS, "");
  }
  const started = new Set<number>();
  const make = (tag: string, index: number, side: Side, block: boolean) => {
    const first = !started.has(index);
    started.add(index);
    return button(tag, own[index]?.change ?? "", side, block, first, nameOf);
  };

  for (const opener of [...root.querySelectorAll("p")]) {
    const mark = isMark(opener);
    if (!mark || !root.contains(opener)) continue;
    const { index, side, closes } = readMark(mark);
    if (closes) continue;
    const close = String.fromCharCode(mark.charCodeAt(0) + 1);
    const box = make("div", index, side, true);
    let next = opener.nextSibling;
    while (next && isMark(next) !== close) {
      const moved = next;
      next = next.nextSibling;
      box.append(moved);
    }
    next?.remove();
    opener.replaceWith(box);
  }

  const texts: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  let open: { index: number; side: Side } | null = null;
  for (const text of texts) {
    if (!open && text.data.search(MARKS) < 0) continue;
    const pieces: (string | Node)[] = [];
    for (const part of text.data.split(/([\ue000-\uf8ff])/)) {
      if (!part) continue;
      if (part.search(MARKS) === 0) {
        const { index, side, closes } = readMark(part);
        open = closes ? null : { index, side };
      } else if (open && part.trim()) {
        const piece = make("span", open.index, open.side, false);
        piece.append(open.side === "text" ? part : tagged(open.side, part));
        pieces.push(piece);
      } else pieces.push(part);
    }
    text.replaceWith(...pieces);
  }
  return root;
}

function tagged(side: "del" | "ins", text: string): HTMLElement {
  const element = document.createElement(side);
  element.textContent = text;
  return element;
}
