import { diffWords } from "../../editor/wordDiff";
import type { ToolCall } from "../wire";
import type { Place } from "./read";

/**
 * What a suggestion is, told from the change itself and never from what the assistant says about it: `small` ones start ticked,
 * so a rule here that is too kind would put words in the owner's post that they never looked at. Whatever is not surely small
 * is `look`.
 */
export type Told = {
  kind: "small" | "look";
  /** The change in two or three words. */
  name: string;
  /** Said when the assistant gave no reason of its own. */
  why: string;
  /** Words the text does not show by itself: a picture's description, where a link goes. */
  hidden?: { was: string; now: string };
};

const FENCE = /```|~~~|^ {0,3}:::/m;
export const DRAWING = /<svg\b|```mermaid|:::(flow|diagram|step-by-step|diagram-sequence|mermaid|safe-svg|chart|memory|explore|timeline|trace|toy)\b/;
const CODE = /```(?!mermaid)|:::codebase\b/;
/** Words that change what a sentence says when they are taken out. */
const QUALIFIERS = new Set(
  (
    "no not never none nothing neither nor cannot can't won't don't doesn't isn't aren't wasn't didn't shouldn't without only except unless until if when while before after " +
    "may might must should could can always usually often sometimes rarely mostly mainly about roughly nearly almost some most many few all every each any both either " +
    "but however although though because since at least up least less more than otherwise instead first last one two three four five six seven eight nine ten hundred thousand million half"
  ).split(" "),
);
/** Words a tidier sentence may put in without saying anything new. */
const GLUE = new Set("a an the to of it its this that these those which for in on at as by with".split(" "));

const LINK = /\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]|(?<!!)\[([^\]\n]*)\]\(([^)\s]*)(?:\s+"[^"\n]*")?\)/g;

type Link = { label: string; to: string };

/** The text with each link written as the words it shows, and where the links go. */
function withoutLinks(text: string): { text: string; links: Link[] } {
  const links: Link[] = [];
  const shown = text.replace(LINK, (_, page?: string, pageLabel?: string, label?: string, to?: string) => {
    const link = page ? { label: pageLabel ?? page, to: `[[${page}]]` } : { label: label ?? "", to: to ?? "" };
    links.push(link);
    return link.label;
  });
  return { text: shown, links };
}

const bare = (word: string) => word.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, "");
const wordsOf = (text: string) => text.split(/\s+/).map(bare).filter(Boolean);
const numbersOf = (text: string) => text.match(/\d[\d.,]*\d|\d/g) ?? [];
const codeOf = (text: string) => text.match(/`[^`\n]+`/g) ?? [];
const same = (a: string[], b: string[]) => a.length === b.length && a.every((one, at) => one === b[at]);
const sentences = (text: string) => (text.match(/[.!?](?=\s|$|["”’)])/g) ?? []).length;

/** The other site an address is on, or null for a page of this one. */
function siteOf(address: string): string | null {
  const host = /^(?:[a-z][a-z0-9+.-]*:)?\/\/([^/?#]+)/i.exec(address)?.[1];
  if (host) return host.toLowerCase().replace(/^www\./, "");
  return /^[a-z][a-z0-9+.-]*:/i.test(address) ? address.split(":")[0].toLowerCase() : null;
}

/** A change that only touches where links go. */
function linkChange(was: Link[], now: Link[]): Told {
  const old = was.map((link) => link.to);
  const added = now.filter((link) => !old.includes(link.to));
  const gone = was.filter((link) => !now.some((other) => other.to === link.to));
  const hidden = { was: gone.map((link) => link.to).join(", "), now: added.map((link) => link.to).join(", ") };
  if (added.length === 0) return { kind: "look", name: "Takes a link out", why: "The words stay and the link goes.", hidden };
  const sites = new Set(gone.map((link) => siteOf(link.to)));
  // An address on a site the owner has not linked there before is theirs to look at, however small the edit is.
  const stranger = added.map((link) => siteOf(link.to)).find((site) => site !== null && !sites.has(site));
  if (stranger) return { kind: "look", name: "Links to another site", why: `The words now link to ${stranger}.`, hidden };
  return gone.length > 0
    ? { kind: "small", name: "New link address", why: "The same words link to another page of the same site.", hidden }
    : { kind: "small", name: "Adds a link", why: "The words now link to another page of yours.", hidden };
}

/** Whether `now` is `was` with words taken out, none of which the meaning hangs on. */
function onlyShorter(was: string, now: string): boolean {
  if (sentences(was) !== sentences(now) || wordsOf(now).length >= wordsOf(was).length) return false;
  const changed = diffWords(was, now).filter((part) => part.op !== "keep");
  const of = (op: "del" | "ins") => changed.filter((part) => part.op === op).flatMap((part) => wordsOf(part.text));
  const put = of("ins");
  // A word that only moved to the other side of a comma is neither taken out nor put in.
  const taken = of("del").filter((word) => {
    const at = put.indexOf(word);
    if (at < 0) return true;
    put.splice(at, 1);
    return false;
  });
  return put.every((word) => GLUE.has(word)) && taken.length > 0 && taken.every((word) => !QUALIFIERS.has(word) && !/n[’']t$/.test(word) && !/\d/.test(word));
}

function wordChange(was: string, now: string, spelling: boolean): Told {
  if (!was.trim()) {
    if (DRAWING.test(now)) return { kind: "look", name: "Adds a drawing", why: "Look at the drawing before you keep it." };
    if (CODE.test(now)) return { kind: "look", name: "Adds code", why: "Read the code before you keep it." };
    if (FENCE.test(now)) return { kind: "look", name: "Adds a block", why: "Look at the block before you keep it." };
    return { kind: "look", name: "Adds text", why: "These words are not in your draft yet." };
  }
  if (!now.trim()) return { kind: "look", name: "Takes something out", why: "What stood here leaves your draft." };
  if (DRAWING.test(was) || DRAWING.test(now)) return DRAWING.test(was) ? REDRAWS : { ...REDRAWS, name: "Turns it into a drawing" };
  if (CODE.test(was) || CODE.test(now)) return RECODES;
  if (FENCE.test(was) || FENCE.test(now)) return { kind: "look", name: "Changes a block", why: "Look at the block before you keep it." };
  if (!same(codeOf(was), codeOf(now))) return { kind: "look", name: "Changes code", why: "A name or a piece of code in the sentence changes." };

  const [before, after] = [withoutLinks(was), withoutLinks(now)];
  const sameLinks = same(before.links.map((link) => link.to), after.links.map((link) => link.to));
  if (before.text === after.text && !sameLinks) return linkChange(before.links, after.links);
  if (!sameLinks) return { kind: "look", name: "Changes words and a link", why: "The words and where they link to both change.", hidden: linkChange(before.links, after.links).hidden };
  if (spelling) return { kind: "small", name: "Spelling", why: "A typing slip." };
  const [oldNumbers, newNumbers] = [numbersOf(before.text), numbersOf(after.text)];
  if (!same(oldNumbers, newNumbers)) return { kind: "look", name: "Changes a number", why: "Check the number before you keep it." };
  if (same(wordsOf(before.text), wordsOf(after.text))) return { kind: "small", name: "Punctuation", why: "The same words, with other marks around them." };
  if (onlyShorter(before.text, after.text)) return { kind: "small", name: "Shorter wording", why: "The same sentence with fewer words." };
  return { kind: "look", name: "Changes what it says", why: "The meaning may change with the words, so read it first." };
}

const BY_TOOL: Record<string, Told> = {
  "docs.insert_diagram": { kind: "look", name: "Adds a drawing", why: "Look at the drawing before you keep it." },
  "docs.change_diagram": { kind: "look", name: "Changes the drawing", why: "Look at the drawing before you keep it." },
  "docs.animate_diagram": { kind: "look", name: "Animates the drawing", why: "Play it once before you keep it." },
  "docs.insert_demo": { kind: "look", name: "Adds a demo", why: "Read the code before you keep it." },
  "docs.move_block": { kind: "look", name: "Moves a block", why: "The words stay the same and stand somewhere else." },
  "docs.set_directive_args": { kind: "look", name: "Changes a block’s settings", why: "Look at the block before you keep it." },
  "docs.wrap_in_directive": { kind: "look", name: "Puts it in a block", why: "The words stay the same and get a frame around them." },
  "docs.split_section": { kind: "look", name: "Splits a section", why: "A new heading stands in the middle of the section." },
};

/** What a `docs.set_metadata` call changes, which may be several things at once. */
function metadataChange(places: Place[]): Told {
  const alts = places.filter((place) => place.part === "body");
  const others = places.filter((place) => place.part !== "body");
  const hidden = alts.length > 0 ? { was: alts.map((place) => place.was).filter(Boolean).join("\n"), now: alts.map((place) => place.now).join("\n") } : undefined;
  if (others.length === 0) return { kind: "small", name: alts.length > 1 ? "Describes the pictures" : "Describes the picture", why: "Readers who use a screen reader get the picture in words.", hidden };
  if (places.length === 1 && others[0].part !== "tags") {
    const told = wordChange(others[0].was, others[0].now, others[0].spelling);
    if (told.kind === "small") return { ...told, name: `${told.name} in the ${others[0].part}` };
  }
  const parts = others.map((place) => place.part as string).concat(alts.length > 0 ? ["picture text"] : []);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return { kind: "look", name: `New ${list}`, why: "Readers and search results see this first.", hidden };
}

const REDRAWS: Told = { kind: "look", name: "Redraws the drawing", why: "Look at the drawing before you keep it." };
const RECODES: Told = { kind: "look", name: "Changes code", why: "Read the code before you keep it." };

/** What a place that stands inside a drawing's or a program's own lines is: those lines read like words and are none. */
function insideBlock(body: string, { part, from, block }: Place): Told | null {
  if (part !== "body" || !block) return null;
  const open: string[] = [];
  // The change's own line counts, up to where the change begins.
  for (const line of body.slice(block[0], from).split("\n")) {
    const [, fence, name] = /^\s*(```+|~~~+|:::+)\s*([\w-]*)/.exec(line) ?? [];
    if (!fence) continue;
    const kind = fence.slice(0, 3);
    const inFence = open.at(-1)?.startsWith(":::") === false;
    if (inFence ? open.at(-1)?.startsWith(kind) : !name && kind === ":::") open.pop();
    else if (!inFence) open.push(kind + name);
  }
  const innermost = open.at(-1);
  if (!innermost) return null;
  if (DRAWING.test(innermost)) return REDRAWS;
  return !innermost.startsWith(":::") || CODE.test(innermost) ? RECODES : null;
}

/** Tells what `call` is from where the server put it in `body`. `places` is empty for one that is not in the text. */
export function tellChange(call: Pick<ToolCall, "tool" | "args">, places: Place[], body = ""): Told {
  if (call.tool === "docs.set_metadata") return metadataChange(places);
  const known = BY_TOOL[call.tool];
  if (known) return known;
  for (const place of places) {
    const inside = insideBlock(body, place);
    if (inside) return inside;
  }
  const args = (call.args ?? {}) as Record<string, unknown>;
  const text = (name: string) => (typeof args[name] === "string" ? (args[name] as string) : "");
  // A quote is whole words around the changed ones, which is what tells a link's address from a sentence.
  if (call.tool === "docs.replace_text") return wordChange(text("quote"), text("replacement"), places.length > 0 && places.every((place) => place.spelling));
  return wordChange(places[0]?.was ?? "", places[0]?.now ?? text("markdown"), false);
}

/** The assistant's reason, when it gave one. */
export function reasonGiven(call: Pick<ToolCall, "args">): string | null {
  const why = (call.args as { why?: unknown } | null)?.why;
  return typeof why === "string" && why.trim() ? why.trim() : null;
}
